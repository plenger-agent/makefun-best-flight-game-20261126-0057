// physics.js — one job: how the Kestrel-7 flies (throttle, turn, pitch, stall, landing).
import { PLANE, WORLD, clamp, wrapAngle } from './config.js';
import { groundHeight } from './terrain.js';

export function createPlane() {
  return {
    x: -1500, z: -2100, alt: 180, heading: 0.62, pitch: 0, roll: 0,
    speed: 88, throttle: 0.62, fuel: 100, damage: 0,
    verticalSpeed: 0, onGround: false, landed: false, crashed: false,
    distanceFlown: 0, lowFuelWarned: false,
  };
}
// dt in seconds; input: {throttleUp, throttleDown, turn, pitch, brake}
export function updatePlane(plane, input, dt) {
  if (plane.crashed || plane.landed) return { event: null };
  plane.throttle = clamp(plane.throttle + ((input.throttleUp ? 1 : 0) - (input.throttleDown ? 1 : 0)) * 0.55 * dt, 0, 1);
  // Mouse steering: horizontal mouse offset steers, vertical sets pitch.
  const turnInput = clamp(input.turn + (input.mouseTurn || 0), -1, 1);
  const pitchInput = clamp(input.pitch + (input.mousePitch || 0), -1, 1);
  const speedFactor = clamp(plane.speed / PLANE.cruiseSpeed, 0.45, 1.25);
  plane.heading = wrapAngle(plane.heading + turnInput * PLANE.turnRate * speedFactor * dt);
  plane.roll = clamp(plane.roll + (turnInput * 0.9 - plane.roll) * 6 * dt, -1, 1);
  plane.pitch = clamp(plane.pitch + (pitchInput * 0.55 - plane.pitch) * 4 * dt, -0.5, 0.55);
  const targetSpeed = PLANE.minSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  plane.speed += (targetSpeed - plane.speed) * 0.55 * dt;
  if (input.brake) plane.speed = Math.max(PLANE.minSpeed * 0.6, plane.speed - 30 * dt);
  const climb = plane.pitch * PLANE.climbRate * (plane.speed / PLANE.cruiseSpeed) - (plane.speed < PLANE.stallSpeed ? 14 : 0);
  plane.verticalSpeed = climb;
  plane.alt = clamp(plane.alt + climb * dt, 0, WORLD.maxAlt);
  const step = plane.speed * dt;
  plane.x += Math.sin(plane.heading) * step;
  plane.z += Math.cos(plane.heading) * step;
  plane.distanceFlown += step;
  // Soft world edge: gently turn the plane back toward the map centre.
  const edge = Math.max(Math.abs(plane.x), Math.abs(plane.z));
  if (edge > WORLD.size / 2 - 120) {
    const toCentre = Math.atan2(-plane.x, -plane.z);
    plane.heading = wrapAngle(plane.heading + wrapAngle(toCentre - plane.heading) * 0.8 * dt);
  }
  // Fuel: full throttle burns nearly 3x cruise.
  const burn = (PLANE.fuelBurnCruise + plane.throttle * PLANE.fuelBurnFull) * dt * 0.55;
  plane.fuel = Math.max(0, plane.fuel - burn);
  if (plane.fuel <= 0) { plane.throttle = 0; plane.speed = Math.max(30, plane.speed - 12 * dt); }
  // Ground contact.
  const ground = groundHeight(plane.x, plane.z);
  if (plane.alt <= ground + 1.2) {
    plane.alt = ground;
    return checkTouchdown(plane, ground);
  }
  return { event: null };
}
function checkTouchdown(plane, ground) {
  const nearRunway = Math.hypot(plane.x - (-1500), plane.z - (-1500)) < 520;
  const gentle = Math.abs(plane.verticalSpeed) < 12 && Math.abs(plane.roll) < 0.35 && plane.speed < 105;
  if (nearRunway && gentle && plane.speed > PLANE.stallSpeed * 0.8) {
    plane.landed = true; plane.onGround = true;
    return { event: 'landed', quality: landingQuality(plane) };
  }
  if (plane.speed < 20 && gentle) { plane.landed = true; plane.onGround = true; return { event: 'landed', quality: 'rough' }; }
  plane.crashed = true;
  plane.damage = 100;
  return { event: 'crashed', reason: nearRunway ? 'Too fast / too steep for the runway' : 'Terrain impact — the islands are not forgiving' };
}
function landingQuality(plane) {
  if (Math.abs(plane.verticalSpeed) < 4 && plane.speed < 80) return 'perfect';
  if (Math.abs(plane.verticalSpeed) < 8) return 'good';
  return 'rough';
}
export function applyDamage(plane, amount, reason) {
  plane.damage = clamp(plane.damage + amount, 0, 100);
  if (plane.damage >= 100) { plane.crashed = true; return { event: 'crashed', reason }; }
  return { event: 'damage', reason };
}
