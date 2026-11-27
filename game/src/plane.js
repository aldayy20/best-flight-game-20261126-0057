// The Merpati-7 courier aeroplane: its low-poly mesh and its arcade flight
// model. The mesh is built from boxes and wedges in local space (nose
// toward -z); the flight step moves the aeroplane by throttle, pitch, bank
// and gravity, and decides landings and crashes against the terrain.
import { FLIGHT, PALETTE, STRIPS } from './config.js';
import { basisFromAttitude, localToWorld, vec } from './math3d.js';

export const EVENT_NONE = 0;
export const EVENT_TOUCHDOWN = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASHED = 4;
export const EVENT_STALLED = 8;
export const EVENT_FUEL_EMPTY = 16;

// The strip under a point, if the point is on one: a landing only counts
// as a landing when the wheels meet a strip, not any flat ground.
function stripUnder(x, z) {
  for (const strip of STRIPS) {
    const dx = x - strip.x;
    const dz = z - strip.z;
    const along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
    const across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
    if (Math.abs(along) < strip.length / 2 && Math.abs(across) < strip.width / 2) return strip;
  }
  return null;
}

// One box as 12 triangles, in local space, centred at (cx, cy, cz).
function boxTriangles(cx, cy, cz, sx, sy, sz, color) {
  const x0 = cx - sx / 2; const x1 = cx + sx / 2;
  const y0 = cy - sy / 2; const y1 = cy + sy / 2;
  const z0 = cz - sz / 2; const z1 = cz + sz / 2;
  const v = (x, y, z) => vec(x, y, z);
  const faces = [
    [v(x0, y0, z0), v(x1, y0, z0), v(x1, y1, z0), v(x0, y1, z0)],
    [v(x1, y0, z1), v(x0, y0, z1), v(x0, y1, z1), v(x1, y1, z1)],
    [v(x0, y1, z0), v(x1, y1, z0), v(x1, y1, z1), v(x0, y1, z1)],
    [v(x0, y0, z1), v(x1, y0, z1), v(x1, y0, z0), v(x0, y0, z0)],
    [v(x1, y0, z0), v(x1, y0, z1), v(x1, y1, z1), v(x1, y1, z0)],
    [v(x0, y0, z1), v(x0, y0, z0), v(x0, y1, z0), v(x0, y1, z1)],
  ];
  const tris = [];
  for (const f of faces) {
    tris.push({ a: f[0], b: f[1], c: f[2], color });
    tris.push({ a: f[0], b: f[2], c: f[3], color });
  }
  return tris;
}

// A tapered nose: a four-sided wedge that narrows toward -z.
function noseTriangles(color) {
  const v = (x, y, z) => vec(x, y, z);
  const a = v(-0.42, -0.35, -1.6); const b = v(0.42, -0.35, -1.6);
  const c = v(0.42, 0.35, -1.6); const d = v(-0.42, 0.35, -1.6);
  const tip = v(0, 0, -2.9);
  return [
    { a, b, c: tip, color }, { a: b, b: c, c: tip, color },
    { a: c, b: d, c: tip, color }, { a: d, b: a, c: tip, color },
    { a, b: d, c, color }, { a, b: b, c: d, color },
  ];
}

// The whole aeroplane, cream with a teal stripe, in local space.
export function buildPlaneMesh() {
  const tris = [];
  const cream = PALETTE.planeCream;
  const teal = PALETTE.planeTeal;
  const dark = PALETTE.planeDark;
  tris.push(...boxTriangles(0, 0, 0.2, 0.95, 0.95, 3.6, cream)); // fuselage
  tris.push(...boxTriangles(0, 0.12, 0.2, 1.0, 0.22, 3.6, teal)); // cheatline stripe
  tris.push(...noseTriangles(cream)); // tapered nose
  tris.push(...boxTriangles(0, 0.05, -0.35, 11.0, 0.18, 1.7, cream)); // main wing
  tris.push(...boxTriangles(-5.35, 0.05, -0.35, 0.5, 0.18, 1.7, teal)); // left tip
  tris.push(...boxTriangles(5.35, 0.05, -0.35, 0.5, 0.18, 1.7, teal)); // right tip
  tris.push(...boxTriangles(0, 0.08, 2.0, 4.2, 0.14, 1.0, cream)); // tailplane
  tris.push(...boxTriangles(0, 0.75, 2.0, 0.14, 1.5, 1.1, teal)); // fin
  tris.push(...boxTriangles(0, 0.62, -0.75, 0.62, 0.5, 1.15, '#20262b')); // canopy
  tris.push(...boxTriangles(-0.85, -0.72, -0.5, 0.16, 0.55, 0.16, dark)); // left gear leg
  tris.push(...boxTriangles(0.85, -0.72, -0.5, 0.16, 0.55, 0.16, dark)); // right gear leg
  tris.push(...boxTriangles(-0.85, -1.02, -0.5, 0.3, 0.3, 0.3, dark)); // left wheel
  tris.push(...boxTriangles(0.85, -1.02, -0.5, 0.3, 0.3, 0.3, dark)); // right wheel
  tris.push(...boxTriangles(0, -0.7, 2.05, 0.14, 0.5, 0.14, dark)); // tail wheel leg
  return tris;
}

// Navigation lights: left red, right green, tail white. Drawn as glow
// dots by the renderer, not as mesh triangles.
export function navLightPositions() {
  return [
    { local: vec(-5.55, 0.05, -0.35), color: '#ff3b30' },
    { local: vec(5.55, 0.05, -0.35), color: '#34e07a' },
    { local: vec(0, 0.1, 2.35), color: '#ffffff' },
  ];
}

export function createFlight(mission, startStrip) {
  const y = startStrip
    ? 12 + FLIGHT.gearHeight + 0.05
    : 60;
  return {
    pos: vec(startStrip ? startStrip.x : -350, y, startStrip ? startStrip.z : 1150),
    // The nose points down the strip: a strip's heading runs along its
    // long axis, and forward is (sin yaw, -cos yaw), so the runway-aligned
    // yaw is PI minus the strip heading, not the heading itself.
    yaw: Math.PI - (startStrip ? startStrip.heading : 0.35),
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: mission.fuelStart,
    damage: 0,
    gearDown: true,
    flapsDown: false,
    onGround: Boolean(startStrip),
    verticalSpeed: 0,
    stalled: false,
    engineOut: false,
    time: 0,
  };
}

// One fixed physics step. `input` carries -1..1 pitch/roll stick values and
// throttle up/down flags; `terrain` answers heightAt; `wind` is the
// current wind vector. Returns an event bitmask.
export function stepFlight(state, input, dt, terrain, wind) {
  let events = EVENT_NONE;
  state.time += dt;

  // Throttle, then the forces along the nose.
  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + FLIGHT.throttleRate * dt);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - FLIGHT.throttleRate * dt);
  if (state.fuel <= 0 && !state.engineOut) {
    state.engineOut = true;
    state.throttle = 0;
    events |= EVENT_FUEL_EMPTY;
  }

  // Stick: pitch and roll ease toward the commanded rates.
  const targetPitch = input.pitch * 0.55;
  const targetRoll = input.roll * 1.05;
  state.pitch += (targetPitch - state.pitch) * Math.min(1, 2.4 * dt);
  state.roll += (targetRoll - state.roll) * Math.min(1, 2.8 * dt);
  state.pitch = Math.max(-0.62, Math.min(0.62, state.pitch));
  state.roll = Math.max(-1.15, Math.min(1.15, state.roll));

  // Banked turn: the nose follows the bank, faster when slow.
  const turnRate = (FLIGHT.gravity * Math.tan(state.roll) / Math.max(state.speed, 25)) * 2.0;
  state.yaw -= turnRate * dt;

  // Speed: thrust minus drag minus the gravity along the nose.
  const stallSpeed = state.flapsDown ? FLIGHT.stallSpeed - 4 : FLIGHT.stallSpeed;
  const drag = FLIGHT.dragK * state.speed * state.speed + FLIGHT.baseDrag
    + (state.flapsDown ? 2.4 : 0) + (state.gearDown && !state.onGround ? 0.8 : 0);
  state.speed += (state.throttle * FLIGHT.accelPerThrottle - drag
    - FLIGHT.gravity * Math.sin(state.pitch) * FLIGHT.climbFactor) * dt;
  state.speed = Math.max(0, Math.min(95, state.speed));

  // Lift and sink: below the stall speed the wing gives up.
  state.stalled = state.speed < stallSpeed && !state.onGround;
  let vy = state.speed * Math.sin(state.pitch) * FLIGHT.climbFactor;
  if (state.stalled) {
    vy -= FLIGHT.sinkAtStall * (1 - state.speed / stallSpeed);
    state.pitch -= 0.25 * dt; // the nose drops on its own
    events |= EVENT_STALLED;
  }
  state.verticalSpeed = vy;

  // Move, with the wind pushing the ground track. A plane on the ground
  // rolls instead of flying: it moves only in the ground block below, so
  // the air move — and the wind with it — is skipped while it is down.
  // Otherwise a parked aeroplane would drift with the breeze and a
  // take-off roll would cover twice the ground it should.
  const basis = basisFromAttitude(state.yaw, state.pitch, state.roll);
  if (!state.onGround) {
    state.pos.x += (basis.forward.x * state.speed + wind.x) * dt;
    state.pos.y += vy * dt;
    state.pos.z += (basis.forward.z * state.speed + wind.z) * dt;
  }

  // Fuel: the thirstier the throttle, the faster it burns.
  const drain = 0.15 + (FLIGHT.fuelDrainFull - 0.15) * state.throttle;
  state.fuel = Math.max(0, state.fuel - drain * dt);

  // Ground contact: landing or crash, decided by the numbers. The wheels
  // only meet the ground when the aeroplane is sinking onto it or has
  // sunk below it — sitting exactly at wheel height while flying level
  // is not a touchdown, or a take-off would stutter on the strip and
  // kick up dust on every frame after rotating.
  const groundY = terrain.heightAt(state.pos.x, state.pos.z);
  const wheelY = state.pos.y - FLIGHT.gearHeight;
  const sinking = state.verticalSpeed < 0;
  const buried = wheelY < groundY - 0.05;
  if (wheelY <= groundY && !state.onGround && (sinking || buried)) {
    const onWater = groundY <= 0.6;
    const sink = -vy;
    if (onWater || sink > FLIGHT.safeSinkRate || Math.abs(state.roll) > FLIGHT.safeRoll || !state.gearDown) {
      state.damage += onWater ? 100 : 30 + sink * 9;
      state.pos.y = groundY + FLIGHT.gearHeight;
      state.speed *= 0.25;
      events |= EVENT_CRASHED;
      // A wreck sits level: keep the attitude out of the cockpit view,
      // or the pilot stares at their own nose cone from inches away.
      state.pitch = 0;
      state.roll = 0;
      if (state.damage >= 100) state.damage = 100;
      else state.onGround = true; // a rough landing you survive: skid to a stop
    } else {
      state.onGround = true;
      state.pos.y = groundY + FLIGHT.gearHeight;
      state.pitch = 0;
      state.roll = 0;
      events |= EVENT_TOUCHDOWN;
      if (stripUnder(state.pos.x, state.pos.z)) events |= EVENT_LANDED;
    }
  }
  if (state.onGround) {
    state.speed = Math.max(0, state.speed - 14 * dt); // brakes and rolling drag
    state.pos.y = terrain.heightAt(state.pos.x, state.pos.z) + FLIGHT.gearHeight;
    const basisGround = basisFromAttitude(state.yaw, 0, 0);
    state.pos.x += basisGround.forward.x * state.speed * dt;
    state.pos.z += basisGround.forward.z * state.speed * dt;
    if (state.throttle > 0.55 && state.speed > 24) {
      state.onGround = false; // rotate: the take-off roll becomes a flight
    }
  }
  return events;
}

// The aeroplane's world-space mesh triangles for this frame.
export function planeWorldTriangles(state) {
  const basis = basisFromAttitude(state.yaw, state.pitch, state.roll);
  const mesh = buildPlaneMesh();
  const out = [];
  for (const tri of mesh) {
    out.push({
      a: localToWorld(tri.a, basis, state.pos),
      b: localToWorld(tri.b, basis, state.pos),
      c: localToWorld(tri.c, basis, state.pos),
      color: tri.color,
    });
  }
  return out;
}
