// The island of Merpati Ridge: a seeded heightfield, three airstrips, three
// villages, palm trees and the beacon islet. heightAt() is the single source
// of truth for ground height — the mesh, the collision and the landing
// checks all read it, so the picture and the physics never disagree.
import { WORLD, STRIPS, PALETTE, BEACON } from './config.js';
import { makeNoise2D } from './random.js';

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// Height of the main island at (x, z): a radial falloff to the shore,
// ridged fractal mountains inside, a flat beach ring at the waterline.
function islandHeight(x, z, noise) {
  const d = Math.hypot(x, z) / WORLD.islandRadius;
  const mask = 1 - smoothstep(0.72, 1.02, d);
  if (mask <= 0) return 0;
  const n = noise.fbm(x * 0.0009 + 7.3, z * 0.0009 + 2.1, 4);
  const ridge = 1 - Math.abs(2 * n - 1);
  let h = 40 + 480 * Math.pow(ridge, 2.2);
  // A broad flat valley in the south-west, where the main runway sits.
  const valley = 1 - smoothstep(300, 900, Math.hypot(x + 350, z - 1150));
  h = h * (1 - valley * 0.92) + 10 * valley;
  // Beaches: pull the low slopes down toward the sand.
  const beach = smoothstep(0.02, 0.22, mask);
  h = h * beach + 3 * (1 - beach);
  return h * mask;
}

// The beacon islet, far to the south-east: a low rock with a tower.
function isletHeight(x, z) {
  const d = Math.hypot(x - BEACON.x, z - BEACON.z) / BEACON.radius;
  const mask = 1 - smoothstep(0.55, 1.0, d);
  if (mask <= 0) return 0;
  return (30 + 100 * mask) * mask;
}

// Flatten the ground across a runway strip so landings are fair.
function flattenForStrips(x, z, h) {
  let out = h;
  for (const strip of STRIPS) {
    const dx = x - strip.x;
    const dz = z - strip.z;
    const along = dx * Math.sin(strip.heading) + dz * Math.cos(strip.heading);
    const across = dx * Math.cos(strip.heading) - dz * Math.sin(strip.heading);
    const w = 1 - smoothstep(strip.width / 2 + 25, strip.width / 2 + 90, Math.abs(across));
    const l = 1 - smoothstep(strip.length / 2 + 25, strip.length / 2 + 90, Math.abs(along));
    const weight = w * l;
    if (weight > 0) out = out * (1 - weight) + WORLD.runwayElevation * weight;
  }
  return out;
}

export function createTerrain(seed) {
  const noise = makeNoise2D(seed);
  const detail = makeNoise2D(seed + 101);

  function heightAt(x, z) {
    const h = Math.max(islandHeight(x, z, noise), isletHeight(x, z));
    return flattenForStrips(x, z, h);
  }

  // Colour of a terrain point: sand at the waterline, grass, jungle,
  // rock on the steep slopes and pale stone on the peaks.
  function groundColor(x, z, h, slope) {
    let base = PALETTE.grass;
    if (h < 3.5) base = PALETTE.sand;
    else if (h < 95) base = slope > 0.55 ? PALETTE.jungle : PALETTE.grass;
    else if (h < 250) base = PALETTE.jungle;
    else if (h < 400) base = slope > 0.4 ? PALETTE.rock : PALETTE.jungle;
    else if (h < 480) base = PALETTE.rock;
    else base = PALETTE.peak;
    const v = 0.9 + 0.2 * detail.noise(x * 0.045, z * 0.045);
    return shadeHex(base, v);
  }

  // Build the heightfield mesh once: triangles with world-space points and
  // a flat colour each. The renderer sorts and shades them per frame.
  function buildMesh() {
    const cells = WORLD.gridCells;
    const half = WORLD.gridHalf;
    const step = (half * 2) / cells;
    const tris = [];
    const heights = new Float32Array((cells + 1) * (cells + 1));
    for (let j = 0; j <= cells; j += 1) {
      for (let i = 0; i <= cells; i += 1) {
        heights[j * (cells + 1) + i] = heightAt(-half + i * step, -half + j * step);
      }
    }
    const at = (i, j) => heights[j * (cells + 1) + i];
    for (let j = 0; j < cells; j += 1) {
      for (let i = 0; i < cells; i += 1) {
        const x0 = -half + i * step;
        const z0 = -half + j * step;
        const h00 = at(i, j);
        const h10 = at(i + 1, j);
        const h01 = at(i, j + 1);
        const h11 = at(i + 1, j + 1);
        if (h00 <= 0 && h10 <= 0 && h01 <= 0 && h11 <= 0) continue; // open sea: the sea quads cover it
        const mid = (h00 + h10 + h01 + h11) / 4;
        const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00)) / step;
        const color = groundColor(x0 + step / 2, z0 + step / 2, mid, slope);
        const p00 = { x: x0, y: h00, z: z0 };
        const p10 = { x: x0 + step, y: h10, z: z0 };
        const p01 = { x: x0, y: h01, z: z0 + step };
        const p11 = { x: x0 + step, y: h11, z: z0 + step };
        tris.push({ a: p00, b: p10, c: p11, color });
        tris.push({ a: p00, b: p11, c: p01, color });
      }
    }
    return tris;
  }

  // Runway strips as flat quads just above the ground, with centre dashes.
  function buildStrips() {
    const quads = [];
    for (const strip of STRIPS) {
      const s = Math.sin(strip.heading);
      const c = Math.cos(strip.heading);
      const halfL = strip.length / 2;
      const halfW = strip.width / 2;
      const y = WORLD.runwayElevation + 0.4;
      const corner = (al, ac) => ({
        x: strip.x + s * al + c * ac,
        y,
        z: strip.z + c * al - s * ac,
      });
      quads.push({
        a: corner(-halfL, -halfW), b: corner(halfL, -halfW),
        c: corner(halfL, halfW), d: corner(-halfL, halfW),
        color: strip.paved ? PALETTE.runway : '#a08b5a',
      });
      // Centreline dashes.
      for (let al = -halfL + 40; al < halfL - 20; al += 60) {
        quads.push({
          a: corner(al, -2), b: corner(al + 28, -2),
          c: corner(al + 28, 2), d: corner(al, 2),
          color: PALETTE.runwayMark,
        });
      }
    }
    return quads;
  }

  // Villages of small houses near each strip, and palm trees scattered
  // over the low ground. Positions are seeded, so they never move.
  function buildSettlements(random) {
    const houses = [];
    const spots = [
      { x: -250, z: 1350 }, { x: 1150, z: -450 }, { x: 2200, z: 1900 },
    ];
    const roofs = ['#b8543e', '#c98a2e', '#4a7a9e', '#7a4a6e'];
    for (const spot of spots) {
      for (let i = 0; i < 14; i += 1) {
        const x = spot.x + random.range(-160, 160);
        const z = spot.z + random.range(-140, 140);
        const h = heightAt(x, z);
        if (h < 4 || h > 120) continue;
        houses.push({
          x, z, y: h, w: random.range(7, 12), d: random.range(6, 10),
          hgt: random.range(4, 7), roof: random.pick(roofs),
          heading: random.range(0, Math.PI),
        });
      }
    }
    const trees = [];
    for (let i = 0; i < 320; i += 1) {
      const x = random.range(-2400, 2400);
      const z = random.range(-2400, 2400);
      const h = heightAt(x, z);
      if (h < 5 || h > 210) continue;
      let nearStrip = false;
      for (const strip of STRIPS) {
        if (Math.hypot(x - strip.x, z - strip.z) < strip.length * 0.7) nearStrip = true;
      }
      if (nearStrip) continue;
      trees.push({ x, z, y: h, height: random.range(6, 11), lean: random.range(-0.08, 0.08) });
    }
    return { houses, trees };
  }

  // Slow-drifting clouds high above the island.
  function buildClouds(random) {
    const clouds = [];
    for (let i = 0; i < 16; i += 1) {
      clouds.push({
        x: random.range(-2600, 2600),
        z: random.range(-2600, 2600),
        y: random.range(380, 560),
        rx: random.range(90, 220),
        rz: random.range(50, 110),
        drift: random.range(1.5, 4),
      });
    }
    return clouds;
  }

  return { heightAt, buildMesh, buildStrips, buildSettlements, buildClouds, noise };
}

// Multiply a colour by a brightness factor. The input may be a hex
// string (#rrggbb, as the palette stores it) or an rgb() string (as
// ground colours come back from an earlier shading pass) — either way
// the result is a plain rgb() string the renderer can fog.
export function shadeHex(colour, factor) {
  let r;
  let g;
  let b;
  if (colour.startsWith('#')) {
    r = Number.parseInt(colour.slice(1, 3), 16);
    g = Number.parseInt(colour.slice(3, 5), 16);
    b = Number.parseInt(colour.slice(5, 7), 16);
  } else {
    const parts = colour.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
    if (!parts) return 'rgb(128,128,128)';
    r = Number(parts[1]);
    g = Number(parts[2]);
    b = Number(parts[3]);
  }
  r = Math.min(255, Math.round(r * factor));
  g = Math.min(255, Math.round(g * factor));
  b = Math.min(255, Math.round(b * factor));
  return `rgb(${r},${g},${b})`;
}
