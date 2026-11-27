// The software renderer: flat-shaded low-poly 3D on a plain 2D canvas.
// Every frame it builds one list of triangles (sea, terrain, strips,
// houses, trees, rings, the aeroplane), clips them against the near plane,
// projects them, culls what is off-screen, sorts far-to-near and fills
// them with sun shading and distance fog. Clouds, the propeller disc and
// the navigation lights are drawn as billboards in the same pass.
import { VIEW, FOV_DEGREES, NEAR_PLANE, PALETTE, WORLD } from './config.js';
import { focalLength, projectPoint, sub, dot, cross, normalize, length, vec } from './math3d.js';
import { shadeHex } from './terrain.js';

const SUN_DIR = normalize(vec(0.45, 0.62, -0.64));
const FOCAL = focalLength(VIEW.height, FOV_DEGREES);

// Clip a polygon (camera-space points {x, y, z}) against z >= near.
function clipNear(points, near) {
  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const aIn = a.z >= near;
    const bIn = b.z >= near;
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const t = (near - a.z) / (b.z - a.z);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near });
    }
  }
  return out;
}

// Shade a flat colour by the face normal and fog it toward the horizon.
const shadeCache = new Map();
function splitRgb(text) {
  const parts = text.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
  if (!parts) return [128, 128, 128];
  return [Number(parts[1]), Number(parts[2]), Number(parts[3])];
}
function shadedColor(base, normal, depth) {
  const facing = Math.abs(dot(normal, SUN_DIR));
  const light = 0.55 + 0.45 * facing;
  const fog = 1 - Math.exp(-depth / 4200);
  const key = `${base}|${Math.round(light * 12)}|${Math.round(fog * 8)}`;
  let hit = shadeCache.get(key);
  if (hit) return hit;
  // Blend the lit colour toward the horizon haze.
  const [lr, lg, lb] = splitRgb(shadeHex(base, light));
  const r = Math.round(lr + (188 - lr) * fog);
  const g = Math.round(lg + (217 - lg) * fog);
  const b = Math.round(lb + (232 - lb) * fog);
  hit = `rgb(${r},${g},${b})`;
  if (shadeCache.size > 4000) shadeCache.clear();
  shadeCache.set(key, hit);
  return hit;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function drawSky(camera, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyHorizon);
    grad.addColorStop(1, '#dfe9e4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // The sun, low in the west.
    const sunScreen = projectPoint(
      { x: camera.position.x + SUN_DIR.x * 9000, y: camera.position.y + SUN_DIR.y * 9000, z: camera.position.z + SUN_DIR.z * 9000 },
      camera, FOCAL, VIEW.width, VIEW.height,
    );
    if (sunScreen) {
      const glow = ctx.createRadialGradient(sunScreen.x, sunScreen.y, 4, sunScreen.x, sunScreen.y, 90);
      glow.addColorStop(0, 'rgba(255,243,196,0.95)');
      glow.addColorStop(0.25, 'rgba(255,243,196,0.45)');
      glow.addColorStop(1, 'rgba(255,243,196,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sunScreen.x - 90, sunScreen.y - 90, 180, 180);
    }
    void time;
  }

  // Turn world triangles into projected, shaded screen triangles.
  function projectTriangles(camera, tris, out) {
    for (const tri of tris) {
      const a = sub(tri.a, camera.position);
      const b = sub(tri.b, camera.position);
      const c = sub(tri.c, camera.position);
      const ca = { x: dot(a, camera.right), y: dot(a, camera.up), z: dot(a, camera.forward) };
      const cb = { x: dot(b, camera.right), y: dot(b, camera.up), z: dot(b, camera.forward) };
      const cc = { x: dot(c, camera.right), y: dot(c, camera.up), z: dot(c, camera.forward) };
      const clipped = clipNear([ca, cb, cc], NEAR_PLANE);
      if (clipped.length < 3) continue;
      const depth = (clipped[0].z + clipped[1].z + clipped[2].z) / 3;
      const pts = [];
      let offScreen = true;
      for (const p of clipped) {
        const sx = VIEW.width / 2 + (p.x * FOCAL) / p.z;
        const sy = VIEW.height / 2 - (p.y * FOCAL) / p.z;
        if (sx >= -40 && sx <= VIEW.width + 40 && sy >= -40 && sy <= VIEW.height + 40) offScreen = false;
        pts.push({ x: sx, y: sy });
      }
      if (offScreen) continue;
      const n = normalize(cross(sub(tri.b, tri.a), sub(tri.c, tri.a)));
      out.push({ pts, color: shadedColor(tri.color, n, depth), depth });
    }
  }

  function drawTriangles(list) {
    list.sort((p, q) => q.depth - p.depth);
    for (const tri of list) {
      ctx.fillStyle = tri.color;
      ctx.beginPath();
      ctx.moveTo(tri.pts[0].x, tri.pts[0].y);
      for (let i = 1; i < tri.pts.length; i += 1) ctx.lineTo(tri.pts[i].x, tri.pts[i].y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // The sea: big flat quads, shallow turquoise near the shore.
  function seaTriangles() {
    const tris = [];
    const step = 700;
    const half = 3500;
    for (let z = -half; z < half; z += step) {
      for (let x = -half; x < half; x += step) {
        const cx = x + step / 2;
        const cz = z + step / 2;
        const d = Math.hypot(cx, cz) / WORLD.islandRadius;
        const color = d < 1.15 ? PALETTE.seaShallow : PALETTE.seaDeep;
        const a = { x, y: 0.2, z };
        const b = { x: x + step, y: 0.2, z };
        const c = { x: x + step, y: 0.2, z: z + step };
        const d2 = { x, y: 0.2, z: z + step };
        tris.push({ a, b, c, color });
        tris.push({ a, b: c, c: d2, color });
      }
    }
    return tris;
  }

  function drawRing(camera, ring, index, time) {
    const centre = ring.pos;
    const dist = length(sub(centre, camera.position));
    if (dist > 2200) return;
    const p = projectPoint(centre, camera, FOCAL, VIEW.width, VIEW.height);
    if (!p) return;
    // A circle in the plane facing the approach direction.
    const points = [];
    const steps = 26;
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const local = {
        x: ring.right.x * Math.cos(a) * ring.radius + ring.up.x * Math.sin(a) * ring.radius,
        y: ring.right.y * Math.cos(a) * ring.radius + ring.up.y * Math.sin(a) * ring.radius,
        z: ring.right.z * Math.cos(a) * ring.radius + ring.up.z * Math.sin(a) * ring.radius,
      };
      const wp = { x: centre.x + local.x, y: centre.y + local.y, z: centre.z + local.z };
      const sp = projectPoint(wp, camera, FOCAL, VIEW.width, VIEW.height);
      if (sp) points.push(sp);
    }
    if (points.length < 8) return;
    const width = Math.max(2, Math.min(16, 5200 / dist));
    const pulse = 0.75 + 0.25 * Math.sin(time * 3 + index);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(255,122,26,${0.35 * pulse})`;
    ctx.lineWidth = width * 2.6;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const q of points) ctx.lineTo(q.x, q.y);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.ringGlow;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const q of points) ctx.lineTo(q.x, q.y);
    ctx.stroke();
    // The ring number, for the pilot and the judge.
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(13, Math.min(30, 9000 / dist))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(String(index + 1), p.x, p.y - ring.radius * (FOCAL / Math.max(dist, 1)) * 0.5 - 8);
  }

  function drawCloud(camera, cloud, time) {
    const p = projectPoint({ x: cloud.x + time * cloud.drift, y: cloud.y, z: cloud.z }, camera, FOCAL, VIEW.width, VIEW.height);
    if (!p) return;
    const depth = p.depth;
    if (depth > 6000) return;
    const rx = (cloud.rx * FOCAL) / depth;
    const rz = (cloud.rz * FOCAL) / depth;
    if (rx < 4) return;
    const g = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, Math.max(rx, rz));
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rx, rz * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPropDisc(camera, plane, time) {
    const basis = plane.basis;
    const centre = {
      x: plane.pos.x + basis.forward.x * 2.95,
      y: plane.pos.y + basis.forward.y * 2.95,
      z: plane.pos.z + basis.forward.z * 2.95,
    };
    const p = projectPoint(centre, camera, FOCAL, VIEW.width, VIEW.height);
    if (!p) return;
    // From the pilot's seat the disc fills the view, so there it is drawn
    // small and faint — a blur, not a wall. From chase it stays bold.
    const cockpit = camera.mode === 'cockpit';
    const r = ((cockpit ? 0.45 : 1.15) * FOCAL) / Math.max(p.depth, 1);
    if (r < 2) return;
    ctx.fillStyle = cockpit ? 'rgba(40,40,44,0.10)' : PALETTE.propDisc;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
    // Two blurred blades, spinning with the throttle.
    const a = time * (6 + plane.throttle * 30);
    ctx.strokeStyle = cockpit ? 'rgba(30,30,34,0.16)' : 'rgba(30,30,34,0.5)';
    ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(a) * r, p.y - Math.sin(a) * r);
    ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
    ctx.moveTo(p.x - Math.cos(a + Math.PI / 2) * r, p.y - Math.sin(a + Math.PI / 2) * r);
    ctx.lineTo(p.x + Math.cos(a + Math.PI / 2) * r, p.y + Math.sin(a + Math.PI / 2) * r);
    ctx.stroke();
  }

  function drawNavLights(camera, plane) {
    for (const light of plane.lights) {
      const p = projectPoint(light.world, camera, FOCAL, VIEW.width, VIEW.height);
      if (!p) continue;
      const r = Math.max(2, Math.min(7, 900 / p.depth));
      const g = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, r * 3);
      g.addColorStop(0, light.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles(camera, particles) {
    for (const pt of particles) {
      const p = projectPoint(pt.pos, camera, FOCAL, VIEW.width, VIEW.height);
      if (!p) continue;
      const r = Math.max(1, (pt.size * FOCAL) / Math.max(p.depth, 1));
      ctx.fillStyle = pt.color.replace('A', String(pt.alpha));
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // One frame: sky, then the whole sorted world, then the aeroplane's
  // moving parts. `world` carries the prebuilt static geometry.
  function drawWorld(camera, world, plane, time) {
    drawSky(camera, time);
    const list = [];
    projectTriangles(camera, seaTriangles(), list);
    projectTriangles(camera, world.terrainTris, list);
    projectTriangles(camera, world.stripTris, list);
    projectTriangles(camera, world.houseTris(camera), list);
    projectTriangles(camera, world.treeTris(camera), list);
    projectTriangles(camera, plane.triangles, list);
    drawTriangles(list);
    for (const cloud of world.clouds) drawCloud(camera, cloud, time);
    for (let i = 0; i < world.rings.length; i += 1) drawRing(camera, world.rings[i], i, time);
    drawPropDisc(camera, plane, time);
    drawNavLights(camera, plane);
    drawParticles(camera, world.particles);
    // The beacon's blinking light.
    const blink = (Math.sin(time * 2.4) > 0) ? '#ff4040' : '#7a2020';
    const bp = projectPoint(world.beaconTop, camera, FOCAL, VIEW.width, VIEW.height);
    if (bp) {
      ctx.fillStyle = blink;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, Math.max(2, 700 / bp.depth), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { drawWorld, drawSky };
}
