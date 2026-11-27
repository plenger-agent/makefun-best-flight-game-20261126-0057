// hud.js — one job: the lit instrument panel and HUD (altitude, speed, heading, throttle, fuel).
import { clamp } from './config.js';
export function drawHud(ctx, W, H, plane, mission, view) {
  // Full lit instrument panel: top mission bar, compass, four gauges, horizon dial.
  const pad = 16;
  // Top bar: mission + score + timer.
  ctx.fillStyle = 'rgba(4,18,32,0.72)';
  roundRect(ctx, pad, pad, W - pad * 2, 54, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(120,220,255,0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#8fe3ff'; ctx.font = '700 19px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`CORAL RUN — ${mission.def.name.toUpperCase()}`, pad + 14, pad + 24);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(mission.def.goal, pad + 14, pad + 46);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff'; ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText(`SCORE ${mission.score}`, W - pad - 14, pad + 26);
  const timeTxt = mission.def.timeLimit > 0 ? `⏱ ${Math.max(0, Math.ceil(mission.def.timeLimit - mission.elapsed))}s` : 'FREE FLIGHT';
  ctx.fillStyle = mission.def.timeLimit > 0 && mission.def.timeLimit - mission.elapsed < 30 ? '#ff7070' : '#d6ecff';
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`${timeTxt}   •   ${missionProgressText(mission)}`, W - pad - 14, pad + 47);
  // Compass strip.
  const cy = pad + 78, cw = 420, cx = W / 2 - cw / 2;
  ctx.fillStyle = 'rgba(4,18,32,0.72)'; roundRect(ctx, cx, cy, cw, 34, 8); ctx.fill();
  ctx.fillStyle = '#8fe3ff'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  const hdg = ((Math.atan2(Math.sin(plane.heading), Math.cos(plane.heading)) * 180 / Math.PI) + 360) % 360;
  const dirs = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  for (const [deg, label] of dirs) {
    let d = deg - hdg; if (d > 180) d -= 360; if (d < -180) d += 360;
    if (Math.abs(d) > 70) continue;
    ctx.fillText(label, W / 2 + d * 2.4, cy + 22);
  }
  ctx.fillStyle = '#ffb340'; ctx.beginPath(); ctx.moveTo(W / 2, cy - 4); ctx.lineTo(W / 2 - 6, cy - 12); ctx.lineTo(W / 2 + 6, cy - 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`HDG ${Math.round(hdg)}°`, W / 2, cy + 52);
  // In cockpit view the round gauge cluster on the dashboard (gauges.js)
  // does this job, so the rectangular HUD gauges stand down there.
  if (view !== 'cockpit') {
    // Left gauge cluster: ALT + SPD + V/S.
    gauge(ctx, pad + 8, H - 218, 'ALTITUDE', `${Math.round(plane.alt)} m`, plane.alt / 900, '#5dc8ff');
    gauge(ctx, pad + 8, H - 128, 'AIRSPEED', `${Math.round(plane.speed * 3.6)} km/h`, plane.speed / 148, '#7CFC98');
    // Right cluster: throttle + fuel + damage.
    gauge(ctx, W - pad - 218, H - 218, 'THROTTLE', `${Math.round(plane.throttle * 100)}%`, plane.throttle, '#ffb340');
    gauge(ctx, W - pad - 218, H - 128, 'FUEL', `${Math.round(plane.fuel)}%`, plane.fuel / 100, plane.fuel < 25 ? '#ff5d5d' : '#ffe9a8');
    // Damage bar under fuel.
    ctx.fillStyle = 'rgba(4,18,32,0.72)'; roundRect(ctx, W - pad - 218, H - 62, 210, 46, 8); ctx.fill();
    ctx.fillStyle = '#ff8a80'; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`HULL ${Math.round(100 - plane.damage)}%`, W - pad - 204, H - 36);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, W - pad - 204, H - 28, 182, 8, 4); ctx.fill();
    ctx.fillStyle = plane.damage > 60 ? '#ff5d5d' : '#7CFC98';
    roundRect(ctx, W - pad - 204, H - 28, 182 * (1 - plane.damage / 100), 8, 4); ctx.fill();
    // Artificial horizon mini-dial, bottom centre-left: clear of the
    // chase-view plane sprite that owns the middle of the frame.
    horizonDial(ctx, W / 2 - 322, H - 92, plane);
  }
  // Next-ring arrow.
  const next = mission.rings.find((r) => !r.passed);
  if (next && view !== 'cockpit') {
    const dx = next.x - plane.x, dz = next.z - plane.z;
    const bearing = Math.atan2(dx, dz);
    let rel = bearing - plane.heading; while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
    const dist = Math.round(Math.hypot(dx, dz));
    ctx.save(); ctx.translate(W / 2, H * 0.30); ctx.rotate(clamp(rel, -1.2, 1.2));
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(14, 10); ctx.lineTo(-14, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffe9a8'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`NEXT RING ${next.id + 1} • ${dist} m`, W / 2, H * 0.30 + 52);
  }
  // Low-fuel + stall warnings.
  if (plane.fuel < 25 && Math.floor(Date.now() / 500) % 2 === 0) {
    ctx.fillStyle = '#ff5d5d'; ctx.font = '700 24px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL — THROTTLE BACK OR LAND', W / 2, H * 0.42);
  }
  if (plane.speed < 52 && plane.alt > 30 && !plane.onGround) {
    ctx.fillStyle = '#ffb340'; ctx.font = '700 20px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('STALL WARNING — ADD THROTTLE', W / 2, H * 0.46);
  }
  // Controls hint: bottom-left in chase view; in cockpit view it moves up
  // the left side so it never sits on the dashboard gauges.
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'left';
  if (view === 'cockpit') {
    ctx.fillText('W/S throttle • A/D steer • Q/E pitch • Space brake • C chase view', pad + 8, pad + 92);
  } else {
    ctx.fillText('W/S throttle • A/D or mouse steer • Q/E pitch • Space brake • P pause • 1/2/3 missions • C cockpit', pad + 8, H - 12);
  }
}
function missionProgressText(m) {
  if (m.def.id === 'rings') return `${m.ringsPassed}/${m.rings.length} RINGS`;
  if (m.def.id === 'delivery') return m.delivered ? 'DELIVERED' : 'TO BEACON ISLE';
  return m.status === 'complete' ? 'LANDED ✓' : 'LAND ON RWY 07';
}
function gauge(ctx, x, y, label, value, frac, colour) {
  ctx.fillStyle = 'rgba(4,18,32,0.78)'; roundRect(ctx, x, y, 210, 78, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(120,220,255,0.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#9fd8ef'; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 12, y + 20);
  ctx.fillStyle = '#ffffff'; ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(value, x + 12, y + 50);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(ctx, x + 12, y + 60, 186, 8, 4); ctx.fill();
  ctx.fillStyle = colour; roundRect(ctx, x + 12, y + 60, 186 * clamp(frac, 0, 1), 8, 4); ctx.fill();
}
function horizonDial(ctx, cx, cy, plane) {
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(4,18,32,0.78)'; ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,220,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.clip();
  ctx.rotate(-plane.roll * 0.6);
  ctx.fillStyle = '#3f8fd0'; ctx.fillRect(-46, -46 - plane.pitch * 60, 92, 46 + plane.pitch * 60);
  ctx.fillStyle = '#7a5a34'; ctx.fillRect(-46, -plane.pitch * 60, 92, 46 + plane.pitch * 60);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-46, -plane.pitch * 60 - 1, 92, 2);
  ctx.restore();
  ctx.fillStyle = '#ffb340'; ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(14, 0); ctx.lineTo(0, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
