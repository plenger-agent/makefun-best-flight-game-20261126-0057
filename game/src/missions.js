// missions.js — one job: mission state, ring checks, scoring and the end of a sortie.
import { MISSIONS, RUNWAY } from './config.js';
import { buildRings } from './terrain.js';

export function createMission(index) {
  const def = MISSIONS[index % MISSIONS.length];
  const rings = buildRings(20261126 + index, def.rings);
  return {
    def, index, rings, ringsPassed: 0, score: 0, elapsed: 0,
    status: 'flying', // flying | complete | failed
    message: def.goal, bonus: 0, delivered: false,
  };
}
export function updateMission(mission, plane, dt) {
  if (mission.status !== 'flying') return [];
  mission.elapsed += dt;
  const events = [];
  // Ring checks: within ring radius and close in altitude.
  for (const ring of mission.rings) {
    if (ring.passed) continue;
    const d = Math.hypot(plane.x - ring.x, plane.z - ring.z);
    if (d < ring.radius && Math.abs(plane.alt - ring.alt) < 42) {
      ring.passed = true; mission.ringsPassed += 1;
      const pts = 250 + Math.max(0, Math.round((100 - plane.fuel) * 0)); // flat ring value, fuel is its own decision
      mission.score += pts;
      events.push({ type: 'ring', ring, points: pts });
    }
  }
  const target = mission.def.id === 'delivery' ? { x: 1500, z: 1400 } : null;
  if (target && Math.hypot(plane.x - target.x, plane.z - target.z) < 130 && plane.alt < 260) {
    mission.delivered = true;
    const timeBonus = Math.max(0, Math.round((mission.def.timeLimit - mission.elapsed) * 4));
    mission.score += 500 + timeBonus; mission.bonus = timeBonus;
    mission.status = 'complete';
    events.push({ type: 'delivered', points: 500 + timeBonus });
  }
  if (mission.def.id === 'rings' && mission.ringsPassed >= mission.rings.length) {
    mission.score += 400; mission.status = 'complete';
    events.push({ type: 'complete', points: 400 });
  }
  if (mission.def.timeLimit > 0 && mission.elapsed > mission.def.timeLimit && mission.status === 'flying') {
    mission.status = 'failed';
    events.push({ type: 'timeout' });
  }
  if (plane.fuel <= 0 && mission.status === 'flying') events.push({ type: 'fuel-empty' });
  return events;
}
export function landingScore(mission, plane, quality) {
  const base = quality === 'perfect' ? 800 : quality === 'good' ? 500 : 250;
  const fuelBonus = Math.round(plane.fuel * 3);
  mission.score += base + fuelBonus;
  if (mission.def.id === 'landing') mission.status = 'complete';
  return { base, fuelBonus };
}
export function missionProgress(mission) {
  if (mission.def.id === 'rings') return `${mission.ringsPassed}/${mission.rings.length} rings`;
  if (mission.def.id === 'delivery') return mission.delivered ? 'Parcel delivered' : 'Fly to Beacon Isle';
  return mission.status === 'complete' ? 'Landed' : 'Land on Kestrel Field';
}
export { RUNWAY };
