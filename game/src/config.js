// config.js — one job: every tunable number and mission definition for Coral Run.
export const GAME_NAME = 'Coral Run';
export const GAME_SUBTITLE = 'Archipelago Flight';
export const WORLD = {
  size: 5200,          // playable square, metres
  seaLevel: 0,
  maxAlt: 900,
  gravity: 9.8,
};
// Runway island ("Kestrel Field") sits at the south-west of the map.
export const RUNWAY = { x: -1500, z: -1500, heading: 0.62, length: 620, width: 46 };
export const MISSIONS = [
  { id: 'rings', name: 'Ring Run', goal: 'Fly through all 8 coral rings', detail: 'Rings • no time limit • +250 per ring', rings: 8, timeLimit: 0, fuel: 100 },
  { id: 'landing', name: 'Island Landing', goal: 'Land gently on Kestrel Field runway', detail: 'Touch down slow & level • flare below 12 m/s descent', rings: 0, timeLimit: 0, fuel: 100 },
  { id: 'delivery', name: 'Parcel Sprint', goal: 'Deliver the parcel to Beacon Isle in 150 s', detail: 'Timed • fast & low pays a bonus • fuel matters', rings: 3, timeLimit: 150, fuel: 100 },
];
export const PLANE = {
  minSpeed: 42, maxSpeed: 148, cruiseSpeed: 88,
  turnRate: 0.55, pitchRate: 0.42, climbRate: 26,
  fuelBurnCruise: 0.55, fuelBurnFull: 1.5, stallSpeed: 48,
  // Fuel lasts roughly 3–4 minutes at cruise: long enough for a sortie, short enough to matter.
};
// Deterministic seeded random so screenshots and replays match.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
