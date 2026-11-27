// The three sorties: what counts as progress, what counts as done, and
// what it pays. Rings are a course around the island; the parcel run is
// three landings in order; the beacon dash is a long reach through storm
// gusts to the far islet. The runner also owns the wind, so the physics
// and the missions always agree about the weather.
import { MISSIONS, STRIPS, BEACON } from './config.js';
import { createRandom } from './random.js';
import { vec, normalize } from './math3d.js';
import { EVENT_LANDED, EVENT_CRASHED } from './plane.js';

export function missionDef(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

// A ring faces the way the pilot arrives: its plane is perpendicular to
// the leg from the previous ring, so it reads as a gate to fly through.
// A ring must also hang in open air: any ring the mountain would swallow
// is raised until it clears the ground by sixty metres.
function makeRingCourse(random, count, terrain) {
  const points = [];
  const used = new Set();
  for (let i = 0; i < count; i += 1) {
    let x; let z; let key;
    do {
      const angle = (i / count) * Math.PI * 2 + random.range(-0.35, 0.35);
      const radius = random.range(1200, 2100);
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      key = `${Math.round(x / 400)}:${Math.round(z / 400)}`;
    } while (used.has(key));
    used.add(key);
    points.push({ x, z, y: random.range(150, 330) });
  }
  for (const p of points) {
    const ground = terrain.heightAt(p.x, p.z);
    if (p.y < ground + 60) p.y = ground + 60;
  }
  const rings = [];
  for (let i = 0; i < points.length; i += 1) {
    const prev = i === 0 ? { x: -350, z: 1150, y: 60 } : points[i - 1];
    const cur = points[i];
    const dir = normalize(vec(cur.x - prev.x, 0, cur.z - prev.z));
    const right = normalize(vec(-dir.z, 0, dir.x));
    const up = vec(0, 1, 0);
    rings.push({
      pos: vec(cur.x, cur.y, cur.z),
      radius: 16,
      right,
      up,
      dir,
      passed: false,
    });
  }
  return rings;
}

export function createMissionRunner(def, terrain, seed) {
  const random = createRandom(seed + 77);
  const rings = def.id === 'rings' ? makeRingCourse(random, def.ringCount, terrain) : [];
  const state = {
    def,
    rings,
    ringIndex: 0,
    stripsDone: [],
    nextStrip: 0,
    score: 0,
    time: 0,
    done: false,
    failed: false,
    failReason: '',
    beaconReached: false,
    startTime: 0,
  };

  function objectiveLine() {
    if (def.id === 'rings') return `RINGS ${state.ringIndex}/${rings.length}`;
    if (def.id === 'parcels') return `PARCELS ${state.stripsDone.length}/3`;
    return state.beaconReached ? 'BEACON REACHED — LAND!' : 'REACH THE BEACON';
  }
  function progressLine() {
    if (def.id === 'rings') return `Next ring ${state.ringIndex + 1} of ${rings.length}`;
    if (def.id === 'parcels') {
      const next = STRIPS[state.nextStrip];
      return next ? `Next: ${next.name}` : 'All parcels delivered';
    }
    return state.beaconReached ? 'Land on Karang strip' : 'Beacon islet, south-east';
  }

  // Wind: a steady sea breeze plus gusts that grow with altitude and,
  // on the beacon sortie, with the storm.
  function currentWind(time, altitude) {
    const storm = def.id === 'beacon' ? 1 : 0.35;
    const gust = Math.sin(time * 0.21) * 2.2 + Math.sin(time * 0.53 + 1.7) * 1.4;
    const strength = (1.5 + gust * storm) * (0.5 + altitude / 500);
    return { x: strength * 0.8, z: strength * 0.6 };
  }

  function onRingPassed(index) {
    state.ringIndex = index + 1;
    state.score += 100;
    if (state.ringIndex >= rings.length) {
      state.done = true;
      const bonus = Math.max(0, Math.round((def.parSeconds - state.time) * 5));
      state.score += bonus;
      state.timeBonus = bonus;
    }
  }

  function onStripLanded(stripId) {
    const strip = STRIPS[state.nextStrip];
    if (!strip || strip.id !== stripId) return false;
    state.stripsDone.push(stripId);
    state.score += 500;
    state.nextStrip += 1;
    if (state.stripsDone.length >= 3) {
      state.done = true;
      const bonus = Math.max(0, Math.round((def.parSeconds - state.time) * 3));
      state.score += bonus;
      state.timeBonus = bonus;
    }
    return true;
  }

  // Called every step with the flight state and the step's events.
  function update(flight, events, dt, messages) {
    state.time += dt;
    if (state.done || state.failed) return;
    // Rings: passed when the aeroplane crosses the ring's plane inside it.
    if (def.id === 'rings' && state.ringIndex < rings.length) {
      const ring = rings[state.ringIndex];
      const rel = { x: flight.pos.x - ring.pos.x, y: flight.pos.y - ring.pos.y, z: flight.pos.z - ring.pos.z };
      const along = rel.x * ring.dir.x + rel.y * ring.dir.y + rel.z * ring.dir.z;
      const across = Math.hypot(
        rel.x * ring.right.x + rel.y * ring.right.y + rel.z * ring.right.z,
        rel.x * ring.up.x + rel.y * ring.up.y + rel.z * ring.up.z,
      );
      if (Math.abs(along) < 9 && across < ring.radius * 0.85) {
        ring.passed = true;
        onRingPassed(state.ringIndex);
        messages.push({ text: `RING ${state.ringIndex}/${rings.length}  +100`, color: '#ffd23e', life: 1 });
      }
    }
    // Beacon: reached when close to the islet tower.
    if (def.id === 'beacon' && !state.beaconReached) {
      const d = Math.hypot(flight.pos.x - BEACON.x, flight.pos.z - BEACON.z);
      if (d < 220 && flight.pos.y < 320) {
        state.beaconReached = true;
        state.score += 300;
        messages.push({ text: 'BEACON REACHED  +300 — LAND ON KARANG', color: '#ffd23e', life: 1 });
      }
    }
    // Landings: only count on the strip the mission wants next.
    if (events & EVENT_LANDED) {
      const strip = stripAt(flight.pos.x, flight.pos.z);
      if (strip) {
        if (def.id === 'parcels') {
          if (onStripLanded(strip.id)) {
            messages.push({ text: `PARCEL DELIVERED AT ${strip.name.toUpperCase()}  +500`, color: '#37c978', life: 1 });
          }
        } else if (def.id === 'beacon' && state.beaconReached && strip.id === 'karang') {
          state.done = true;
          const bonus = Math.max(0, Math.round((def.parSeconds - state.time) * 4));
          state.score += bonus;
          state.timeBonus = bonus;
        } else {
          // Any safe landing refuels the aeroplane.
          flight.fuel = 100;
          messages.push({ text: `REFUELLED AT ${strip.name.toUpperCase()}`, color: '#7fd4ff', life: 1 });
        }
      }
    }
    if (events & EVENT_CRASHED) {
      if (flight.damage >= 100) {
        state.failed = true;
        state.failReason = 'The Merpati-7 is a wreck. The sortie ends here.';
      }
    }
    if (flight.fuel <= 0 && !flight.onGround) {
      // Gliding on empty tanks: the sortie fails only when it hits the ground.
      if (flight.damage >= 100) {
        state.failed = true;
        state.failReason = 'Out of fuel, and the glide ran out of sky.';
      }
    }
  }

  function stripAt(x, z) {
    for (const strip of STRIPS) {
      const dx = x - strip.x;
      const dz = z - strip.z;
      const along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
      const across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
      if (Math.abs(along) < strip.length / 2 && Math.abs(across) < strip.width / 2) return strip;
    }
    return null;
  }

  function timeText() {
    const t = Math.floor(state.time);
    return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  function breakdown() {
    const lines = [`Score ${state.score}`];
    if (state.timeBonus) lines.push(`Time bonus +${state.timeBonus} (par ${def.parSeconds}s)`);
    lines.push(`Flight time ${timeText()}`);
    return lines;
  }

  return {
    state, rings, objectiveLine, progressLine, currentWind,
    update, stripAt, timeText, breakdown,
  };
}
