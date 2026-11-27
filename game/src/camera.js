// The camera: a chase view that follows the aeroplane, and a cockpit view
// from the pilot's seat. The chase camera eases after the aeroplane so it
// never snaps, and the mouse can drag it into a free look that drifts back
// to the tail when released.
import { basisFromAttitude, makeCamera, add, scale, vec } from './math3d.js';

export function createCameraRig() {
  return {
    mode: 'chase', // 'chase' | 'cockpit'
    pos: vec(0, 60, 1200),
    lookYaw: 0, // free-look yaw offset, radians, decays to 0
    lookPitch: 0, // free-look pitch offset, radians, decays to 0
  };
}

export function toggleCamera(rig) {
  rig.mode = rig.mode === 'chase' ? 'cockpit' : 'chase';
  rig.lookYaw = 0;
  rig.lookPitch = 0;
}

export function addLook(rig, dx, dy) {
  rig.lookYaw -= dx * 0.0032;
  rig.lookPitch -= dy * 0.0028;
  rig.lookYaw = Math.max(-1.2, Math.min(1.2, rig.lookYaw));
  rig.lookPitch = Math.max(-0.5, Math.min(0.5, rig.lookPitch));
}

// Ease the rig toward where it should be and return a camera for it.
export function updateCamera(rig, plane, dt) {
  const basis = basisFromAttitude(plane.yaw, plane.pitch, plane.roll);
  const fwd = basis.forward;
  const up = basis.up;
  const right = basis.right;
  let targetPos;
  let targetLook;
  if (rig.mode === 'cockpit') {
    targetPos = add(add(plane.pos, scale(fwd, 1.1)), scale(up, 0.95));
    targetLook = add(add(targetPos, scale(fwd, 30)), add(scale(right, rig.lookYaw * 12), scale(up, rig.lookPitch * 10)));
  } else {
    targetPos = add(add(plane.pos, scale(fwd, -15.5)), scale(up, 4.4));
    targetLook = add(add(plane.pos, scale(fwd, 26)), scale(up, 1.2));
    // Free look swings the look point around the aeroplane.
    targetLook = add(targetLook, add(scale(right, rig.lookYaw * 30), scale(up, rig.lookPitch * 18)));
  }
  // Snap on the first frame, ease after that.
  const dist = Math.hypot(
    targetPos.x - rig.pos.x, targetPos.y - rig.pos.y, targetPos.z - rig.pos.z,
  );
  if (dist > 120) {
    rig.pos = targetPos;
  } else {
    const k = Math.min(1, 7 * dt);
    rig.pos = {
      x: rig.pos.x + (targetPos.x - rig.pos.x) * k,
      y: rig.pos.y + (targetPos.y - rig.pos.y) * k,
      z: rig.pos.z + (targetPos.z - rig.pos.z) * k,
    };
  }
  rig.lookYaw *= Math.max(0, 1 - 0.9 * dt);
  rig.lookPitch *= Math.max(0, 1 - 0.9 * dt);
  // The mode rides along so the renderer can soften the propeller disc
  // when the pilot sits right behind it.
  const cam = makeCamera(rig.pos, targetLook, vec(0, 1, 0));
  cam.mode = rig.mode;
  return cam;
}
