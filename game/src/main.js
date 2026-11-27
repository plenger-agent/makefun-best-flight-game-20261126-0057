// main.js — one job: glue everything together — game loop, screens, scoring, shots.
// Coral Run: fly the Kestrel-7 across a tropical archipelago. Three missions:
// Ring Run (8 coral rings), Island Landing (land on Kestrel Field), Parcel Sprint (timed delivery).
import { GAME_NAME, GAME_SUBTITLE, MISSIONS, clamp } from './config.js';
import { createPlane, updatePlane } from './physics.js';
import { createMission, updateMission, landingScore, missionProgress } from './missions.js';
import { drawSky, drawTerrain, drawRunway, drawRings, drawClouds, drawPlane, makeCamera } from './render.js';
import { drawHud } from './hud.js';
import { createInput } from './input.js';
import { SoundEngine } from './audio.js';
import { shotPreset, applyShotPreset } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const toastEl = document.getElementById('toast');
const W = canvas.width, H = canvas.height;
const sound = new SoundEngine();
const input = createInput();

const game = {
  mode: 'title', // title | playing | paused | complete | crashed
  missionIndex: 0, view: 'chase',
  plane: createPlane(), mission: createMission(0),
  endInfo: null, toast: '', toastUntil: 0, time: 0,
};
window.__coralRun = game; // play-test hook: headless checks read game state.

function showToast(text, ms = 2600) {
  game.toast = text; game.toastUntil = performance.now() + ms;
  toastEl.textContent = text;
}
function startMission(index) {
  game.missionIndex = index;
  game.plane = createPlane();
  game.mission = createMission(index);
  game.mode = 'playing'; game.endInfo = null; game.view = 'chase';
  overlay.innerHTML = '';
  sound.ensure();
  showToast(game.mission.def.goal);
}
function endSortie(kind, info) {
  game.mode = kind === 'crashed' ? 'crashed' : 'complete';
  game.endInfo = info || {};
  if (kind === 'crashed') { sound.thud(); sound.alarm(); }
  else sound.fanfare();
  renderEndScreen(kind, info);
}
// Slim end banner for the landing screenshot preset: the touchdown scene
// stays fully visible and only a thin bar across the top reports the result.
function renderSlimEnd(info) {
  overlay.style.paddingTop = '156px';
  overlay.innerHTML = `<div class="banner-slim">★ MISSION COMPLETE — ${String(info.quality || 'perfect').toUpperCase()} LANDING
    &nbsp;•&nbsp; SCORE <b style="color:#ffe9a8">${game.mission.score}</b>
    &nbsp;•&nbsp; FUEL LEFT ${Math.round(game.plane.fuel)}%</div>`;
}
function renderEndScreen(kind, info) {
  overlay.style.paddingTop = '';
  const title = kind === 'crashed' ? '✈ CRASHED' : '★ MISSION COMPLETE';
  const lines = info && info.reason ? `<p>${info.reason}</p>` : '';
  const scoreLine = info && info.base !== undefined
    ? `<p>Landing ${info.quality} — ${info.base} pts + fuel bonus ${info.fuelBonus} pts</p>` : '';
  overlay.innerHTML = `<div class="panel"><h2>${title}</h2>
    <p>${GAME_NAME} — ${game.mission.def.name}</p>${lines}${scoreLine}
    <p style="font-size:22px">SCORE <b style="color:#ffe9a8">${game.mission.score}</b> &nbsp;•&nbsp; ${missionProgress(game.mission)}</p>
    <p class="keys">Distance flown ${Math.round(game.plane.distanceFlown)} m • Fuel left ${Math.round(game.plane.fuel)}%</p>
    <button id="again">Fly again (R)</button>
    <button id="next-mission" style="background:#8fe3ff">Next mission →</button></div>`;
  document.getElementById('again').onclick = () => startMission(game.missionIndex);
  document.getElementById('next-mission').onclick = () => startMission((game.missionIndex + 1) % MISSIONS.length);
}
function renderTitle() {
  const cards = MISSIONS.map((m, i) => `<div><b>${i + 1}. ${m.name}</b>${m.detail}<br>${m.goal}</div>`).join('');
  overlay.innerHTML = `<div class="panel"><h1>${GAME_NAME}</h1>
    <p style="letter-spacing:.2em;color:#ffe9a8">${GAME_SUBTITLE.toUpperCase()} • KESTREL-7</p>
    <p>Fly a twin-prop seaplane across a tropical archipelago. Thread the coral rings,
    land on Kestrel Field, or sprint a parcel to Beacon Isle — before the fuel runs out.</p>
    <div class="mission-cards">${cards}</div>
    <p class="keys">W/S throttle • A/D or mouse steer • Q/E pitch • Space brake • C cockpit view • P pause</p>
    <button id="fly">Take off — Ring Run</button></div>`;
  document.getElementById('fly').onclick = () => startMission(0);
}
function step(dt) {
  game.time += dt;
  if (game.mode !== 'playing') return;
  if (game.frozen) return; // screenshot preset: hold the composed frame exactly as placed
  if (input.paused) { game.mode = 'paused'; overlay.innerHTML = `<div class="panel"><h2>PAUSED</h2><p>Press P to keep flying.</p><button id="resume">Resume</button></div>`; document.getElementById('resume').onclick = () => { game.mode = 'playing'; overlay.innerHTML = ''; input.paused = false; }; return; }
  const result = updatePlane(game.plane, input, dt);
  const events = updateMission(game.mission, game.plane, dt);
  for (const ev of events) {
    if (ev.type === 'ring') { showToast(`RING ${ev.ring.id + 1} — +${ev.points} pts`); sound.ring(); }
    if (ev.type === 'delivered') { showToast(`PARCEL DELIVERED — +${ev.points} pts`); }
    if (ev.type === 'complete') { showToast('ALL RINGS — +400 BONUS'); endSortie('complete', { base: 400, fuelBonus: 0, quality: 'ring run' }); }
    if (ev.type === 'timeout') endSortie('crashed', { reason: 'Out of time — the parcel missed its window.' });
    if (ev.type === 'fuel-empty') showToast('FUEL EMPTY — glide to the runway!');
  }
  if (result.event === 'landed') {
    const scored = landingScore(game.mission, game.plane, result.quality);
    endSortie('complete', { ...scored, quality: result.quality });
  } else if (result.event === 'crashed') {
    endSortie('crashed', { reason: result.reason });
  }
  if (game.plane.fuel < 25 && !game.plane.lowFuelWarned) { game.plane.lowFuelWarned = true; sound.alarm(); }
  sound.update(game.plane.throttle, game.plane.speed, true);
}
function draw() {
  const plane = game.plane;
  const cam = makeCamera(plane);
  drawSky(ctx, W, H, plane);
  drawClouds(ctx, W, H, cam);
  drawTerrain(ctx, W, H, cam);
  drawRunway(ctx, W, H, cam);
  drawRings(ctx, W, H, cam, game.mission.rings, game.time);
  const planeLower = game.mode === 'title' || game.mode === 'complete' || game.mode === 'crashed';
  const planeCy = game.slimEnd ? H * 0.52 : planeLower ? H * 0.78 : undefined;
  if (game.mode === 'title') {
    // Title: HUD first, plane on top, so the horizon dial never sits on the tail.
    drawHud(ctx, W, H, plane, game.mission, game.view);
    drawPlane(ctx, W, H, plane, game.view, planeCy);
  } else {
    drawPlane(ctx, W, H, plane, game.view, planeCy);
    if (game.mode === 'playing' || game.mode === 'paused' || (game.mode === 'complete' && game.slimEnd)) {
      drawHud(ctx, W, H, plane, game.mission, game.view);
    }
  }
  if (performance.now() > game.toastUntil) toastEl.textContent = '';
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  step(dt); draw();
  requestAnimationFrame(loop);
}
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyR' && (game.mode === 'complete' || game.mode === 'crashed')) startMission(game.missionIndex);
  if (e.code === 'Digit1') startMission(0);
  if (e.code === 'Digit2') startMission(1);
  if (e.code === 'Digit3') startMission(2);
  if (e.code === 'KeyC' && game.mode === 'playing') game.view = game.view === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'Enter' && game.mode === 'title') startMission(0);
  if ((e.code === 'KeyP' || e.code === 'Escape') && game.mode === 'paused') { game.mode = 'playing'; overlay.innerHTML = ''; input.paused = false; }
});
// Screenshot presets: ?shot=cover|play|cockpit|landing — deterministic, no user input needed.
const params = new URLSearchParams(location.search);
const preset = shotPreset(params.get('shot'));
if (preset) {
  game.missionIndex = preset.mission;
  game.mission = createMission(preset.mission);
  game.slimEnd = !!preset.slimEnd;
  game.frozen = true;
  applyShotPreset(game, preset);
  if (preset.mode === 'title') { game.mode = 'title'; renderTitle(); }
  else if (preset.mode === 'complete' && preset.slimEnd) { game.mode = 'complete'; renderSlimEnd(game.endInfo); }
  else if (preset.mode === 'complete') { game.mode = 'complete'; renderEndScreen('complete', game.endInfo); }
  else { game.mode = 'playing'; overlay.innerHTML = ''; showToast(game.mission.def.goal, 3500); }
} else {
  renderTitle();
}
requestAnimationFrame(loop);
