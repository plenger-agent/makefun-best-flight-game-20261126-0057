// shots.js — one job: deterministic screenshot states (?shot=start|play|end|cockpit).
// Each preset places the plane, mission and camera so a headless capture is reproducible.
export function shotPreset(name) {
  switch (name) {
    case 'start': return { mode: 'title', mission: 0 };
    case 'play': return {
      mode: 'playing', mission: 0,
      plane: { x: -350, z: -850, alt: 290, heading: 0.9, pitch: -0.05, speed: 96, throttle: 0.72, fuel: 78 },
      ringsPassed: 2,
    };
    case 'end': return {
      mode: 'complete', mission: 1,
      // On short final over Kestrel Field: runway ahead, gear down, flare begun.
      plane: { x: -1730, z: -1830, alt: 34, heading: 0.62, pitch: -0.06, speed: 62, throttle: 0.12, fuel: 64, distanceFlown: 4200 },
      score: 1250, quality: 'perfect',
    };
    case 'cockpit': return {
      mode: 'playing', mission: 2, view: 'cockpit',
      plane: { x: 900, z: 300, alt: 330, heading: 0.5, pitch: 0.02, speed: 104, throttle: 0.8, fuel: 71 },
      ringsPassed: 1,
    };
    default: return null;
  }
}
export function applyShotPreset(game, preset) {
  if (preset.plane) Object.assign(game.plane, preset.plane);
  if (preset.ringsPassed) {
    game.mission.rings.slice(0, preset.ringsPassed).forEach((r) => { r.passed = true; });
    game.mission.ringsPassed = preset.ringsPassed;
    game.mission.score = preset.ringsPassed * 250;
  }
  if (preset.score) game.mission.score = preset.score;
  if (preset.view) game.view = preset.view;
  if (preset.mode === 'complete') {
    // Short-final moment: the panel says landed, the plane is still visibly on approach.
    game.mission.status = 'complete'; game.endInfo = { kind: 'landed', quality: preset.quality || 'perfect', base: 800, fuelBonus: 192 };
  }
}
