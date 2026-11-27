// 3D vector and camera math for the software renderer. Vectors are plain
// {x, y, z} objects; the aeroplane's attitude is a yaw (heading), a pitch
// and a roll, from which the forward/right/up basis is built. The camera
// is a position plus a look direction; projection turns a world point into
// screen pixels, or null when it is behind the near plane.
export function vec(x, y, z) {
  return { x, y, z };
}
export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
export function scale(a, s) {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}
export function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
export function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
export function length(a) {
  return Math.hypot(a.x, a.y, a.z);
}
export function normalize(a) {
  const len = length(a) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

// Attitude basis. Heading 0 faces north (-z), positive yaw turns right,
// positive pitch raises the nose, positive roll banks right.
export function basisFromAttitude(yaw, pitch, roll) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const forward = { x: sy * cp, y: sp, z: -cy * cp };
  const rightFlat = { x: cy, y: 0, z: sy };
  const upFlat = { x: 0, y: 1, z: 0 };
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const right = {
    x: rightFlat.x * cr + upFlat.x * sr,
    y: rightFlat.y * cr + upFlat.y * sr,
    z: rightFlat.z * cr + upFlat.z * sr,
  };
  const up = {
    x: -rightFlat.x * sr + upFlat.x * cr,
    y: -rightFlat.y * sr + upFlat.y * cr,
    z: -rightFlat.z * sr + upFlat.z * cr,
  };
  return { forward, right, up };
}

// Turn a local-space point (forward = -z, up = +y, right = +x) into world
// space with the given attitude basis and origin.
export function localToWorld(local, basis, origin) {
  return {
    x: origin.x + basis.right.x * local.x + basis.up.x * local.y + basis.forward.x * -local.z,
    y: origin.y + basis.right.y * local.x + basis.up.y * local.y + basis.forward.y * -local.z,
    z: origin.z + basis.right.z * local.x + basis.up.z * local.y + basis.forward.z * -local.z,
  };
}

// A camera is a position and an orthonormal basis looking down +forward.
export function makeCamera(position, lookAt, upHint) {
  const forward = normalize(sub(lookAt, position));
  const right = normalize(cross(forward, upHint));
  const up = cross(right, forward);
  return { position, forward, right, up };
}

// Project a world point to screen space. Returns {x, y, depth} or null
// when the point sits behind the near plane.
export function projectPoint(point, camera, focal, width, height) {
  const d = sub(point, camera.position);
  const cx = dot(d, camera.right);
  const cy = dot(d, camera.up);
  const cz = dot(d, camera.forward);
  if (cz < 0.6) return null;
  return {
    x: width / 2 + (cx * focal) / cz,
    y: height / 2 - (cy * focal) / cz,
    depth: cz,
  };
}

// Focal length in pixels for a vertical field of view.
export function focalLength(height, fovDegrees) {
  return height / 2 / Math.tan(((fovDegrees / 2) * Math.PI) / 180);
}

// Heading in degrees from a yaw angle, 0 = north, clockwise.
export function yawToDegrees(yaw) {
  return ((yaw * 180) / Math.PI % 360 + 360) % 360;
}
