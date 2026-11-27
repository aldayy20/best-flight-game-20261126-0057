// The HUD and the instrument panel: altitude, speed and heading on the
// top bar, a compass tape, fuel and damage gauges, the mission objective,
// and lit round dials at the bottom — an attitude indicator, an altimeter,
// an airspeed dial and a fuel dial — drawn to look flown rather than
// drawn. The title, briefing, pause, crash and complete screens live
// here too, so the renderer never has to know about screens.
import { VIEW } from './config.js';
import { yawToDegrees } from './math3d.js';

function bar(ctx, x, y, w, h, fraction, color, label) {
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.max(0, Math.min(1, fraction))), h - 2);
  // The width is set here, not assumed: the renderer leaves whatever
  // line width its last stroke used, and a thick leftover would halo
  // the whole gauge.
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y + h / 2 + 4);
  }
}

// One lit round dial: warm backlight, tick ring, needle, centre cap.
function dial(ctx, x, y, r, label, value, min, max, unit, accent) {
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r);
  glow.addColorStop(0, 'rgba(255,196,110,0.28)');
  glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10161c';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i <= 10; i += 1) {
    const a = (-225 + i * 27) * Math.PI / 180;
    const inner = i % 5 === 0 ? r * 0.78 : r * 0.86;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = i % 5 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * inner, y + Math.sin(a) * inner);
    ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const na = (-225 + t * 270) * Math.PI / 180;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(na) * r * 0.8, y + Math.sin(na) * r * 0.8);
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#cfe3ee';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.55);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(`${Math.round(value)}${unit}`, x, y - r * 0.42);
}

// The attitude indicator: a ball split into sky and ground, rolled with
// the aeroplane and pitched with the nose, behind a fixed aircraft mark.
function attitude(ctx, x, y, r, pitch, roll) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-roll);
  const pitchPx = pitch * r * 1.4;
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r, -r + pitchPx, r * 2, r);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-r, pitchPx, r * 2, r);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, pitchPx);
  ctx.lineTo(r, pitchPx);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y);
  ctx.lineTo(x - r * 0.15, y);
  ctx.moveTo(x + r * 0.15, y);
  ctx.lineTo(x + r * 0.55, y);
  ctx.moveTo(x, y - 4);
  ctx.lineTo(x, y + 4);
  ctx.stroke();
}

function compassTape(ctx, cx, y, headingDeg) {
  const w = 380;
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(cx - w / 2, y, w, 26);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - w / 2, y, w, 26);
  ctx.clip();
  const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'], [360, 'N']];
  for (const [deg, label] of points) {
    let d = deg - headingDeg;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    const x = cx + d * 2.4;
    if (x < cx - w / 2 - 20 || x > cx + w / 2 + 20) continue;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y + 17);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(cx, y + 26);
  ctx.lineTo(cx - 6, y + 33);
  ctx.lineTo(cx + 6, y + 33);
  ctx.closePath();
  ctx.fill();
}

function bigNumber(ctx, x, y, label, value, unit) {
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(x - 4, y - 22, 150, 40);
  ctx.fillStyle = '#8fb8cc';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 8);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${value}`, x, y + 13);
  ctx.fillStyle = '#8fb8cc';
  ctx.font = '11px sans-serif';
  ctx.fillText(unit, x + 96, y + 13);
}

// The in-flight overlay: top bar, objective, gauges, panel, warnings.
export function drawHUD(ctx, flight, mission, screen, messages, cameraMode) {
  const heading = yawToDegrees(flight.yaw);
  bigNumber(ctx, 16, 46, 'ALTITUDE', Math.max(0, Math.round(flight.pos.y)), 'm');
  bigNumber(ctx, 176, 46, 'AIRSPEED', Math.round(flight.speed * 3.6), 'km/h');
  bigNumber(ctx, 336, 46, 'HEADING', Math.round(heading), '°');
  // The tape sits clear of the heading box on its left and the
  // objective panel on its right: no two translucent panels overlap.
  compassTape(ctx, VIEW.width / 2 + 70, 18, heading);

  // Objective and score, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(VIEW.width - 320, 12, 304, 66);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(mission.objectiveLine, VIEW.width - 28, 32);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`SCORE ${mission.score}   TIME ${mission.timeText}`, VIEW.width - 28, 54);
  ctx.fillStyle = '#8fb8cc';
  ctx.font = '12px sans-serif';
  ctx.fillText(mission.progressLine, VIEW.width - 28, 70);

  // Fuel, damage and throttle bars, right edge.
  const fx = VIEW.width - 210;
  bar(ctx, fx, 92, 180, 14, flight.fuel / 100, flight.fuel < 20 ? '#ff5040' : '#37c978', 'FUEL');
  bar(ctx, fx, 110, 180, 14, 1 - flight.damage / 100, flight.damage > 60 ? '#ff5040' : '#e8b13c', 'HULL');
  bar(ctx, fx, 128, 180, 14, flight.throttle, '#4aa8e0', 'THR');

  // Instrument panel along the bottom.
  const py = VIEW.height - 58;
  attitude(ctx, 92, py, 44, flight.pitch, flight.roll);
  dial(ctx, 208, py, 40, 'ALT', Math.max(0, flight.pos.y), 0, 600, 'm', '#7fd4ff');
  dial(ctx, 312, py, 40, 'SPD', flight.speed * 3.6, 0, 320, '', '#7fd4ff');
  dial(ctx, 416, py, 40, 'FUEL', flight.fuel, 0, 100, '%', flight.fuel < 20 ? '#ff5040' : '#37c978');
  ctx.fillStyle = 'rgba(8,14,20,0.55)';
  ctx.fillRect(480, py - 44, 300, 88);
  ctx.fillStyle = '#8fb8cc';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(cameraMode === 'cockpit' ? 'COCKPIT VIEW  [C] chase' : 'CHASE VIEW  [C] cockpit', 492, py - 26);
  ctx.fillText(`GEAR ${flight.gearDown ? 'DOWN' : 'UP'} [G]    FLAPS ${flight.flapsDown ? 'DOWN' : 'UP'} [X]`, 492, py - 8);
  ctx.fillText('THROTTLE Shift / Ctrl or wheel    P pause    M mute', 492, py + 10);
  ctx.fillText('PITCH W/S or ↑/↓    BANK A/D or ←/→', 492, py + 28);

  // Centre warnings.
  ctx.textAlign = 'center';
  if (flight.stalled && screen === 'play') {
    ctx.fillStyle = '#ff5040';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('STALL — NOSE DOWN, ADD POWER', VIEW.width / 2, 150);
  } else if (flight.fuel < 20 && flight.fuel > 0 && screen === 'play') {
    ctx.fillStyle = '#ffb13c';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('FUEL LOW — FIND A STRIP', VIEW.width / 2, 150);
  }
  // Transient messages under the centre.
  ctx.font = 'bold 16px sans-serif';
  messages.forEach((m, i) => {
    ctx.fillStyle = m.color;
    ctx.globalAlpha = Math.max(0, Math.min(1, m.life));
    ctx.fillText(m.text, VIEW.width / 2, 190 + i * 24);
  });
  ctx.globalAlpha = 1;
}

function panel(ctx, title, lines) {
  ctx.fillStyle = 'rgba(8,16,22,0.82)';
  ctx.fillRect(240, 120, 800, 440);
  ctx.strokeStyle = '#0e7c7b';
  ctx.lineWidth = 3;
  ctx.strokeRect(240, 120, 800, 440);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 640, 175);
  ctx.fillStyle = '#dfe9ee';
  ctx.font = '17px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, 640, 225 + i * 32));
}

export function drawTitle(ctx, best, missions) {
  panel(ctx, 'MERPATI RIDGE', [
    'Island Courier — fly the Merpati-7 around Kepulauan Merpati.',
    '',
    'Pick a sortie:',
    ...missions.map((m) => `  [${m.key}] ${m.name} — ${m.place}: ${m.goal}`),
    '',
    'W/S pitch   A/D bank   Shift/Ctrl throttle   C camera   G gear   X flaps',
    'Mouse drag looks around, wheel is throttle. Land on a strip to refuel.',
    '',
    `BEST SCORE ${best}      Press 1, 2 or 3 — or click a mission — to fly.`,
  ]);
}

export function drawBriefing(ctx, mission) {
  panel(ctx, mission.name.toUpperCase(), [
    `${mission.place} — ${mission.goal}`,
    '',
    ...mission.briefLines,
    '',
    'Press Enter to take off. P pauses, M mutes the engine.',
  ]);
}

export function drawPaused(ctx) {
  panel(ctx, 'PAUSED', ['The aeroplane is holding its breath.', '', 'Press P or Enter to keep flying.']);
}

export function drawCrashed(ctx, reason, score, best) {
  panel(ctx, 'SORTIE OVER', [
    reason,
    '',
    `Score ${score}      Best ${best}`,
    '',
    'Press Enter to fly again, or Esc for the title screen.',
  ]);
}

export function drawComplete(ctx, mission, breakdown, best) {
  panel(ctx, 'SORTIE COMPLETE', [
    `${mission.name} — ${mission.place}`,
    '',
    ...breakdown,
    '',
    `Best ${best}`,
    '',
    'Press Enter to fly again, or Esc for the title screen.',
  ]);
}
