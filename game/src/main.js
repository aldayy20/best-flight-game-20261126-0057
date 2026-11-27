// Boot and the one loop: input is read every frame, the flight advances in
// fixed 1/60 s steps, the missions watch the flight, and the renderer and
// the HUD paint what is there. The game moves between title, briefing,
// play, paused, crashed and complete.
//
// ?seed=N fixes the island. ?shot=cover|rings|landing|cockpit (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { VIEW, STEP, BEST_KEY, MISSIONS, STRIPS, BEACON } from './config.js';
import { createRandom } from './random.js';
import { createTerrain } from './terrain.js';
import { createFlight, stepFlight, planeWorldTriangles, navLightPositions, EVENT_TOUCHDOWN, EVENT_CRASHED, EVENT_FUEL_EMPTY } from './plane.js';
import { createCameraRig, updateCamera, toggleCamera, addLook } from './camera.js';
import { createRenderer } from './render.js';
import { drawHUD, drawTitle, drawBriefing, drawPaused, drawCrashed, drawComplete } from './hud.js';
import { missionDef, createMissionRunner } from './missions.js';
import { createAudio } from './audio.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_CAMERA, ACTION_GEAR, ACTION_FLAPS, ACTION_MUTE } from './input.js';
import { stageShot } from './shots.js';
import { basisFromAttitude, localToWorld, vec } from './math3d.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const terrain = createTerrain(seed);
const random = createRandom(seed + 31);

// The static world the renderer draws every frame.
const world = {
  terrainTris: terrain.buildMesh(),
  stripTris: terrain.buildStrips().flatMap((q) => [
    { a: q.a, b: q.b, c: q.c, color: q.color },
    { a: q.a, b: q.c, c: q.d, color: q.color },
  ]),
  clouds: terrain.buildClouds(random),
  rings: [],
  particles: [],
  beaconTop: { x: BEACON.x, y: terrain.heightAt(BEACON.x, BEACON.z) + 44, z: BEACON.z },
  houses: [],
  trees: [],
  houseTris() { return houseTriangles(this.houses, this.camPos); },
  treeTris() { return treeTriangles(this.trees, this.camPos); },
  camPos: vec(0, 60, 1200),
};
{
  const settled = terrain.buildSettlements(random);
  world.houses = settled.houses;
  world.trees = settled.trees;
}

// Houses as little boxes with coloured roofs, only near the camera.
function houseTriangles(houses, camPos) {
  const out = [];
  for (const h of houses) {
    const d = Math.hypot(h.x - camPos.x, h.z - camPos.z);
    if (d > 1100) continue;
    const y = h.y;
    const hw = h.w / 2;
    const hd = h.d / 2;
    const s = Math.sin(h.heading);
    const c = Math.cos(h.heading);
    const corner = (ax, az, ay) => ({
      x: h.x + ax * c - az * s,
      y: ay,
      z: h.z + ax * s + az * c,
    });
    const a = corner(-hw, -hd, y); const b = corner(hw, -hd, y);
    const cc = corner(hw, hd, y); const d2 = corner(-hw, hd, y);
    const a2 = corner(-hw, -hd, y + h.hgt); const b2 = corner(hw, -hd, y + h.hgt);
    const c2 = corner(hw, hd, y + h.hgt); const d3 = corner(-hw, hd, y + h.hgt);
    const wall = '#e8dcc0';
    out.push(
      { a, b, c: b2, color: wall }, { a, b: b2, c: a2, color: wall },
      { a: b, b: cc, c: c2, color: wall }, { a: b, b: c2, c: b2, color: wall },
      { a: cc, b: d2, c: d3, color: wall }, { a: cc, b: d3, c: c2, color: wall },
      { a: d2, b: a, c: a2, color: wall }, { a: d2, b: a2, c: d3, color: wall },
      { a: a2, b: b2, c: c2, color: h.roof }, { a: a2, b: c2, c: d3, color: h.roof },
    );
  }
  return out;
}

// Palm trees: a trunk quad and two canopy triangles, near the camera.
function treeTriangles(trees, camPos) {
  const out = [];
  for (const t of trees) {
    const d = Math.hypot(t.x - camPos.x, t.z - camPos.z);
    if (d > 850) continue;
    const lean = t.lean * t.height;
    const top = { x: t.x + lean, y: t.y + t.height, z: t.z };
    out.push(
      { a: { x: t.x - 0.5, y: t.y, z: t.z }, b: { x: t.x + 0.5, y: t.y, z: t.z }, c: top, color: '#6b4a2a' },
      { a: { x: top.x - 3.4, y: top.y - 1.6, z: top.z }, b: { x: top.x + 3.4, y: top.y - 1.6, z: top.z }, c: { x: top.x, y: top.y + 2.6, z: top.z }, color: '#2f6b34' },
      { a: { x: top.x - 2.4, y: top.y - 0.4, z: top.z }, b: { x: top.x + 2.4, y: top.y - 0.4, z: top.z }, c: { x: top.x, y: top.y + 3.4, z: top.z }, color: '#3a7d3e' },
    );
  }
  return out;
}

const renderer = createRenderer(canvas);
const camera = createCameraRig();
const audio = createAudio();
const input = createInput(canvas);

let mission = missionDef('rings');
let runner = createMissionRunner(mission, terrain, seed);
let flight = createFlight(mission, STRIPS[0]);
world.rings = runner.rings;
let screen = 'title';
let best = readBest();
let messages = [];
let particles = world.particles;
let accumulator = 0;
let last = performance.now();
let alarmAt = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}
function announce(message) {
  status.textContent = message;
}
function toast(text, color) {
  messages.push({ text, color: color || '#fff', life: 1 });
  if (messages.length > 4) messages.shift();
}

function spawnRingBurst(pos) {
  for (let i = 0; i < 26; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const b = Math.random() * Math.PI - Math.PI / 2;
    particles.push({
      pos: vec(pos.x, pos.y, pos.z),
      vel: vec(Math.cos(a) * Math.cos(b) * 14, Math.sin(b) * 14 + 4, Math.sin(a) * Math.cos(b) * 14),
      size: 0.9 + Math.random() * 1.4,
      life: 1,
      color: 'rgba(255,210,62,A)',
    });
  }
}
function spawnDust(pos) {
  for (let i = 0; i < 8; i += 1) {
    particles.push({
      pos: vec(pos.x + (Math.random() - 0.5) * 6, pos.y + 0.4, pos.z + (Math.random() - 0.5) * 6),
      vel: vec((Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6),
      size: 0.8 + Math.random() * 1.2,
      life: 1,
      color: 'rgba(210,190,150,A)',
    });
  }
}
function updateParticles(dt) {
  for (const p of particles) {
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    p.vel.y -= 2 * dt;
    p.life -= dt * 0.9;
    p.alpha = Math.max(0, p.life) * 0.85;
  }
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
  // Never let a run of touchdowns fill the sky: the oldest puffs go
  // first, so a scrape along a hillside reads as dust, not a sandstorm.
  if (particles.length > 48) particles.splice(0, particles.length - 48);
}
function updateMessages(dt) {
  for (const m of messages) m.life -= dt * 0.35;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].life <= 0) messages.splice(i, 1);
  }
}

function startMission(def) {
  mission = def;
  runner = createMissionRunner(def, terrain, seed);
  world.rings = runner.rings;
  flight = createFlight(def, STRIPS[0]);
  messages = [];
  particles.length = 0;
  screen = 'briefing';
  announce(`${def.name}. ${def.goal}`);
}

function startFlying() {
  screen = 'play';
  accumulator = 0;
  audio.start();
  announce(`Flying ${mission.name}. ${mission.goal}`);
}

function endSortie(complete) {
  if (complete) {
    screen = 'complete';
    if (runner.state.score > best) {
      best = runner.state.score;
      saveBest(best);
    }
    announce(`Sortie complete. Score ${runner.state.score}.`);
  } else {
    screen = 'crashed';
    if (runner.state.score > best) {
      best = runner.state.score;
      saveBest(best);
    }
    announce(`Sortie over. Score ${runner.state.score}.`);
  }
}

function step() {
  const stick = input.stick();
  const throttle = input.throttleKeys();
  const wind = runner.currentWind(flight.time, flight.pos.y);
  const beforeRings = runner.state.ringIndex;
  const events = stepFlight(
    flight,
    { pitch: stick.pitch, roll: stick.roll, throttleUp: throttle.up, throttleDown: throttle.down },
    STEP, terrain, wind,
  );
  runner.update(flight, events, STEP, messages);
  if (runner.state.ringIndex > beforeRings) {
    audio.ring();
    const ring = runner.rings[beforeRings];
    if (ring) spawnRingBurst(ring.pos);
  }
  if (events & EVENT_TOUCHDOWN) {
    audio.touchdown();
    spawnDust(flight.pos);
  }
  if (events & EVENT_CRASHED) {
    audio.crash();
    spawnDust(flight.pos);
  }
  if (events & EVENT_FUEL_EMPTY) toast('ENGINE OUT — GLIDE TO A STRIP', '#ff5040');
  if (flight.fuel < 20 && flight.time - alarmAt > 5) {
    alarmAt = flight.time;
    audio.alarm();
  }
  updateParticles(STEP);
  updateMessages(STEP);
  audio.update(flight.throttle, flight.speed, flight.onGround);
  if (runner.state.done) endSortie(true);
  else if (runner.state.failed) endSortie(false);
}

function handleActions() {
  // The menu key is read before takeActions: that call spends the
  // pressed set, so a later read would always come back empty.
  const menu = input.menuKey();
  const { actions, look, wheel } = input.takeActions();
  const click = input.takeClick();
  if (look.dx || look.dy) addLook(camera, look.dx, look.dy);
  if (wheel) {
    flight.throttle = Math.max(0, Math.min(1, flight.throttle - wheel * 0.00045));
  }
  if (actions & ACTION_MUTE) audio.toggleMute();
  if (actions & ACTION_CAMERA) toggleCamera(camera);
  if (actions & ACTION_GEAR) {
    flight.gearDown = !flight.gearDown;
    toast(flight.gearDown ? 'GEAR DOWN' : 'GEAR UP', '#7fd4ff');
  }
  if (actions & ACTION_FLAPS) {
    flight.flapsDown = !flight.flapsDown;
    toast(flight.flapsDown ? 'FLAPS DOWN' : 'FLAPS UP', '#7fd4ff');
  }
  if (screen === 'title') {
    if (menu === 'Digit1') startMission(missionDef('rings'));
    else if (menu === 'Digit2') startMission(missionDef('parcels'));
    else if (menu === 'Digit3') startMission(missionDef('beacon'));
    else if (actions & ACTION_CONFIRM) startMission(missionDef('rings'));
    else if (click) {
      const picked = missionRowAt(click);
      if (picked) startMission(missionDef(picked));
    }
  } else if (screen === 'briefing') {
    if (actions & ACTION_CONFIRM) startFlying();
  } else if (screen === 'play') {
    if (actions & ACTION_PAUSE) {
      screen = 'paused';
      announce('Paused.');
    }
  } else if (screen === 'paused') {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = 'play';
      announce('Flying.');
    }
  } else if (screen === 'crashed' || screen === 'complete') {
    if (actions & ACTION_CONFIRM) startMission(mission);
    else if (actions & ACTION_PAUSE) {
      screen = 'title';
      announce('Merpati Ridge. Pick a sortie.');
    }
  }
}

function drawFrame() {
  const ctx = canvas.getContext('2d');
  const basis = basisFromAttitude(flight.yaw, flight.pitch, flight.roll);
  const cam = updateCamera(camera, flight, 1 / 60);
  world.camPos = cam.position;
  const plane = {
    pos: flight.pos,
    basis,
    throttle: flight.throttle,
    triangles: planeWorldTriangles(flight),
    lights: navLightPositions().map((l) => ({
      world: localToWorld(l.local, basis, flight.pos),
      color: l.color,
    })),
  };
  renderer.drawWorld(cam, world, plane, flight.time);
  const missionView = {
    objectiveLine: runner.objectiveLine(),
    progressLine: runner.progressLine(),
    score: runner.state.score,
    timeText: runner.timeText(),
  };
  if (screen === 'title') {
    drawTitle(ctx, best, MISSIONS);
  } else if (screen === 'briefing') {
    drawBriefing(ctx, { ...mission, briefLines: briefingLines(mission) });
  } else if (screen === 'paused') {
    drawHUD(ctx, flight, missionView, screen, messages, camera.mode);
    drawPaused(ctx);
  } else if (screen === 'crashed') {
    drawHUD(ctx, flight, missionView, screen, messages, camera.mode);
    drawCrashed(ctx, runner.state.failReason || 'The sortie ended.', runner.state.score, best);
  } else if (screen === 'complete') {
    drawHUD(ctx, flight, missionView, screen, messages, camera.mode);
    drawComplete(ctx, mission, runner.breakdown(), best);
  } else {
    drawHUD(ctx, flight, missionView, screen, messages, camera.mode);
  }
}

// Which mission row a title-screen click landed on, if any. The title
// panel spans x 240-1040; its mission lines sit at y 321, 353 and 385,
// one line each for Ring Run, Parcel Run and Beacon Dash.
function missionRowAt(point) {
  if (point.x < 240 || point.x > 1040) return null;
  const rows = [['rings', 321], ['parcels', 353], ['beacon', 385]];
  for (const [id, y] of rows) {
    if (Math.abs(point.y - y) <= 15) return id;
  }
  return null;
}

function briefingLines(def) {
  if (def.id === 'rings') {
    return [
      'Eight rings hang over the bay and the ridges, in order.',
      'Fly through the centre of each one — the next ring glows.',
      'Watch the fuel: full throttle drinks it fast. Land to refuel.',
    ];
  }
  if (def.id === 'parcels') {
    return [
      'Three parcels, three strips: Merpati, Sawah, then Karang.',
      'Land gently — gear down, slow sink, wings level — or the hull pays.',
      'Every landing refuels the tanks. A hard landing costs the hull.',
    ];
  }
  return [
    'The beacon islet waits south-east, past the storm gusts.',
    'The wind will push you sideways — hold your heading and your throttle.',
    'Reach the beacon, then put her down on Karang strip.',
  ];
}

function runShot(name) {
  const scene = stageShot(name, { flight, mission: runner, camera });
  screen = scene.screen;
  // Let the physics settle for half a second so the frame is a real one.
  for (let i = 0; i < 30; i += 1) {
    const wind = runner.currentWind(flight.time, flight.pos.y);
    stepFlight(flight, { pitch: 0, roll: 0, throttleUp: false, throttleDown: false }, STEP, terrain, wind);
  }
  let painted = 0;
  function paint() {
    drawFrame();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'play') {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // The title screen idles: the aeroplane sits on the strip and the
      // camera drifts, so the menu sits over a living island.
      if (screen === 'title') {
        flight.time += STEP;
      }
    }
    drawFrame();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Paused.');
    }
  });
  announce('Merpati Ridge. Pick a sortie.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
