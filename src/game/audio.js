// Alleen na een bewuste keuze. De twee fictieve opnamen delen drie rolgeluiden.
export function sound(ctx) {
  let ac,
    beat,
    audio,
    url,
    enabled = true;
  function stop() {
    clearInterval(beat);
    audio?.pause();
    audio = null;
    if (url) URL.revokeObjectURL(url);
    url = null;
    ac?.close();
    ac = null;
  }
  function tone(hz, delay, length, volume = 0.055) {
    const o = ac.createOscillator(),
      g = ac.createGain(),
      at = ac.currentTime + delay;
    o.type = 'triangle';
    o.frequency.value = hz;
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(ac.destination);
    o.start(at);
    o.stop(at + length);
  }
  function start() {
    if (ctx.test || !enabled) return false;
    stop();
    ac = new AudioContext();
    ac.resume();
    return true;
  }
  return {
    stop,
    get enabled() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      stop();
    },
    async file(file) {
      if (ctx.test || !enabled) return;
      stop();
      audio = new Audio((url = URL.createObjectURL(file)));
      await audio.play();
    },
    belt(shift) {
      if (!start()) return;
      tone(shift ? 148 : 197, 0, 1.8, 0.035);
      for (const t of [0.48, 0.8, 1.32]) {
        tone(78, t + shift * 0.04, 0.18, 0.16);
        tone(927, t + shift * 0.04, 0.11);
      }
    },
    island() {
      if (!start()) return;
      let bar = 0;
      function play() {
        const root = [110, 146.83, 130.81, 98][bar++ % 4];
        for (let i = 0; i < 4; i++) {
          const t = i * 0.68;
          tone(65, t, 0.14, 0.09);
          tone(i === 2 ? root * 1.5 : root, t, 0.46, 0.085);
          for (const f of [2, 2.5, 3]) tone(root * f, t + 0.34, 0.16, 0.026);
          if (Math.random() < 0.65) tone(root * [4, 5, 6, 7.5][Math.floor(Math.random() * 4)], t + 0.51, 0.3, 0.035);
        }
      }
      play();
      beat = setInterval(play, 2720);
    },
  };
}
