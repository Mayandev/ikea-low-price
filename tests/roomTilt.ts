import { strict as assert } from "assert";
import { initialRoomTilt, roomTilt } from "../src/roomTilt";

for (const preference of [null, "on", "off"]) {
  assert.equal(initialRoomTilt(true, true, preference), "static");
  assert.equal(initialRoomTilt(false, false, preference), "pointer");
  assert.equal(
    initialRoomTilt(false, true, preference),
    preference === "off" ? "off" : "auto"
  );
}

const neutral = { beta: 46, gamma: -3, angle: 0 };
function pose(beta: number, gamma: number, angle = 0) {
  return roomTilt({ ...neutral, angle }, { beta, gamma, angle });
}

assert.deepEqual(pose(46, -3), [0, 0]);
assert.deepEqual(pose(45.5, -2.5), [0, 0]);
assert.deepEqual(pose(37.75, 40), [1, -0.5]);
assert.deepEqual(pose(37.75, 40, 90), [-0.5, -1]);
assert.deepEqual(pose(37.75, 40, -90), [0.5, 1]);
assert.deepEqual(pose(37.75, 40, 270), [0.5, 1]);
assert.deepEqual(pose(37.75, 40, 180), [-1, 0.5]);
const [x, y] = roomTilt(
  { beta: 179, gamma: -89, angle: 0 },
  { beta: -179, gamma: 89, angle: 0 }
);
assert(x < 0 && x > -0.1 && y > 0 && y < 0.1);
