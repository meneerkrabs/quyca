import { profiles } from './physics.js';

export function engine(ctx) {
  let audio, motor, gain;
  if (!ctx.test && window.AudioContext) addEventListener('pointerdown', () => {
    audio = new AudioContext();
    motor = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    gain = audio.createGain();
    gain.gain.value = 0;
    filter.frequency.value = 230;
    motor.type = 'sawtooth';
    motor.connect(filter).connect(gain).connect(audio.destination);
    motor.start();
    audio.resume();
  }, { once: true });
  return () => {
    if (!audio) return;
    const { vehicle, busy, speed } = ctx.player;
    const active = !busy && vehicle !== 'voet' && profiles[vehicle];
    const rpm = active ? Math.abs(speed) / active.max : 0;
    motor.frequency.setTargetAtTime(32 + rpm * (vehicle === 'motor' ? 155 : 90), audio.currentTime, .07);
    gain.gain.setTargetAtTime(active ? .025 + .04 * ctx.input.throttle : 0, audio.currentTime, .06);
  };
}
