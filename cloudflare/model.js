// Use a lossless representation prepared once per release. Browser fetches,
// Android Scene Viewer and byte-range readers retain the same public GLB URL.
export function acceptsGzip(request) {
  const accepted =
    request.cf?.clientAcceptEncoding ?? request.headers.get("Accept-Encoding");
  return accepted?.split(",").some((part) => {
    const token = part
      .trim()
      .match(/^gzip(?:\s*;\s*q=(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i);
    return token && (token[1] === undefined || Number(token[1]) > 0);
  });
}

// Assets may ignore Range and respond with the entire file. Some native AR
// readers first request a header or the ZIP directory. Honor a single range
// of a small, unencoded mesh, leaving native 206s and other responses intact.
async function partialModel(request, file) {
  const range = request.headers.get("Range")?.trim();
  if (!range || file.status !== 200 || file.headers.has("Content-Encoding"))
    return file;
  const match = /^bytes=(\d{0,15})-(\d{0,15})$/i.exec(range);
  if (!match || (!match[1] && !match[2])) return file;
  const validator = request.headers.get("If-Range");
  if (
    validator &&
    (validator.startsWith("W/") ||
      (validator !== file.headers.get("ETag") &&
        validator !== file.headers.get("Last-Modified")))
  )
    return file;
  if (match[1] && match[2] && Number(match[2]) < Number(match[1])) return file;
  if (Number(file.headers.get("Content-Length")) > 4 * 1024 * 1024) return file;
  // The Assets binding may not set Content-Length until after this Worker
  // returns. Read only model files from this release, never an external URL.
  const bytes = await file.arrayBuffer();
  const size = bytes.byteLength;

  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Number(match[2]) : size - 1;
  if (start >= size) {
    return new Response(null, {
      status: 416,
      headers: {
        "Content-Range": "bytes */" + size,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store",
      },
    });
  }
  const last = Math.min(end, size - 1);
  const headers = new Headers(file.headers);
  headers.set("Content-Range", "bytes " + start + "-" + last + "/" + size);
  headers.set("Content-Length", String(last - start + 1));
  headers.set("Accept-Ranges", "bytes");
  return new Response(new Uint8Array(bytes, start, last - start + 1), {
    status: 206,
    headers,
  });
}

export async function modelResponse(request, assets, id, format) {
  if (
    format === "glb" &&
    request.method === "GET" &&
    !request.headers.has("Range") &&
    acceptsGzip(request)
  ) {
    try {
      const file = await assets.fetch(
        "https://furniradar.com/_i18n/mesh-" + id + ".bin"
      );
      if (file.status === 200 && file.body) {
        return new Response(file.body, {
          encodeBody: "manual",
          headers: {
            "Content-Encoding": "gzip",
            "Content-Type": "model/gltf-binary",
            Vary: "Accept-Encoding",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control":
              "public, max-age=86400, stale-while-revalidate=3600",
          },
        });
      }
    } catch {
      // An older package or unavailable compressed asset can use the original.
    }
  }
  const original = await assets.fetch(request);
  return request.method === "GET" ? partialModel(request, original) : original;
}
