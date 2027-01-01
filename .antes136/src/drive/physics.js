export const DT = 1 / 120;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const profile = (kmh, power, wheelbase, radius, span) => ({ max: kmh / 3.6, power, wheelbase, radius, span });
export const profiles = {
  golfkar: profile(30, 3.8, 1.68, .81, .62),
  scooter: profile(55, 4.3, 1.24, .4, .58),
  motor: profile(115, 7.5, 1.46, .44, .64),
  auto: profile(105, 5.2, 2.58, 1, 1.12),
  taxi: profile(95, 4.6, 2.48, 1, 1.12),
  suv: profile(110, 4.9, 2.58, 1, 1.06),
  pickup: profile(98, 4.1, 2.72, 1, 1.12),
  'golfkar-lang': profile(26, 3.1, 2.56, .81, 1.08),
  voet: profile(18, 12, 0, .32, 0),
};
const friction = {
  grass: .55, sand: .35, unpaved: .72, dirt: .67, ground: .65, gravel: .7,
  compacted: .8, cobblestone: .76, paving_stones: .9, wood: .8,
};
const approach = (v, target, rate) => v + clamp(target - v, -rate * DT, rate * DT);

// Het midden volgt de raaklijn halverwege beide assen. Positief stuur is rechts.
export function step(p, input, { grade = 0, wet = 0, surface }) {
  const { max, power, wheelbase } = profiles[p.vehicle];
  const { throttle = 0, brake = 0, steer = 0, handbrake, run } = input;
  const drive = throttle - brake;
  let slip = 0;
  if (!wheelbase) {
    p.speed = approach(p.speed, drive * (run ? max : 1.85), power);
    p.yaw -= steer * DT * 2.6;
  } else {
    const grip = (friction[surface] ?? 1) * (1 - .32 * wet);
    const decel = drive * p.speed < 0 ? 10 : power;
    const force = drive * decel * grip - 9.81 * clamp(grade, -.3, .3);
    const resistance = handbrake ? 14 : .38 + (1 - grip) * (.55 + Math.abs(p.speed) * .25);
    const v = approach(p.speed + (handbrake ? 0 : force * DT), 0, resistance);
    p.speed = clamp(v, -4, max);
    const limit = Math.atan(10 * grip * wheelbase / (1 + v * v));
    p.steer = approach(p.steer, steer * Math.min(.58, limit), 2.6);
    slip = Math.atan(.5 * Math.tan(p.steer));
    p.yaw -= DT * 2 * p.speed * Math.sin(slip) / wheelbase;
  }
  p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));
  return { dx: -Math.sin(p.yaw - slip) * p.speed * DT, dz: -Math.cos(p.yaw - slip) * p.speed * DT };
}