// terrain.js — one job: the archipelago itself (islands, mountains, runway, rings)
// and the 3D camera projection every renderer uses.
import { RUNWAY, WORLD, clamp, mulberry32 } from './config.js';

// Smooth pseudo-noise from a hash grid — deterministic, no assets.
function hash2(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1;
}
function smooth(t) { return t * t * (3 - 2 * t); }
function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
// Island centres: name, x, z, radius, peak height.
export const ISLANDS = [
  { name: 'Kestrel Field', x: -1500, z: -1500, r: 900, peak: 150 },
  { name: 'Beacon Isle', x: 1500, z: 1400, r: 620, peak: 210 },
  { name: 'Twin Peaks', x: 1200, z: -1600, r: 800, peak: 420 },
  { name: 'Palm Cay', x: -300, z: 900, r: 520, peak: 90 },
  { name: 'Coral Atoll', x: 400, z: -400, r: 700, peak: 60 },
  { name: 'Storm Ridge', x: -1900, z: 1300, r: 750, peak: 380 },
];
export function groundHeight(x, z) {
  let h = 0;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isle.r;
    if (d < 1.15) {
      const bump = Math.max(0, 1 - d * d);
      h += isle.peak * bump * bump * (0.75 + 0.25 * noise2(x * 0.004, z * 0.004));
    }
  }
  h += 26 * noise2(x * 0.0016 + 7, z * 0.0016 - 3);
  return Math.max(0, h);
}
export function terrainColour(x, z, h) {
  if (h < 4) return '#e8d27a';            // sand beach
  if (h < 55) return '#3f9e4d';           // palm green
  if (h < 150) return '#2c7a3c';          // jungle
  if (h < 260) return '#6b6f66';          // rock
  return '#eef3f6';                       // snow peaks
}
// Ring course: a loop of coral rings across the archipelago.
export function buildRings(seed, count) {
  const rnd = mulberry32(seed);
  const spots = [
    [-900, -900, 260], [-100, -700, 300], [700, -1100, 340], [1300, -300, 300],
    [900, 600, 280], [300, 1100, 320], [-700, 700, 260], [-1400, 100, 300],
  ];
  return spots.slice(0, count).map(([x, z, alt], i) => ({
    id: i, x, z, alt, radius: 34, passed: false,
    hue: ['#ff5d5d', '#ffb340', '#7CFC98', '#5dc8ff'][i % 4],
    wobble: rnd() * Math.PI * 2,
  }));
}
// Camera: chase camera behind and above the plane, looking along its heading.
export function makeCamera(plane) {
  const back = 26, up = 7;
  const cx = plane.x - Math.sin(plane.heading) * back;
  const cz = plane.z - Math.cos(plane.heading) * back;
  const cy = plane.alt + up + plane.pitch * 6;
  return { x: cx, y: cy, z: cz, heading: plane.heading, pitch: plane.pitch };
}
// Project a world point to screen space. Returns null when behind the camera.
export function project(cam, px, py, pz, W, H, focal) {
  const dx = px - cam.x, dy = py - cam.y, dz = pz - cam.z;
  const s = Math.sin(cam.heading), c = Math.cos(cam.heading);
  const fwd = dx * s + dz * c;            // ahead of camera
  const right = dx * c - dz * s;
  if (fwd < 8) return null;
  const horizon = H * 0.46 - cam.pitch * 260;
  return {
    x: W / 2 + (right / fwd) * focal,
    y: horizon - ((dy - cam.pitch * fwd * 0.35) / fwd) * focal,
    depth: fwd,
  };
}
export function runwayCorners() {
  const s = Math.sin(RUNWAY.heading), c = Math.cos(RUNWAY.heading);
  const hl = RUNWAY.length / 2, hw = RUNWAY.width / 2;
  return [
    { x: RUNWAY.x - s * hl - c * hw, z: RUNWAY.z - c * hl + s * hw },
    { x: RUNWAY.x + s * hl - c * hw, z: RUNWAY.z + c * hl + s * hw },
    { x: RUNWAY.x + s * hl + c * hw, z: RUNWAY.z + c * hl - s * hw },
    { x: RUNWAY.x - s * hl + c * hw, z: RUNWAY.z - c * hl - s * hw },
  ];
}
export { WORLD, clamp };
