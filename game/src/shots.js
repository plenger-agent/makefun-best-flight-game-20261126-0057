// shots.js — one job: deterministic screenshot states (?shot=cover|play|cockpit|landing).
// Each preset places the plane, mission and camera so a headless capture is
// reproducible: the cover is pure gameplay (no menu), the cockpit shot is a
// short final with the gauge cluster lit, and the landing shot is the
// touchdown moment itself on the Kestrel Field strip.
import { RUNWAY } from './config.js';

export function shotPreset(name) {
  switch (name) {
    case 'cover': return {
      // Chase view, banking toward Ring 1 with the hoop dead ahead and big:
      // the Kestrel is ~230 m short of the ring, rolled into the turn, with
      // Kestrel Field island below and Coral Atoll labelled ahead.
      mode: 'playing', mission: 0,
      plane: {
        x: -1062, z: -1062, alt: 258, heading: 0.785, pitch: -0.03, roll: 0.42,
        speed: 104, throttle: 0.78, fuel: 82, verticalSpeed: 1.8,
      },
      ringsPassed: 0,
    };
    case 'play': return {
      // Low chase pass along the Twin Peaks coastline: shaded slopes and
      // shallows below, Ring 3 large ahead, two rings already banked.
      mode: 'playing', mission: 0,
      plane: {
        x: 452, z: -1298, alt: 332, heading: 0.9, pitch: -0.06, roll: -0.3,
        speed: 118, throttle: 0.86, fuel: 66, verticalSpeed: -1.2,
      },
      ringsPassed: 2,
    };
    case 'cockpit': return {
      // Short final to Kestrel Field in cockpit view: 520 m out from the
      // strip's centre on the runway heading, low and slow, runway large
      // and centred ahead, gauges lit across the dashboard.
      mode: 'playing', mission: 1, view: 'cockpit',
      plane: {
        x: -1802, z: -1923, alt: 158, heading: 0.62, pitch: -0.05, roll: 0.02,
        speed: 57, throttle: 0.18, fuel: 71, verticalSpeed: -3.4,
      },
      ringsPassed: 0,
    };
    case 'landing': return {
      // Touchdown moment on RWY 07: flaring over the threshold 420 m out
      // from the strip's centre, floats about to kiss the concrete,
      // throttle closed, mission complete with a slim banner that
      // leaves the scene itself completely clear.
      mode: 'complete', mission: 1, slimEnd: true,
      plane: {
        x: -1744, z: -1842, alt: 132,
        heading: RUNWAY.heading, pitch: -0.1, roll: 0,
        speed: 38, throttle: 0.08, fuel: 58, verticalSpeed: -1.1,
        distanceFlown: 4200, onGround: true,
      },
      score: 1250, quality: 'perfect',
    };
    // Legacy names from the first submission keep working as aliases.
    case 'start': return shotPreset('cover');
    case 'end': return shotPreset('landing');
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
  if (preset.mode === 'complete' && preset.slimEnd) {
    game.mission.status = 'complete';
    game.endInfo = { kind: 'landed', quality: preset.quality || 'perfect', base: 800, fuelBonus: 174 };
  } else if (preset.mode === 'complete') {
    game.mission.status = 'complete';
    game.endInfo = { kind: 'landed', quality: preset.quality || 'perfect', base: 800, fuelBonus: 192 };
  }
}
