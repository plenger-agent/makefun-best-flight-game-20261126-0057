// gauges.js — one job: the round cockpit instruments for the Kestrel-7.
// Six lit dials sit in a row across the dashboard in cockpit view: altimeter,
// airspeed, attitude, heading, vertical speed and a combined fuel/throttle
// dial. Each one is a real gauge — bezel, tick ring, needle, digital readout —
// driven live from the plane state, so a parked screenshot still reads flown.
import { clamp } from './config.js';

// Sweep used by most dials: needle rests at bottom-left (135 degrees in
// canvas space) and sweeps 270 degrees clockwise to bottom-right.
const SWEEP_START = Math.PI * 0.75;
const SWEEP_SPAN = Math.PI * 1.5;

function sweepAngle(frac) {
  return SWEEP_START + clamp(frac, 0, 1) * SWEEP_SPAN;
}

function polar(cx, cy, r, a) {
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}

// The shared brass-and-glass housing every dial sits in. Returns nothing;
// callers draw their own face inside the inner radius.
function drawBezel(ctx, cx, cy, r) {
  const rim = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.2, cx, cy, r);
  rim.addColorStop(0, '#5b6b7a');
  rim.addColorStop(0.55, '#232d38');
  rim.addColorStop(1, '#0b1017');
  ctx.fillStyle = rim;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(190,225,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
  const face = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.1, cx, cy, r * 0.86);
  face.addColorStop(0, '#1d2f42');
  face.addColorStop(0.8, '#101c2a');
  face.addColorStop(1, '#0a141f');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2); ctx.fill();
}

// Tick ring for a 0..1 dial: minor ticks every step, longer majors, and
// optional text labels placed just inside the majors.
function drawTicks(ctx, cx, cy, r, minorStep, majorEvery, labels) {
  const inner = r * 0.86;
  for (let f = 0; f <= 1.0001; f += minorStep) {
    const a = sweepAngle(f);
    const isMajor = Math.abs(f / minorStep % majorEvery) < 0.001 || f === 0;
    const len = isMajor ? r * 0.16 : r * 0.08;
    const p0 = polar(cx, cy, inner, a);
    const p1 = polar(cx, cy, inner - len, a);
    ctx.strokeStyle = isMajor ? '#dff3ff' : 'rgba(190,220,245,0.6)';
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  if (!labels) return;
  ctx.fillStyle = '#bfe6ff';
  ctx.font = `700 ${Math.round(r * 0.17)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  labels.forEach((text, i) => {
    const f = labels.length === 1 ? 0 : i / (labels.length - 1);
    const p = polar(cx, cy, inner - r * 0.27, sweepAngle(f));
    ctx.fillText(text, p.x, p.y);
  });
}

// One needle with a counterweight tail and a lit hub cap.
function drawNeedle(ctx, cx, cy, r, angle, colour) {
  const tip = polar(cx, cy, r * 0.72, angle);
  const tail = polar(cx, cy, r * 0.22, angle + Math.PI);
  const side = angle + Math.PI / 2;
  const w = r * 0.055;
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(cx + Math.cos(side) * w, cy + Math.sin(side) * w);
  ctx.lineTo(tail.x, tail.y);
  ctx.lineTo(cx - Math.cos(side) * w, cy - Math.sin(side) * w);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8f4ff';
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#31435a'; ctx.lineWidth = 1.4; ctx.stroke();
}

// Digital value above the dial's name, both low on the face where the
// tick labels never reach — the way real dials are read at a glance.
function drawCaptions(ctx, cx, cy, r, label, value, valueColour) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = valueColour || '#ffe9a8';
  ctx.font = `700 ${Math.round(r * 0.23)}px system-ui, sans-serif`;
  ctx.fillText(value, cx, cy + r * 0.36);
  ctx.fillStyle = '#8fc7e8';
  ctx.font = `700 ${Math.round(r * 0.16)}px system-ui, sans-serif`;
  ctx.fillText(label, cx, cy + r * 0.6);
}

function drawSweepGauge(ctx, cx, cy, r, opts) {
  drawBezel(ctx, cx, cy, r);
  drawTicks(ctx, cx, cy, r, opts.minorStep, opts.majorEvery, opts.labels);
  if (opts.redlineFrom !== undefined) {
    ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, sweepAngle(opts.redlineFrom), sweepAngle(1));
    ctx.stroke();
  }
  drawNeedle(ctx, cx, cy, r, sweepAngle(opts.frac), opts.needle || '#ffb340');
  drawCaptions(ctx, cx, cy, r, opts.label, opts.value, opts.valueColour);
}

// Attitude indicator: a ball that rolls and pitches with the plane behind a
// fixed aircraft symbol. The only gauge whose face itself moves.
function drawAttitude(ctx, cx, cy, r, plane) {
  drawBezel(ctx, cx, cy, r);
  const inner = r * 0.86;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, inner, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-(plane.roll || 0) * 0.85);
  const pitchPx = clamp(plane.pitch || 0, -0.5, 0.55) * r * 1.15;
  ctx.fillStyle = '#3d8fd1';
  ctx.fillRect(-inner, -inner + pitchPx, inner * 2, inner * 2);
  ctx.fillStyle = '#8a6134';
  ctx.fillRect(-inner, pitchPx, inner * 2, inner * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-inner, pitchPx - 1.2, inner * 2, 2.4);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
  for (const off of [-0.42, -0.21, 0.21, 0.42]) {
    const w = Math.abs(off) < 0.3 ? r * 0.2 : r * 0.3;
    ctx.beginPath();
    ctx.moveTo(-w, pitchPx + off * r * 1.15);
    ctx.lineTo(w, pitchPx + off * r * 1.15);
    ctx.stroke();
  }
  ctx.restore();
  // Fixed symbol: wings and centre dot the pilot flies to the horizon.
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.52, cy); ctx.lineTo(cx - r * 0.14, cy); ctx.lineTo(cx, cy + r * 0.1);
  ctx.lineTo(cx + r * 0.14, cy); ctx.lineTo(cx + r * 0.52, cy);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
  // Roll pointer at the top of the bezel.
  const rp = polar(cx, cy, r * 0.74, -Math.PI / 2 - (plane.roll || 0) * 0.85);
  ctx.fillStyle = '#ffb340';
  ctx.beginPath();
  ctx.moveTo(rp.x, rp.y - 5); ctx.lineTo(rp.x - 5, rp.y + 4); ctx.lineTo(rp.x + 5, rp.y + 4);
  ctx.closePath(); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8fc7e8';
  ctx.font = `700 ${Math.round(r * 0.19)}px system-ui, sans-serif`;
  ctx.fillText('ATTITUDE', cx, cy + r * 0.62);
}

// Heading compass: the card rotates under a fixed lubber line, so the
// number at the top is the heading the nose is actually pointing at.
function drawCompass(ctx, cx, cy, r, plane) {
  drawBezel(ctx, cx, cy, r);
  const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  const inner = r * 0.86;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, inner, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#dff3ff';
  ctx.font = `700 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const cardinals = [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']];
  for (let deg = 0; deg < 360; deg += 30) {
    let rel = deg - hdg;
    while (rel > 180) rel -= 360;
    while (rel < -180) rel += 360;
    if (Math.abs(rel) > 95) continue;
    const a = -Math.PI / 2 + rel * Math.PI / 180;
    const card = cardinals.find(([d]) => d === deg);
    const p = polar(cx, cy, inner - r * 0.31, a);
    if (card) {
      ctx.fillStyle = deg === 0 ? '#ff8a80' : '#dff3ff';
      ctx.fillText(card[1], p.x, p.y);
    } else {
      const q = polar(cx, cy, inner - r * 0.06, a);
      ctx.strokeStyle = 'rgba(200,230,250,0.8)'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(polar(cx, cy, inner, a).x, polar(cx, cy, inner, a).y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb340';
  ctx.beginPath();
  ctx.moveTo(cx, cy - inner + 2); ctx.lineTo(cx - 6, cy - inner - 7); ctx.lineTo(cx + 6, cy - inner - 7);
  ctx.closePath(); ctx.fill();
  drawCaptions(ctx, cx, cy, r, 'HEADING', `${Math.round(hdg)}°`);
}

// Vertical speed: zero is straight up, climb sweeps right, sink left.
function drawVerticalSpeed(ctx, cx, cy, r, plane) {
  drawBezel(ctx, cx, cy, r);
  const vs = clamp(plane.verticalSpeed || 0, -30, 30);
  ctx.strokeStyle = 'rgba(190,220,245,0.65)'; ctx.lineWidth = 1.4;
  for (let v = -30; v <= 30; v += 10) {
    const a = -Math.PI / 2 + (v / 30) * Math.PI * 0.85;
    const p0 = polar(cx, cy, r * 0.86, a);
    const p1 = polar(cx, cy, r * 0.86 - (v % 20 === 0 ? r * 0.17 : r * 0.1), a);
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  const needleA = -Math.PI / 2 + (vs / 30) * Math.PI * 0.85;
  drawNeedle(ctx, cx, cy, r, needleA, vs < -8 ? '#ff8a80' : '#7CFC98');
  const signed = `${vs > 0 ? '+' : ''}${vs.toFixed(1)}`;
  drawCaptions(ctx, cx, cy, r, 'VERT SPEED', `${signed} m/s`, vs < -8 ? '#ff8a80' : '#ffe9a8');
}

// Fuel and throttle share one dial: the needle reads fuel remaining while
// an orange arc around the rim shows where the throttle lever sits.
function drawFuelThrottle(ctx, cx, cy, r, plane) {
  drawBezel(ctx, cx, cy, r);
  drawTicks(ctx, cx, cy, r, 0.125, 2, ['E', '½', 'F']);
  ctx.strokeStyle = '#ffb340'; ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.93, sweepAngle(0), sweepAngle(plane.throttle || 0));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,93,93,0.9)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, sweepAngle(0), sweepAngle(0.14));
  ctx.stroke();
  drawNeedle(ctx, cx, cy, r, sweepAngle((plane.fuel || 0) / 100), plane.fuel < 25 ? '#ff5d5d' : '#ffe9a8');
  drawCaptions(ctx, cx, cy, r, 'FUEL', `${Math.round(plane.fuel)}%`,
    plane.fuel < 25 ? '#ff8a80' : '#ffe9a8');
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffb340';
  ctx.font = `700 ${Math.round(r * 0.15)}px system-ui, sans-serif`;
  ctx.fillText(`THR ${Math.round((plane.throttle || 0) * 100)}%`, cx, cy - r * 0.44);
}

// The whole cluster: six dials in one row, sized off the smaller of the
// canvas width so the row always fits the dashboard band.
export function drawGaugeCluster(ctx, W, H, plane) {
  const r = Math.min(57, W / 11.4);
  const cy = H - r - 14;
  const xs = [0.085, 0.245, 0.405, 0.565, 0.725, 0.885].map((f) => W * f);
  drawSweepGauge(ctx, xs[0], cy, r, {
    label: 'ALTIMETER', value: `${Math.round(plane.alt)} m`,
    frac: plane.alt / 900, minorStep: 0.05, majorEvery: 2,
    labels: ['0', '300', '600', '900'], needle: '#5dc8ff',
  });
  drawSweepGauge(ctx, xs[1], cy, r, {
    label: 'AIRSPEED', value: `${Math.round(plane.speed * 3.6)} km/h`,
    frac: plane.speed / 148, minorStep: 0.05, majorEvery: 2,
    labels: ['0', '180', '360', '530'], needle: '#7CFC98',
    redlineFrom: 0.86,
  });
  drawAttitude(ctx, xs[2], cy, r, plane);
  drawCompass(ctx, xs[3], cy, r, plane);
  drawVerticalSpeed(ctx, xs[4], cy, r, plane);
  drawFuelThrottle(ctx, xs[5], cy, r, plane);
}
