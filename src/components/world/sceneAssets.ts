export const viewerSource =
  "/ar/viewer/model-viewer-" +
  process.env.NEXT_PUBLIC_VIEWER_VERSION +
  ".min.js";

// Start the independent GLB requests while a renderer loads. Match Three's
// same-origin fetch credentials so the renderer can consume each preload.
export function preloadMeshes(sources: string[]) {
  const hints = Array.from(new Set(sources), (href) => {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "fetch";
    link.crossOrigin = "anonymous";
    link.href = href;
    document.head.appendChild(link);
    return link;
  });
  return () => hints.forEach((link) => link.remove());
}
