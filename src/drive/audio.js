import { profiles } from './physics.js';

export function engine(ctx) {
  let audio, motor, gain;
  let ultimoAviso=-Infinity;
  ctx.bus.on('traffic:horn', ({x,z,kind,toque}={}) => {
    if (!audio || ctx.soundOn?.()===false) return;
    const p=ctx.player;
    if(!Number.isFinite(x) || !Number.isFinite(z)) {
      if(audio.currentTime-ultimoAviso<5) return;
      x=p.x; z=p.z;
    }
    ultimoAviso=audio.currentTime;
    const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
    const pan=audio.createStereoPanner();
    pan.pan.value=(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))/Math.max(1,d);
    pan.connect(audio.destination);
    const hz=({bus:220,motor:530,scooter:610,taxi:455,golfkar:490,'golfkar-lang':470,pickup:355,suv:335})[kind]??390;
    for(const delay of toque==='doble'?[0,.18]:[0]) {
      const at=audio.currentTime+delay, fin=at+(toque==='largo'?.52:.12);
      const tone=audio.createOscillator(), volume=audio.createGain();
      tone.frequency.value=hz; tone.type='triangle';
      volume.gain.setValueAtTime(.046/(1+d*.09),at);
      volume.gain.setTargetAtTime(.0001,fin,.018);
      tone.connect(volume).connect(pan);
      tone.start(at); tone.stop(fin+.09);
    }
  });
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
    const active = !ctx.motor?.apagado && !(ctx.motor?.vacio && ctx.motor.propio(ctx.drive.source)) && !busy && vehicle !== 'voet' && profiles[vehicle];
    const rpm = active ? Math.abs(speed) / active.max : 0;
    motor.frequency.setTargetAtTime(32 + rpm * (vehicle === 'motor' ? 155 : 90), audio.currentTime, .07);
    gain.gain.setTargetAtTime(active ? .025 + .04 * ctx.input.throttle : 0, audio.currentTime, .06);
  };
}