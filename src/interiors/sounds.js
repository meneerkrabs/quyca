// Efectos originales: pulsos, aire filtrado y fricción, sin muestras externas.
function render(ac,kind,humor) {
  const rate=ac.sampleRate, buffer=ac.createBuffer(1,Math.ceil(rate*3.8),rate);
  const samples=buffer.getChannelData(0);
  let bits=42;
  function burst(at,length,hz,end,air,level) {
    let phase=0,low=0;
    for(let i=0;i<length*rate;i++) {
      const u=i/(length*rate);
      bits=(Math.imul(bits,1664525)+0x3c6ef35f)>>>0;
      low+=.35*(bits/2147483648-1-low);
      phase+=2*Math.PI*(hz+(end-hz)*u)/rate;
      const voice=Math.sin(phase)+.27*Math.sin(phase*2);
      samples[Math.floor(at*rate)+i]+=level*Math.sin(Math.PI*u)**.6*((1-air)*voice+air*low);
    }
  }
  function knock(t) {
    burst(t,.23,142,40,.35,.64);
    burst(t,.065,680,200,.81,.45);
  }
  switch(kind) {
    case 'snore':
      for(const t of [0,.9,2.7]) {
        burst(t,.69,77,125,.52,t>2?.62:.31);
        burst(t+.45,.37,172,49,.86,.28);
      }
      break;
    case 'keys':
      for(let j=0;j<7;j++) burst(j*.12,.16,2200+j%3*420,1950,.18,.16);
      knock(1); knock(1.3); burst(1.7,1.3,210,125,.87,.49); break;
    case 'bags':
      for(let j=0;j<65;j++) burst(j*.051,.015+j%4*.019,0,0,1,.15+j%3*.13);
      break;
    case 'slam': knock(0); burst(.6,.65,492,249,.12,.19); knock(1.8); break;
    case 'bunk':
      for(const t of (humor?[0,.54,1.08]:[0])) burst(t,.39,290,630,.29,.26);
      if(humor) {
        burst(.3,1.24,0,0,1,.35);
        burst(1.7,.48,278,179,.32,.49);
      }
      break;
    case 'party':
      for(let j=0;j<6;j++) {
        burst(j*.47,.39,258,172,.19,.24);
        burst(j*.47+.14,.29,166,292,.2,.17);
      }
      break;
    case 'alarm': for(let j=0;j<4;j++) burst(j*.24,.13,946,946,0,.19); break;
    case 'talk': for(let j=0;j<9;j++) burst(j*.24,.21,105+j%3*52,99,.38,.28); break;
    case 'noise': knock(0); knock(.25); knock(.5); break;
  }
  return buffer;
}

export function sounds(ac,started) {
  const filter=ac.createBiquadFilter(), volume=ac.createGain(), active=new Set();
  filter.type='lowpass'; filter.connect(volume); volume.connect(ac.destination);
  function adjust(r,enabled=true) {
    filter.frequency.value=r.plugs?580:r.pillow?1300:16000;
    volume.gain.value=!enabled?0:r.terrace?.045:r.plugs?.16:r.pillow?.34:.78;
  }
  function stop() {
    for(const node of active) { node.stop(); node.disconnect(); node.panner.disconnect(); }
    active.clear();
  }
  function listen(camera) {
    const {position:p,rotation:{y:yaw,x:pitch}}=camera;
    const l=ac.listener;
    l.setPosition(p.x,p.y,p.z);
    l.setOrientation(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch),0,1,0);
  }
  function play({id,source,kind},camera,humor) {
    listen(camera);
    const node=ac.createBufferSource(), pan=ac.createPanner();
    pan.panningModel='HRTF'; pan.refDistance=2.8; pan.setPosition(...source);
    node.buffer=render(ac,kind,humor);
    node.connect(pan); pan.connect(filter);
    node.panner=pan;
    node.onended=()=>{active.delete(node);node.disconnect();pan.disconnect();};
    active.add(node);
    const time=ac.currentTime;
    node.start(time);
    started?.({id,kind,time,output:volume});
  }
  return {adjust,listen,play,stop,close(){stop();filter.disconnect();volume.disconnect();ac.close();}};
}
