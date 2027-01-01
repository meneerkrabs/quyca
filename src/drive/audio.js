import { profiles } from './physics.js';
import { radios } from '../life/radios.js';

export function engine(ctx) {
  let audio, motor, gain, music;
  // El menú puede pausar drive.update antes de que termine el último pulso.
  ctx.bus.on('street:mute',()=>music?.([],0));
  ctx.bus.on('street:bump',amp=>{
    if(!audio || ctx.soundOn?.()===false) return;
    const t=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();
    o.frequency.setValueAtTime(165,t);
    o.frequency.exponentialRampToValueAtTime(43,t+.13);
    g.gain.setValueAtTime(amp,t);
    g.gain.exponentialRampToValueAtTime(.0001,t+.16);
    o.connect(g).connect(audio.destination); o.start(); o.stop(t+.17);
  });
  let last=-Infinity;
  ctx.bus.on('traffic:horn', () => {
    if (!audio || ctx.soundOn?.()===false || audio.currentTime-last<5) return;
    last=audio.currentTime;
    const tone=audio.createOscillator(), volume=audio.createGain();
    tone.frequency.value=415;
    tone.type='triangle';
    volume.gain.setValueAtTime(.035,last);
    volume.gain.exponentialRampToValueAtTime(.0001,last+.18);
    tone.connect(volume).connect(audio.destination);
    tone.start(); tone.stop(last+.2);
  });
  if (!ctx.test && window.AudioContext) addEventListener('pointerdown', () => {
    audio = new AudioContext();
    music = radios(audio);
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
    const volume=busy||ctx.soundOn?.()===false?0:(ctx.houseVolume??.5);
    music(volume?ctx.life?.sources?.()??[]:[],volume);
    const active = !busy && vehicle !== 'voet' && profiles[vehicle];
    const rpm = active ? Math.abs(speed) / active.max : 0;
    motor.frequency.setTargetAtTime(32 + rpm * (vehicle === 'motor' ? 155 : 90), audio.currentTime, .07);
    gain.gain.setTargetAtTime(active ? .025 + .04 * ctx.input.throttle : 0, audio.currentTime, .06);
  };
}