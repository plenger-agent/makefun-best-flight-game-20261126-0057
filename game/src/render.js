// render.js — one job: paint the whole 3D scene (sky, sea, terrain, runway, rings, plane).
import {
  groundHeight, rawHeight, terrainFacetColour, shallowColour,
  makeCamera, project, runwayCorners, ISLANDS, TREES,
} from './terrain.js';
import { RUNWAY, clamp } from './config.js';
import { drawGaugeCluster } from './gauges.js';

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
  sea.addColorStop(0, '#2e86c1'); sea.addColorStop(0.55, '#14608f'); sea.addColorStop(1, '#073a5c');
  ctx.fillStyle = sea; ctx.fillRect(0, horizon, W, H - horizon);
  // Sun glitter on the sea.
  ctx.fillStyle = 'rgba(255,240,180,0.20)';
  for (let i = 0; i < 24; i++) {
    const x = W * 0.62 + Math.sin(i * 2.7) * 190, y = horizon + 30 + i * 9;
    ctx.fillRect(x, y, 26 - i * 0.6, 2);
  }
  const step = 150, rows = 15, cols = 17;
  const ahead = 2700;
  for (let r = rows - 1; r >= 0; r--) {
    const d0 = 110 + r * (ahead / rows), d1 = 110 + (r + 1) * (ahead / rows);
    for (let c = -Math.floor(cols / 2); c < cols / 2; c++) {
      const lat0 = c * step, lat1 = (c + 1) * step;
      const mid = worldPoint(cam, (lat0 + lat1) / 2, (d0 + d1) / 2);
      const raw = rawHeight(mid.x, mid.z);
      const h = Math.max(0, raw);
      const nearIsle = ISLANDS.some((isle) => Math.hypot(mid.x - isle.x, mid.z - isle.z) < isle.r * 1.3);
      if (!nearIsle && raw < 2) continue;      // open deep water: gradient sea already paints it
      if (nearIsle && raw < -24) continue;     // island shelf falls off to deep water
      const pts = [
        worldPoint(cam, lat0, d0), worldPoint(cam, lat1, d0),
        worldPoint(cam, lat1, d1), worldPoint(cam, lat0, d1),
      ];
      // Water cells sit a touch below sea level so land overlaps them cleanly.
      const lift = raw < 2 ? -1.5 : 0;
      const scr = pts.map((p) => project(cam, p.x, Math.max(0, p.y) + lift, p.z, W, H, FOCAL));
      if (scr.some((p) => p === null)) continue;
      ctx.fillStyle = raw < 2 ? shallowColour(raw) : terrainFacetColour(mid.x, mid.z, h);
      ctx.globalAlpha = raw < 2 ? 0.92 : 0.97;
      ctx.beginPath(); ctx.moveTo(scr[0].x, scr[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(scr[i].x, scr[i].y);
      ctx.closePath(); ctx.fill();
      // A pale foam line where a land cell meets the sea sells the coast.
      if (h >= 2 && h < 9) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  drawTrees(ctx, W, H, cam);
  // Island name labels for the big islands in view.
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const isle of ISLANDS) {
    const p = project(cam, isle.x, isle.peak + 46, isle.z, W, H, FOCAL);
    if (!p || p.x < 0 || p.x > W || p.y < 0 || p.y > H) continue;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(isle.name.toUpperCase(), p.x, p.y);
  }
}
// Palm clusters: a slim trunk and a dark-green cone canopy per tree,
// projected like everything else and skipped when too small to read.
function drawTrees(ctx, W, H, cam) {
  const sorted = [];
  for (const tree of TREES) {
    const p = project(cam, tree.x, tree.h, tree.z, W, H, FOCAL);
    if (p && p.x > -30 && p.x < W + 30 && p.y > -30 && p.y < H + 30) sorted.push({ tree, p });
  }
  sorted.sort((a, b) => b.p.depth - a.p.depth);
  for (const { tree, p } of sorted) {
    const s = (FOCAL / Math.max(70, p.depth)) * tree.s;
    const trunkH = 15 * s, canopyR = 13 * s, canopyH = 30 * s;
    if (canopyR < 1.6 || canopyR > 90) continue;
    ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = Math.max(1, 2.2 * s);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + tree.lean * 8 * s, p.y - trunkH);
    ctx.stroke();
    const topX = p.x + tree.lean * 8 * s;
    const topY = p.y - trunkH;
    ctx.fillStyle = '#1d5c2a';
    ctx.beginPath();
    ctx.moveTo(topX - canopyR, topY);
    ctx.lineTo(topX, topY - canopyH);
    ctx.lineTo(topX + canopyR, topY);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2e7d3c';
    ctx.beginPath();
    ctx.moveTo(topX - canopyR * 0.55, topY - canopyH * 0.28);
    ctx.lineTo(topX, topY - canopyH);
    ctx.lineTo(topX + canopyR * 0.2, topY - canopyH * 0.28);
    ctx.closePath(); ctx.fill();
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
  // Strip-space helper: t runs along the length (0 = near threshold),
  // f runs across the width. Corners are 0/1 on one long edge, 3/2 on other.
  const stripPoint = (t, f) => lerpPoint(
    lerpPoint(corners[0], corners[1], t),
    lerpPoint(corners[3], corners[2], t), f);
  // Threshold piano keys: bold white bars across the near end of the strip.
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const f0 = 0.07 + i * 0.145, f1 = f0 + 0.075;
    const a = stripPoint(0.02, f0), b = stripPoint(0.02, f1);
    const c = stripPoint(0.13, f1), d = stripPoint(0.13, f0);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
  }
  // Touchdown-zone pairs further down the strip.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const t of [0.3, 0.42]) {
    for (const side of [0.2, 0.7]) {
      const a = stripPoint(t, side), b = stripPoint(t + 0.07, side + 0.1);
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(2, Math.abs(b.x - a.x)), Math.max(2, Math.abs(b.y - a.y)));
    }
  }
  // Edge lights: warm dots marching down both long edges of the strip.
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    for (const edge of [[corners[0], corners[1]], [corners[3], corners[2]]]) {
      const p = lerpPoint(edge[0], edge[1], t);
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,217,77,0.3)';
      ctx.beginPath(); ctx.arc(p.x, p.y, 5.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Runway name board at the near end.
  const th = project(cam, RUNWAY.x, groundHeight(RUNWAY.x, RUNWAY.z) + 26, RUNWAY.z, W, H, FOCAL);
  if (th) { ctx.fillStyle = '#ff5d5d'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('KESTREL FIELD • RWY 07', th.x, th.y - 14); }
}
function lerpPoint(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }
export function drawRings(ctx, W, H, cam, rings, time) {
  const nextRing = rings.find((r) => !r.passed);
  for (const ring of rings) {
    if (ring.passed) continue;
    const centre = project(cam, ring.x, ring.alt, ring.z, W, H, FOCAL);
    if (!centre) continue;
    const scale = FOCAL / Math.max(60, centre.depth);
    const rx = ring.radius * scale, ry = ring.radius * scale * 0.92;
    if (rx < 4) continue;
    const isNext = ring === nextRing;
    // A pillar of light under the next ring ties it to the sea below, so
    // the target reads even when the ring itself is near the horizon.
    if (isNext) {
      const foot = project(cam, ring.x, groundHeight(ring.x, ring.z) + 2, ring.z, W, H, FOCAL);
      if (foot) {
        const beamW = Math.max(5, rx * 0.16);
        const beam = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        beam.addColorStop(0, 'rgba(255,233,168,0.55)');
        beam.addColorStop(1, 'rgba(255,233,168,0.02)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(centre.x - beamW, centre.y + ry * 0.7);
        ctx.lineTo(centre.x + beamW, centre.y + ry * 0.7);
        ctx.lineTo(foot.x + beamW * 0.5, foot.y);
        ctx.lineTo(foot.x - beamW * 0.5, foot.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,233,168,0.35)';
        ctx.beginPath(); ctx.ellipse(foot.x, foot.y, rx * 0.5, rx * 0.14, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(centre.x, centre.y);
    // Wide soft halo first, so the band glows against sky and sea alike.
    ctx.strokeStyle = ring.hue; ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(7, rx * 0.3);
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    // The band itself: alternating colour and white segments, like a
    // chequered racing hoop — readable long before it is close.
    const segs = 14;
    const pulse = isNext ? 1 + Math.sin(time * 3.2) * 0.05 : 1;
    ctx.lineWidth = Math.max(5, rx * 0.17) * pulse;
    ctx.shadowColor = ring.hue; ctx.shadowBlur = isNext ? 22 : 12;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 0.92) / segs) * Math.PI * 2;
      ctx.strokeStyle = i % 2 === 0 ? ring.hue : '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, 0, rx * pulse, ry * pulse, 0, a0, a1); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // Thin bright core line through the middle of the band.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1.4, rx * 0.03);
    ctx.beginPath(); ctx.ellipse(0, 0, rx * pulse, ry * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.max(14, rx * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 6;
    ctx.fillText(`RING ${ring.id + 1}`, 0, -ry * pulse - 12);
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
    // Layered puffs from one deterministic seed per cloud: a shaded grey
    // belly first, then overlapping white crowns, then a bright top rim.
    const puffs = [
      { dx: -0.52, dy: 0.1, rx: 0.62, ry: 0.3 },
      { dx: 0.5, dy: 0.12, rx: 0.66, ry: 0.32 },
      { dx: 0, dy: 0.16, rx: 0.95, ry: 0.36 },
      { dx: -0.24, dy: -0.1, rx: 0.55, ry: 0.34 },
      { dx: 0.26, dy: -0.12, rx: 0.6, ry: 0.36 },
      { dx: 0.02, dy: -0.2, rx: 0.48, ry: 0.32 },
    ];
    ctx.fillStyle = 'rgba(148,178,205,0.75)';
    for (const pf of puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + pf.dx * r, p.y + pf.dy * r + r * 0.14, pf.rx * r, pf.ry * r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (const pf of puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + pf.dx * r, p.y + pf.dy * r, pf.rx * r, pf.ry * r, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - r * 0.22, r * 0.5, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
// The Kestrel-7: a built-looking twin-prop seaplane drawn in vector, banking with the turn.
// cyOverride drops the plane lower on title / end screens so panels never hide it.
export function drawPlane(ctx, W, H, plane, view, cyOverride) {
  if (view === 'cockpit') { drawCockpitFrame(ctx, W, H, plane); return; }
  const cx = W / 2, cy = cyOverride ?? H * 0.64, s = 1.52;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(plane.roll * 0.45); ctx.scale(s, s);
  // Shadow on the sea below.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 118, 108, 13, 0, 0, Math.PI * 2); ctx.fill();
  // Seaplane floats: two long pontoons slung under the fuselage, the
  // Kestrel's signature — pale hulls with orange tips and a step amidships.
  for (const side of [-1, 1]) {
    const fx = side * 30;
    const hull = ctx.createLinearGradient(fx - 8, 0, fx + 8, 0);
    hull.addColorStop(0, '#c7d6df'); hull.addColorStop(0.5, '#f4f8fa'); hull.addColorStop(1, '#9fb8c8');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(fx, -34);
    ctx.quadraticCurveTo(fx + 8, -6, fx + 7, 34);
    ctx.lineTo(fx + 5, 74);
    ctx.quadraticCurveTo(fx, 82, fx - 5, 74);
    ctx.lineTo(fx - 7, 34);
    ctx.quadraticCurveTo(fx - 8, -6, fx, -34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b7a8f'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#e8542f';
    ctx.beginPath(); ctx.ellipse(fx, -26, 5.4, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(43,108,176,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(fx - 6, 40); ctx.lineTo(fx + 6, 40); ctx.stroke();
  }
  // Float struts: an N-frame from each float up into the fuselage belly.
  ctx.strokeStyle = '#31435a'; ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 29, 2); ctx.lineTo(side * 10, 26);
    ctx.moveTo(side * 29, 52); ctx.lineTo(side * 10, 30);
    ctx.moveTo(side * 29, 2); ctx.lineTo(side * 29, 52);
    ctx.stroke();
  }
  // Water rudders tucked at the back of each float.
  ctx.fillStyle = '#31435a';
  for (const side of [-1, 1]) ctx.fillRect(side * 30 - 2, 74, 4, 12);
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
  // Wing panel lines: aileron and flap hinges, fuel-cap dots, rivet rows.
  ctx.strokeStyle = 'rgba(120,30,10,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-146, 17); ctx.lineTo(-40, 17);
  ctx.moveTo(40, 17); ctx.lineTo(146, 17);
  ctx.moveTo(-104, 7); ctx.lineTo(-104, 25);
  ctx.moveTo(104, 7); ctx.lineTo(104, 25);
  ctx.stroke();
  ctx.fillStyle = 'rgba(90,20,5,0.55)';
  for (const px of [-128, -84, 84, 128]) { ctx.beginPath(); ctx.arc(px, 12, 2.4, 0, Math.PI * 2); ctx.fill(); }
  // Navigation lights: red on the left tip, green on the right, white tail.
  const navGlow = (x, y, colour) => {
    const g = ctx.createRadialGradient(x, y, 1, x, y, 15);
    g.addColorStop(0, colour); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
  };
  navGlow(-148, 14, 'rgba(255,60,60,0.95)');
  navGlow(148, 14, 'rgba(60,255,120,0.95)');
  navGlow(0, 76, 'rgba(255,255,255,0.9)');
  // Fuselage.
  const body = ctx.createLinearGradient(0, -70, 0, 60);
  body.addColorStop(0, '#fdfdfd'); body.addColorStop(0.55, '#dfeef7'); body.addColorStop(1, '#9fb8c8');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(0, -78); ctx.quadraticCurveTo(20, -40, 17, 10); ctx.quadraticCurveTo(15, 52, 0, 62); ctx.quadraticCurveTo(-15, 52, -17, 10); ctx.quadraticCurveTo(-20, -40, 0, -78); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2b6cb0'; ctx.lineWidth = 2; ctx.stroke();
  // Canopy + windows, lit.
  ctx.fillStyle = '#7fd4ff'; ctx.beginPath(); ctx.ellipse(0, -38, 11, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(-4, -44, 4, 9, -0.3, 0, Math.PI * 2); ctx.fill();
  // Fuselage panel lines: access hatches and a cheatline down the hull.
  ctx.strokeStyle = 'rgba(70,110,140,0.6)'; ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-17, -8); ctx.quadraticCurveTo(0, -3, 17, -8);
  ctx.moveTo(-15, 30); ctx.quadraticCurveTo(0, 35, 15, 30);
  ctx.stroke();
  ctx.strokeStyle = '#e8542f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-13, 12); ctx.lineTo(13, 12); ctx.stroke();
  // Passenger windows in a lit row behind the canopy.
  ctx.fillStyle = '#aee6ff';
  for (const wy of [-14, 2]) { ctx.beginPath(); ctx.ellipse(0, wy, 5.4, 7, 0, 0, Math.PI * 2); ctx.fill(); }
  // Propeller blur: a soft translucent arc disc per engine, a brighter rim
  // where the blade tips pass, then the dark spinner at the hub.
  for (const side of [-1, 1]) {
    const px = side * 58;
    const disc = ctx.createRadialGradient(px, 2, 4, px, 2, 34);
    disc.addColorStop(0, 'rgba(210,230,242,0.05)');
    disc.addColorStop(0.75, 'rgba(210,230,242,0.30)');
    disc.addColorStop(0.95, 'rgba(240,248,252,0.55)');
    disc.addColorStop(1, 'rgba(240,248,252,0)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.ellipse(px, 2, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(px, 2, 33, 8.4, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.arc(px, 2, 5.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb340'; ctx.beginPath(); ctx.arc(px, 2, 2, 0, Math.PI * 2); ctx.fill();
  }
  // Registration + nose art.
  ctx.fillStyle = '#1d3557'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('KESTREL-7', 0, 48);
  ctx.fillStyle = '#ffb340'; ctx.beginPath(); ctx.arc(0, -62, 4, 0, Math.PI * 2); ctx.fill();
  // Pitot tube and a wire aerial from canopy to tail fin.
  ctx.strokeStyle = '#31435a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(24, -30); ctx.lineTo(38, -36); ctx.stroke();
  ctx.strokeStyle = 'rgba(20,30,40,0.7)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(0, 66); ctx.stroke();
  ctx.restore();
}
function drawCockpitFrame(ctx, W, H, plane) {
  // Cockpit view: a deep dashboard across the bottom carrying the six-gauge
  // cluster, canopy struts at the sides, and the nose cowling ahead.
  const dashTop = H * 0.795;
  const dashGrad = ctx.createLinearGradient(0, dashTop, 0, H);
  dashGrad.addColorStop(0, '#1c2836');
  dashGrad.addColorStop(0.25, '#141c26');
  dashGrad.addColorStop(1, '#0a0f16');
  ctx.fillStyle = dashGrad;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, dashTop + 14);
  ctx.quadraticCurveTo(W * 0.5, dashTop - 26, W, dashTop + 14);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3d5a73'; ctx.lineWidth = 3; ctx.stroke();
  // Glareshield lip along the top edge of the dash.
  ctx.strokeStyle = 'rgba(140,200,240,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, dashTop + 17);
  ctx.quadraticCurveTo(W * 0.5, dashTop - 23, W, dashTop + 17); ctx.stroke();
  // Panel inset the gauges sit in.
  ctx.fillStyle = 'rgba(6,10,16,0.85)';
  ctx.beginPath();
  ctx.moveTo(W * 0.02, H); ctx.lineTo(W * 0.02, H - 148);
  ctx.lineTo(W * 0.98, H - 148); ctx.lineTo(W * 0.98, H);
  ctx.closePath(); ctx.fill();
  // Annunciator row: small lit captions above the gauges.
  const ann = [
    ['MASTER', '#7CFC98'], ['FUEL PUMP', '#7CFC98'], ['FLOATS DN', '#ffd94d'],
    ['PITOT', '#7CFC98'], ['GEN', '#7CFC98'], ['OIL', '#7CFC98'],
  ];
  ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center';
  ann.forEach(([label, colour], i) => {
    const x = W * (0.1 + i * 0.16), y = H - 141;
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(x - 34, y, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,240,255,0.85)';
    ctx.fillText(label, x + 8, y + 3.4);
  });
  // The instruments themselves.
  drawGaugeCluster(ctx, W, H, plane);
  // Engine cowling ahead, low in the windscreen, with its spinner cap.
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.moveTo(W * 0.5 - 46, dashTop + 6); ctx.lineTo(W * 0.5 + 46, dashTop + 6);
  ctx.lineTo(W * 0.5 + 19, dashTop - 52); ctx.lineTo(W * 0.5 - 19, dashTop - 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fd4ff';
  ctx.beginPath(); ctx.ellipse(W * 0.5, dashTop - 44, 15, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8542f';
  ctx.fillRect(W * 0.5 - 19, dashTop - 30, 38, 5);
  // Canopy struts.
  ctx.strokeStyle = '#141c26'; ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(W * 0.3, 0); ctx.lineTo(W * 0.365, dashTop);
  ctx.moveTo(W * 0.7, 0); ctx.lineTo(W * 0.635, dashTop);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140,200,240,0.25)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.315, 0); ctx.lineTo(W * 0.378, dashTop);
  ctx.moveTo(W * 0.685, 0); ctx.lineTo(W * 0.622, dashTop);
  ctx.stroke();
}
export { makeCamera };
