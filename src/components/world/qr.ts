import qrCode from "qrcode-generator";

export function qr(link: string) {
  const code = qrCode(0, "M");
  code.addData(link);
  code.make();
  const n = code.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (code.isDark(y, x)) path += "M" + x + " " + y + "h1v1h-1z";
  return { path, viewBox: "-4 -4 " + (n + 8) + " " + (n + 8) };
}
