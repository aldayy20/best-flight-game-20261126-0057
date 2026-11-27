// The screenshot scenes behind ?shot=cover|rings|landing|cockpit. Each one
// stages the real game — same world, same aeroplane, same rules — at a
// composed moment: the aeroplane is placed on a real approach, the physics
// settles for half a second, and the frame is what the game genuinely
// looks like there. The same seed always gives the same frame.
import { STRIPS } from './config.js';

// Put the aeroplane on the approach to a ring, `distance` metres out,
// at the ring's own height, heading straight at it.
function approachRing(flight, ring, distance, speed, throttle) {
  const dir = ring.dir;
  flight.pos.x = ring.pos.x - dir.x * distance;
  flight.pos.y = ring.pos.y;
  flight.pos.z = ring.pos.z - dir.z * distance;
  flight.yaw = Math.atan2(dir.x, -dir.z);
  flight.pitch = 0;
  flight.roll = 0;
  flight.speed = speed;
  flight.throttle = throttle;
  flight.onGround = false;
  flight.fuel = 82;
}

// Put the aeroplane on final approach to a strip: gear and flaps down,
// on the glide path, the runway filling the view ahead.
function finalApproach(flight, strip, distance, height, speed) {
  const s = Math.sin(strip.heading);
  const c = Math.cos(strip.heading);
  flight.pos.x = strip.x - s * distance;
  flight.pos.y = 12 + height;
  flight.pos.z = strip.z - c * distance;
  // Nose down the centreline toward the strip: forward is
  // (sin yaw, -cos yaw), so the runway-aligned yaw is PI minus heading.
  flight.yaw = Math.PI - strip.heading;
  flight.pitch = -0.06;
  flight.roll = 0;
  flight.speed = speed;
  flight.throttle = 0.42;
  flight.gearDown = true;
  flight.flapsDown = true;
  flight.onGround = false;
  flight.fuel = 64;
}

// Set the game to the named scene and return the screen to draw over it.
export function stageShot(name, game) {
  const { flight, mission, camera } = game;
  const rings = mission.rings;
  if (name === 'rings' && rings.length > 3) {
    // The fourth ring has the cleanest run-in: open air all the way,
    // so the gate hangs in the middle of the frame over the ridges.
    approachRing(flight, rings[3], 170, 58, 0.7);
    camera.mode = 'chase';
    return { screen: 'play' };
  }
  if (name === 'landing') {
    // Karang beach strip: the final comes in over open sea, so the
    // runway stays in clear view all the way down. Short final, close
    // in, so the strip fills the frame ahead of the aeroplane.
    finalApproach(flight, STRIPS[2], 200, 22, 32);
    camera.mode = 'chase';
    return { screen: 'play' };
  }
  if (name === 'cockpit' && rings.length > 0) {
    approachRing(flight, rings[0], 420, 56, 0.66);
    camera.mode = 'cockpit';
    return { screen: 'play' };
  }
  // Cover: the aeroplane on the run-in to the first ring, the island,
  // the sea and the ring all in the frame.
  if (rings.length > 0) {
    approachRing(flight, rings[0], 380, 55, 0.65);
  } else {
    flight.pos.x = -900;
    flight.pos.y = 260;
    flight.pos.z = 1400;
    flight.yaw = 0.6;
    flight.speed = 55;
    flight.throttle = 0.65;
  }
  camera.mode = 'chase';
  return { screen: 'play' };
}
