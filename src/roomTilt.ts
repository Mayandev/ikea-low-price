export type Attitude = { beta: number; gamma: number; angle: number };

// Some browsers expose requestPermission even when readings are available.
// "auto" listens passively. Only an explicit tap may request permission.
export function initialRoomTilt(
  reducedMotion: boolean,
  canListen: boolean,
  preference: string | null
) {
  if (reducedMotion) return "static";
  if (!canListen) return "pointer";
  return preference === "off" ? "off" : "auto";
}

// Ignore small hand tremors. Saturate after about 16° of travel.
function offset(delta: number) {
  if (Math.abs(delta) <= 0.75) return 0;
  return Math.sign(delta) * Math.min(1, (Math.abs(delta) - 0.75) / 15);
}

export function roomTilt(origin: Attitude, current: Attitude) {
  // The sensor axes stay in the device's natural orientation. Angles can
  // wrap at ±90° (gamma) and ±180° (beta), particularly in landscape.
  const x = offset(((current.gamma - origin.gamma + 270) % 180) - 90);
  const y = offset(((current.beta - origin.beta + 540) % 360) - 180);
  switch (current.angle) {
    case 90:
      return [y, -x];
    case -90:
    case 270:
      return [-y, x];
    case 180:
    case -180:
      return [-x, -y];
    default:
      return [x, y];
  }
}
