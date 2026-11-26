// render.js — one job: paint the whole 3D scene (sky, sea, terrain, runway, rings, plane).
import { groundHeight, terrainColour, makeCamera, project, runwayCorners, ISLANDS } from './terrain.js';
import { RUNWAY, clamp } from './config.js';

const FOCAL = 620;
// Pre-computed cloud puffs, deterministic.
const CLOUDS = [];
for (let i = 0; i < 26; i++) {
  const a = (i / 26) * Math.PI * 2;
  CLOUDS.push({ x: Math.cos(a) * (900 + (i * 137) % 1400), z: Math.sin(a) * (900 + (i * 211) % 1400), y: 520 + (i * 53) % 180, r: 90 + (i * 37) % 120 });
}
export function drawSky(ctx, W, H, plane) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const t = clamp(1 - plane.alt / 900, 0.25, 1);
  g.addColorStop(0, '#2f7fd0'); g.addColorStop(0.46, '#8ec8ee'); g.addColorStop(0.55, '#cfe9f7'); g.addColorStop(1, '#0b3d66');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun + glow.
  const sx = W * 0.78, sy = H * 0.16;
  const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
  sg.addColorStop(0, 'rgba(255,244,200,0.95)'); sg.addColorStop(0.25, 'rgba(255,220,120,0.55)'); sg.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, 130, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(sx, sy, 26, 0, Math.PI * 2); ctx.fill();
  // Distant mountain silhouettes on the horizon for depth.
  ctx.fillStyle = 'rgba(46,90,130,0.55)';
  ctx.beginPath(); ctx.moveTo(0, H * 0.46);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, H * 0.46 - 26 - 34 * Math.abs(Math.sin(x * 0.011 + 2)));
  ctx.lineTo(W, H * 0.46); ctx.closePath(); ctx.fill();
}
export function drawTerrain(ctx, W, H, cam) {
  // Sea first (below horizon), then a projected height grid ahead of the camera.
  const horizon = H * 0.46 - cam.pitch * 260;
  const sea = ctx.createLinearGradient(0, horizon, 0, H);
  sea.addColorStop(0, '#2e86c1'); sea.addColorStop(1, '#0a4a72');
  ctx.fillStyle = sea; ctx.fillRect(0, horizon, W, H - horizon);
  // Sun glitter on the sea.
  ctx.fillStyle = 'rgba(255,240,180,0.20)';
  for (let i = 0; i < 24; i++) {
    const x = W * 0.62 + Math.sin(i * 2.7) * 190, y = horizon + 30 + i * 9;
    ctx.fillRect(x, y, 26 - i * 0.6, 2);
  }
  const step = 150, rows = 14, cols = 16;
  const ahead = 2600;
  for (let r = rows - 1; r >= 0; r--) {
    const d0 = 120 + r * (ahead / rows), d1 = 120 + (r + 1) * (ahead / rows);
    for (let c = -cols / 2; c < cols / 2; c++) {
      const lat0 = c * step, lat1 = (c + 1) * step;
      const pts = [
        worldPoint(cam, lat0, d0), worldPoint(cam, lat1, d0),
        worldPoint(cam, lat1, d1), worldPoint(cam, lat0, d1),
      ];
      if (pts.some((p) => p === null)) continue;
      const mid = worldPoint(cam, (lat0 + lat1) / 2, (d0 + d1) / 2);
      const h = groundHeight(mid.x, mid.z);
      if (h < 6) continue; // sea and beach are painted already; only solid land gets a cell
      const scr = pts.map((p) => project(cam, p.x, p.y, p.z, W, H, FOCAL));
      if (scr.some((p) => p === null)) continue;
      ctx.fillStyle = terrainColour(mid.x, mid.z, h);
      ctx.globalAlpha = 0.96;
      ctx.beginPath(); ctx.moveTo(scr[0].x, scr[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(scr[i].x, scr[i].y);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Island name labels for the big islands in view.
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const isle of ISLANDS) {
    const p = project(cam, isle.x, isle.peak + 46, isle.z, W, H, FOCAL);
    if (!p || p.x < 0 || p.x > W || p.y < 0 || p.y > H) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(isle.name.toUpperCase(), p.x, p.y);
  }
}
function worldPoint(cam, lateral, forward) {
  const s = Math.sin(cam.heading), c = Math.cos(cam.heading);
  const x = cam.x + s * forward + c * lateral;
  const z = cam.z + c * forward - s * lateral;
  return { x, y: groundHeight(x, z), z };
}
export function drawRunway(ctx, W, H, cam) {
  const corners = runwayCorners().map((p) => project(cam, p.x, groundHeight(p.x, p.z) + 2, p.z, W, H, FOCAL));
  if (corners.some((p) => p === null)) return;
  ctx.fillStyle = '#3a3f45';
  ctx.beginPath(); ctx.moveTo(corners[0].x, corners[0].y);
  corners.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f5d76e'; ctx.lineWidth = 2; ctx.stroke();
  // Centre dashes: interpolate across the runway width between its two long edges.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 0.45) / 6;
    const a = lerpPoint(corners[0], corners[1], t0), b = lerpPoint(corners[0], corners[1], t1);
    const c = lerpPoint(corners[3], corners[2], t0), d = lerpPoint(corners[3], corners[2], t1);
    ctx.moveTo((a.x + c.x) / 2, (a.y + c.y) / 2); ctx.lineTo((b.x + d.x) / 2, (b.y + d.y) / 2);
  }
  ctx.stroke();
  // Runway threshold + windsock mast at the near end.
  const th = project(cam, RUNWAY.x, groundHeight(RUNWAY.x, RUNWAY.z) + 26, RUNWAY.z, W, H, FOCAL);
  if (th) { ctx.fillStyle = '#ff5d5d'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('KESTREL FIELD • RWY 07', th.x, th.y - 14); }
}
function lerpPoint(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
export function drawRings(ctx, W, H, cam, rings, time) {
  for (const ring of rings) {
    if (ring.passed) continue;
    const centre = project(cam, ring.x, ring.alt, ring.z, W, H, FOCAL);
    if (!centre) continue;
    const scale = FOCAL / Math.max(60, centre.depth);
    const rx = ring.radius * scale, ry = ring.radius * scale * 0.92;
    if (rx < 4) continue;
    ctx.save();
    ctx.translate(centre.x, centre.y);
    ctx.strokeStyle = ring.hue; ctx.lineWidth = Math.max(3, rx * 0.12);
    ctx.shadowColor = ring.hue; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.max(13, rx * 0.32)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText(`RING ${ring.id + 1}`, 0, -ry - 10);
    ctx.restore();
  }
}
export function drawClouds(ctx, W, H, cam) {
  for (const cl of CLOUDS) {
    const p = project(cam, cl.x, cl.y, cl.z, W, H, FOCAL);
    if (!p) continue;
    const s = FOCAL / Math.max(80, p.depth);
    const r = cl.r * s;
    if (r < 3 || r > 400) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(p.x - r * 0.5, p.y + 6, r * 0.6, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  }
}
// The Kestrel-7: a built-looking twin-prop seaplane drawn in vector, banking with the turn.
// cyOverride drops the plane lower on title / end screens so panels never hide it.
export function drawPlane(ctx, W, H, plane, view, cyOverride) {
  if (view === 'cockpit') { drawCockpitFrame(ctx, W, H, plane); return; }
  const cx = W / 2, cy = cyOverride ?? H * 0.66, s = 1.15;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(plane.roll * 0.45); ctx.scale(s, s);
  // Shadow on the sea below.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 96, 92, 12, 0, 0, Math.PI * 2); ctx.fill();
  // Wings.
  ctx.fillStyle = '#e8542f';
  ctx.beginPath(); ctx.moveTo(-150, 6); ctx.lineTo(150, 6); ctx.lineTo(132, 26); ctx.lineTo(-132, 26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c23d1d';
  ctx.beginPath(); ctx.moveTo(-150, 6); ctx.lineTo(-132, 26); ctx.lineTo(-118, 22); ctx.lineTo(-132, 4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(150, 6); ctx.lineTo(132, 26); ctx.lineTo(118, 22); ctx.lineTo(132, 4); ctx.closePath(); ctx.fill();
  // Tail.
  ctx.fillStyle = '#e8542f';
  ctx.beginPath(); ctx.moveTo(-14, 52); ctx.lineTo(14, 52); ctx.lineTo(30, 78); ctx.lineTo(-30, 78); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb340'; ctx.fillRect(-34, 66, 68, 6);
  // Fuselage.
  const body = ctx.createLinearGradient(0, -70, 0, 60);
  body.addColorStop(0, '#fdfdfd'); body.addColorStop(0.55, '#dfeef7'); body.addColorStop(1, '#9fb8c8');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(0, -78); ctx.quadraticCurveTo(20, -40, 17, 10); ctx.quadraticCurveTo(15, 52, 0, 62); ctx.quadraticCurveTo(-15, 52, -17, 10); ctx.quadraticCurveTo(-20, -40, 0, -78); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2b6cb0'; ctx.lineWidth = 2; ctx.stroke();
  // Canopy + windows, lit.
  ctx.fillStyle = '#7fd4ff'; ctx.beginPath(); ctx.ellipse(0, -38, 11, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-4, -44, 4, 9, -0.3, 0, Math.PI * 2); ctx.fill();
  // Propeller blur discs + spinners.
  ctx.fillStyle = 'rgba(200,220,235,0.55)';
  ctx.beginPath(); ctx.ellipse(-58, 2, 26, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(58, 2, 26, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.arc(-58, 2, 5, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(58, 2, 5, 0, Math.PI * 2); ctx.fill();
  // Registration + nose art.
  ctx.fillStyle = '#1d3557'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('KESTREL-7', 0, 34);
  ctx.fillStyle = '#ffb340'; ctx.beginPath(); ctx.arc(0, -62, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawCockpitFrame(ctx, W, H, plane) {
  // Cockpit view: dashboard across the bottom, canopy struts, nose ahead.
  ctx.fillStyle = '#141c26';
  ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, H * 0.82); ctx.quadraticCurveTo(W * 0.5, H * 0.74, W, H * 0.82); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3d5a73'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#0a0f16'; ctx.fillRect(W * 0.06, H * 0.86, W * 0.88, H * 0.1);
  ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.moveTo(W * 0.5 - 42, H * 0.82); ctx.lineTo(W * 0.5 + 42, H * 0.82); ctx.lineTo(W * 0.5 + 18, H * 0.74); ctx.lineTo(W * 0.5 - 18, H * 0.74); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fd4ff'; ctx.beginPath(); ctx.ellipse(W * 0.5, H * 0.77, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Canopy struts.
  ctx.strokeStyle = '#141c26'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(W * 0.32, 0); ctx.lineTo(W * 0.38, H * 0.8); ctx.moveTo(W * 0.68, 0); ctx.lineTo(W * 0.62, H * 0.8); ctx.stroke();
}
export { makeCamera };
