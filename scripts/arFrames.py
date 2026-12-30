"""Rebuild the dimension-only AR assets after editing data/dimensions.json.

Run locally with Python 3.12 and usd-core==26.11, then commit the resulting
public/ar/frames files. Production builds only need Node and the static assets.
"""
from datetime import datetime
from itertools import product
import json
import os
from pathlib import Path
from struct import pack
from tempfile import TemporaryDirectory

from pxr import Gf, Kind, Sdf, Usd, UsdGeom, UsdShade, UsdUtils

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "public/ar/frames"
MODELS = json.loads((ROOT / "data/ar-models.json").read_text())
# Linear RGB for both UsdPreviewSurface and glTF PBR.
COLORS = {"Cobalt": (0.008, 0.134, 0.82), "Front": (1.0, 0.67, 0.005)}


class Mesh:
    def __init__(self):
        self.points = []
        self.normals = []
        self.indices = []
        self.index = {}

    def face(self, bounds, axis, side):
        """One exposed quad. The same winding is used for both file types."""
        normal = [0, 0, 0]
        normal[axis] = 1 if side else -1
        vertices = []
        for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)):
            point = [0, 0, 0]
            for i, bit in enumerate((side, u, v)):
                j = (axis + i) % 3
                point[j] = bounds[j][bit]
            key = (*point, *normal)
            if key not in self.index:
                self.index[key] = len(self.points)
                self.points.append(point)
                self.normals.append(normal)
            vertices.append(self.index[key])
        a, b, c, d = vertices if side else reversed(vertices)
        self.indices.extend((a, b, c, a, c, d))

    def extent(self):
        return [tuple(map(fn, zip(*self.points))) for fn in (min, max)]


def frame(width, depth, height):
    # Millimetres -> metres. Y is up, +Z is the front, base centred at (0,0,0).
    spans = [width / 1000, height / 1000, depth / 1000]
    origin = [-spans[0] / 2, 0, -spans[2] / 2]
    bar = min(0.015, 0.067 * min(spans), 0.016 * max(spans))
    corner = min(0.22 * min(spans), 5 * bar)
    bands = []
    for start, length in zip(origin, spans):
        end = start + length
        bands.append(((start, start + bar), (end - bar, end)))
    blue, gold = Mesh(), Mesh()
    # Only draw the three exposed sides of each corner, then connect the
    # corners with open-ended rails. No overlapping faces or hidden planes.
    for sides in product((0, 1), repeat=3):
        bounds = [b[s] for b, s in zip(bands, sides)]
        for axis, side in enumerate(sides):
            (gold if sides[2] else blue).face(bounds, axis, side)
    for axis in range(3):
        others = [i for i in range(3) if i != axis]
        start, end = bands[axis][0][1], bands[axis][1][0]
        for sides in product((0, 1), repeat=2):
            bounds = [None] * 3
            for i, side in zip(others, sides):
                bounds[i] = bands[i][side]
            segments = [(start, end, blue)]
            if axis != 2 and sides[1]:
                # Four gold brackets distinguish the front face from the back.
                left = origin[axis] + corner
                right = origin[axis] + spans[axis] - corner
                segments = [(start, left, gold), (left, right, blue), (right, end, gold)]
            for low, high, mesh in segments:
                bounds[axis] = (low, high)
                for face in others:
                    for side in (0, 1):
                        mesh.face(bounds, face, side)
    return {"Cobalt": blue, "Front": gold}


def glb(parts):
    binary = bytearray()
    views, accessors, materials, primitives = [], [], [], []

    def attribute(data, indices=False, extent=None):
        payload = pack("<" + str(len(data)) + ("H" if indices else "f"), *data)
        views.append(dict(buffer=0, byteOffset=len(binary), byteLength=len(payload),
                          target=34963 if indices else 34962))
        binary.extend(payload)
        binary.extend(bytes(-len(binary) % 4))
        acc = dict(bufferView=len(views) - 1, componentType=5123 if indices else 5126,
                   type="SCALAR" if indices else "VEC3",
                   count=len(data) if indices else len(data) // 3)
        if extent:
            acc["min"], acc["max"] = extent
        accessors.append(acc)
        return len(accessors) - 1

    for name, part in parts.items():
        pbr = dict(baseColorFactor=[*COLORS[name], 1], metallicFactor=0, roughnessFactor=0.56)
        materials.append(dict(name=name, pbrMetallicRoughness=pbr))
        position = attribute([v for xyz in part.points for v in xyz], extent=part.extent())
        normal = attribute([v for xyz in part.normals for v in xyz])
        primitives.append(dict(attributes=dict(POSITION=position, NORMAL=normal),
                               indices=attribute(part.indices, indices=True),
                               material=len(materials) - 1))
    doc = dict(asset=dict(version="2.0", generator="FurniRadar"),
               scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name="Frame")],
               meshes=[dict(primitives=primitives)], materials=materials, accessors=accessors,
               bufferViews=views, buffers=[dict(byteLength=len(binary))])
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    return (pack("<4sII", b"glTF", 2, 28 + len(header) + len(binary))
            + pack("<I4s", len(header), b"JSON") + header
            + pack("<I4s", len(binary), b"BIN\x00") + binary)


def usdz(parts):
    stage = Usd.Stage.CreateInMemory()
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    root = UsdGeom.Xform.Define(stage, "/Frame").GetPrim()
    stage.SetDefaultPrim(root)
    Usd.ModelAPI(root).SetKind(Kind.Tokens.component)
    UsdGeom.Scope.Define(stage, "/Frame/Materials")
    for name, part in parts.items():
        mesh = UsdGeom.Mesh.Define(stage, "/Frame/" + name)
        mesh.CreateSubdivisionSchemeAttr("none")
        mesh.CreatePointsAttr(part.points)
        mesh.CreateExtentAttr(part.extent())
        mesh.CreateNormalsAttr(part.normals)
        mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        mesh.CreateFaceVertexCountsAttr([3] * (len(part.indices) // 3))
        mesh.CreateFaceVertexIndicesAttr(part.indices)
        path = "/Frame/Materials/" + name
        material = UsdShade.Material.Define(stage, path)
        shader = UsdShade.Shader.Define(stage, path + "/Shader")
        shader.CreateIdAttr("UsdPreviewSurface")
        shader.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*COLORS[name]))
        shader.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.56)
        material.CreateSurfaceOutput().ConnectToSource(
            shader.CreateOutput("surface", Sdf.ValueTypeNames.Token)
        )
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(material)
    with TemporaryDirectory() as tmp:
        model = str(Path(tmp) / "Frame.usdc")
        archive = Path(tmp) / "Frame.usdz"
        stage.GetRootLayer().Export(model)
        # USDZ stores the root file timestamp. Keep repeated runs byte-stable.
        stamp = datetime(2000, 1, 1).timestamp()
        os.utime(model, (stamp, stamp))
        if not UsdUtils.CreateNewARKitUsdzPackage(Sdf.AssetPath(model), str(archive)):
            raise RuntimeError("Cannot package frame for AR Quick Look")
        return archive.read_bytes()


if __name__ == "__main__":
    dimensions = json.loads((ROOT / "data/dimensions.json").read_text())
    sizes = {tuple(round(cm * 10) for cm in size)
             for sku, size in dimensions.items() if sku not in MODELS}
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for size in sorted(sizes):
        parts = frame(*size)
        stem = "-".join(map(str, size))
        for ext, encode in (("glb", glb), ("usdz", usdz)):
            path = OUTPUT / f"{stem}.{ext}"
            data = encode(parts)
            if not path.exists() or path.read_bytes() != data:
                path.write_bytes(data)
    print(f"Generated {len(sizes)} true-scale frames for iOS and Android")
