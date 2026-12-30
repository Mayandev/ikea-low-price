"""Offline asset generation with Blender 4.3+ and Cycles, outside the site build.

    blender -b -t 4 --python-exit-code 1 -P scripts/renderRoomPieces.py -- 00488821

Pass model IDs from ar-models.json to add or refresh pieces. Omitting the IDs
regenerates the existing selection from studio-palette.json.
"""

import json
import math
import struct
import sys
from collections import Counter
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public/studio/pieces"
PALETTE = ROOT / "data/studio-palette.json"


def swatch(objects, source):
    """Use the base color covering the most surface area, before lighting."""
    weights = Counter()
    for obj in objects:
        mesh = obj.data
        areas = np.empty(len(mesh.polygons), dtype=np.float32)
        slots = np.empty(len(mesh.polygons), dtype=np.int32)
        mesh.polygons.foreach_get("area", areas)
        mesh.polygons.foreach_get("material_index", slots)
        for i, area in enumerate(np.bincount(slots, weights=areas)):
            weights[mesh.materials[i]] += area

    material = weights.most_common(1)[0][0]
    # The shader socket is uninformative on fabrics with a texture input.
    # Read the GLB material directly to include the texture's base tint.
    with source.open("rb") as file:
        file.seek(12)
        length, kind = struct.unpack("<I4s", file.read(8))
        if kind != b"JSON":
            raise ValueError(f"Expected a GLB JSON chunk in {source}")
        materials = json.loads(file.read(length))["materials"]
    base = next(m for m in materials if m["name"] == material.name)
    pbr = base["pbrMetallicRoughness"]
    color = pbr["baseColorFactor"]
    # Untinted wood gets all of its color from the albedo texture.
    if color[:3] == [1, 1, 1] and "baseColorTexture" in pbr:
        image = next(n.image for n in material.node_tree.nodes if n.type == "TEX_IMAGE")
        pixels = np.empty(len(image.pixels), dtype=np.float32)
        image.pixels.foreach_get(pixels)
        color = pixels.reshape(-1, image.channels).mean(axis=0)

    def srgb(x):
        x = min(max(x, 0), 1)
        return round(255 * (12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055))

    return "#" + "".join(f"{srgb(x):02x}" for x in color[:3])


def points(obj):
    coords = np.empty(len(obj.data.vertices) * 3, dtype=np.float32)
    obj.data.vertices.foreach_get("co", coords)
    matrix = np.array(obj.matrix_world)
    return coords.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]


def compose(scene, vertices):
    center = Vector((vertices.min(axis=0) + vertices.max(axis=0)) / 2)
    extent = np.ptp(vertices, axis=0)
    scale = max(extent)

    def softbox(label, position, radius, power, color):
        light = bpy.data.lights.new(label, "AREA")
        light.energy = power * scale**2
        light.shape = "DISK"
        light.size = radius * scale
        light.color = color
        obj = bpy.data.objects.new(label, light)
        scene.collection.objects.link(obj)
        obj.location = center + Vector(position) * scale
        obj.rotation_euler = (center - obj.location).to_track_quat("-Z", "Y").to_euler()

    softbox("North window", (-1.3, -1.9, 2.2), 1.7, 103, (1, .91, .83))
    softbox("Skylight", (1, 1.4, 1.8), 1.65, 56, (.89, .94, 1))
    scene.world = bpy.data.worlds.new("Soft room")
    scene.world.use_nodes = True
    background = scene.world.node_tree.nodes.get("Background")
    background.inputs[0].default_value = (.91, .94, 1, 1)
    background.inputs[1].default_value = .65

    # Lower the viewing angle on taller pieces and frame the projected
    # silhouette itself so sparse meshes don't get oversized margins.
    camera = bpy.data.cameras.new("Camera")
    obj = bpy.data.objects.new("Camera", camera)
    scene.collection.objects.link(obj)
    scene.camera = obj
    camera.type = "ORTHO"
    az = math.radians(20)
    el = math.radians(max(7, min(19, 22 - 9 * extent[2])))
    direction = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    rotation = (-direction).to_track_quat("-Z", "Y")
    obj.rotation_euler = rotation.to_euler()
    projected = vertices @ np.array(rotation.to_matrix())
    width, height, _ = np.ptp(projected, axis=0)
    midpoint = Vector((projected.max(axis=0) + projected.min(axis=0)) / 2)
    obj.location = rotation @ midpoint + direction * scale * 5
    longest = max(width, height)
    camera.ortho_scale = longest * 1.035
    scene.render.resolution_x = round(width / longest * 660)
    scene.render.resolution_y = round(height / longest * 660)


def render(model):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    cycles = scene.cycles
    cycles.samples = 22
    cycles.use_denoising = False
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = .04
    cycles.adaptive_min_samples = 3
    cycles.max_bounces = 3
    cycles.diffuse_bounces = 1
    cycles.glossy_bounces = 1
    cycles.transmission_bounces = 3
    cycles.sample_clamp_indirect = 2
    cycles.sample_clamp_direct = 4
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 87
    scene.render.filepath = str(OUTPUT / f"{model}.webp")
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    scene.view_settings.exposure = -.12

    source = ROOT / "public/ar/models" / f"{model}.glb"
    bpy.ops.import_scene.gltf(filepath=str(source))
    bpy.context.view_layer.update()
    meshes = [obj for obj in scene.objects if obj.type == "MESH"]
    color = swatch(meshes, source)
    compose(scene, np.concatenate([points(obj) for obj in meshes]))
    bpy.ops.render.render(write_still=True)
    return color


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    palette = json.loads(PALETTE.read_text())
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    models = args or sorted(palette)
    available = json.loads((ROOT / "data/ar-models.json").read_text()).values()
    unknown = set(models).difference(available)
    if unknown:
        raise ValueError(f"Unknown model IDs {sorted(unknown)}")
    for model in models:
        palette[model] = render(model)
    PALETTE.write_text(json.dumps(palette, sort_keys=True, indent=2) + "\n")
