import { Group } from 'three';
import { bunks } from './dormitory.js';
import { dorm } from './stay.js';
import { workshop } from './scene.js';

export function lodging(h, privateRoom) {
  const {box,round,sign,finish} = workshop(new Group());
  const posada = h.tipo === 'posada', hostel = h.tipo === 'hostal';
  const wood = posada?'#a34e28':hostel?'#314653':'#663e2c';
  const accent = posada?'#ffb13c':hostel?'#f66b42':'#cea557';
  const wall = posada?'#ffdda1':hostel?'#d5efe4':'#fff3e1';
  const dark = h.color, linen = '#fffdf3';
  const tile = posada?'#d08750':hostel?'#a8bab9':'#e4d3ba';
  box(0,-.06,-3,7,.1,6,wood);
  for(let i=0;i<14;i++) for(let j=0;j<6;j++)
    box(i*.5-3.25,-.025,-j-.5,.493,.05,.993,tile);
  box(0,3.22,-3,7,.1,6,wall);
  for(const side of [-1,1]) {
    for(const [y,height,c] of [[.45,.9,dark],[.94,.08,accent],[2.08,2.2,wall]]) {
      box(side*3.55,y,-3,.1,height,6,c);
      box(0,y,side<0?-6.05:.05,7,height,.1,c);
    }
    for(let i=0;i<4;i++) box(side*1.7,3.11,-.7-i*1.5,3.5,.12,.13,posada?wood:linen);
    box(side*2.25,1.8,-5.94,1.92,1.85,.1,wood);
    box(side*2.25,1.8,-5.87,1.78,1.7,.06,'#96deed');
    box(side*2.25,1.31,-5.82,1.78,.71,.06,'#169eaf');
    for(let i=0;i<6;i++) box(side*(1.54+i*.28),1.14+(i%3)*.15,-5.78,.21,.027,.04,linen);
    box(side*2.25,1.8,-5.74,.06,1.77,.06,wood);
    for(const dx of [-1,1]) box(side*2.25+dx*.85,1.72,-5.67,.23,2.1,.12,dark);
    box(side*1.25,2.98,-3,.04,.46,.04,wood);
    round(side*1.25,2.73,-3,.49,.28,.49,accent);
    round(side*1.25,2.63,-3,.29,.16,.29,linen);
  }
  box(0,1.14,-.06,1.5,2.28,.12,wood);
  sign(privateRoom?'RECEPCIÓN':'SALIDA',0,2.5,-.14,1.55,.35,dark,linen,Math.PI);
  box(0,.008,-2.55,2.8,.015,3.5,dark);
  for (const s of [-1,1]) for(let k=0;k<3;k++) box(s*(1.2+k*.07),.02,-2.55,.03,.01,3.5,accent);
  function plant(x,z) {
    box(x,.26,z,.48,.52,.48,wood);
    for(let k=0;k<9;k++) round(x+.23*Math.sin(k*2),.75+.06*k,z+.21*Math.cos(k*2),.22,.64,.25,k%2?'#378657':'#79b35c');
  }
  function table(x,z,w) {
    box(x,.79,z,w,.09,.76,wood);
    for(const i of [-1,1]) for(const j of [-1,1]) box(x+i*(w/2-.09),.38,z+j*.29,.09,.76,.09,wood);
  }
  function lockers() {
    for(let i=0;i<3;i++) {
      const x = 1.83+i*.55;
      box(x,1,-4.79,.53,2,.65,i%2?accent:dark);
      for(let j=0;j<3;j++) box(x,1.6+j*.065,-4.45,.29,.025,.03,wood);
      sign('B'+(6+i),x,1.31,-4.44,.34,.21,linen,wood);
      box(x-.15,.98,-4.42,.08,.18,.1,wood);
    }
  }
  if (!privateRoom) {
    sign(h.nombre,0,2.82,-5.42,3.8,.54,dark);
    sign('RECEPCIÓN',0,.64,-3.33,1.92,.39,dark);
    box(0,.5,-3.8,2.55,1,.85,wood);
    box(0,1.04,-3.8,2.72,.1,.95,posada?accent:linen);
    for(let i=0;i<20;i++) box(-1.18+i*.125,.47,-3.36,.045,.92,.025,accent);
    if(posada) {
      box(.8,1.31,-3.76,.18,.45,.18,dark);
      box(.8,1.57,-3.76,.15,.07,.15,linen);
      box(.48,1.17,-3.65,.14,.16,.14,linen);
      box(0,1.84,-5.87,1.73,1.15,.19,wood);
      for(let i=0;i<5;i++) for(let j=0;j<2;j++) {
        round(-.62+i*.31,1.64+j*.49,-5.73,.14,.14,.08,accent);
        box(-.62+i*.31,1.51+j*.49,-5.73,.055,.19,.05,accent);
      }
    } else {
      box(.78,1.39,-3.85,.68,.42,.08,'#28323b');
      box(.78,1.18,-3.85,.09,.22,.08,wood);
      round(-.94,1.15,-3.7,.25,.17,.25,accent);
      sign(h===dorm?'Dormitorio · Solo adultos':hostel?'Playa · Spratt Bight →':'Desayuno hasta las 9:30',0,2.18,-5.72,2.22,.33,linen,dark);
    }
    if(hostel) lockers(); else plant(2.29,-4.3);
    if(posada || hostel) {
      table(-2.39,-4,1.66);
      for(let i=0;i<4;i++) round(-2.94+i*.34,.9,-4,.29,.14,.29,i%2?accent:dark);
      box(-2.36,.38,-3.23,1.65,.13,.38,wood);
    } else plant(-2.29,-4.3);
  } else {
    const bed = (x,y,w) => {
      box(x,y,-4.37,w,.17,2.32,wood);
      box(x,y+.17,-4.37,w-.03,.21,2.27,linen);
      box(x,y+.28,-4.02,w,.11,1.55,dark);
      for(let j=0;j<3;j++) box(x,y+.34,-3.5-j*.1,w,.02,.05,accent);
      for(const side of [-1,1]) round(x+side*w*.23,y+.36,-5.17,w*.45,.24,.47,linen);
    };
    if(hostel) {
      for(const x of (h===dorm?bunks.map(([x])=>x):[0,-2.12])) {
        for(const y of [.32,1.61]) bed(x,y,1.21);
        for(const s of [-1,1]) for(const z of [-5.49,-3.25]) box(x+s*.6,1.11,z,.09,2.22,.09,wood);
        for(let j=0;j<6;j++) box(x+.4,.19+j*.28,-3.14,.41,.055,.07,wood);
        box(x+.19,.88,-3.14,.06,1.76,.07,wood);
      }
      if(h!==dorm) lockers();
      else for(const [x,letter,c] of bunks) {
        for(const y of [.32,1.61]) {
          sign(letter+(y<1?'1':'2'),x-.19,y,-3.18,.61,.34,c);
          box(x,y+.35,-4.13,1.18,.06,.62,c);
        }
      }
    } else {
      box(0,.73,-5.59,2.52,1.46,.16,wood);
      if (!posada) {
        for (let j=0;j<9;j++) box((j-4)*.27,1.24,-5.47,.25,1.25,.14,dark);
        box(0,1.92,-5.47,2.47,.055,.14,accent);
      }
      bed(0,.34,2.25);
      for(const side of [-1,1]) {
        const x=side*1.66;
        box(x,.32,-5,.72,.64,.74,wood);
        box(x,.87,-5,.08,.5,.08,accent);
        round(x,1.18,-5,.49,.48,.49,linen);
      }
      plant(-2.75,-4.65);
      if (!posada) plant(2.75,-4.65);
      if(posada) {
        box(2.41,2.14,-3.75,1.9,.025,.035,wood);
        for(let k=0;k<3;k++) box(1.88+k*.53,1.69,-3.75,.44,.91,.04,[dark,accent,'#24a69e'][k]);
      }
    }
    if(h!==dorm) sign((hostel?'Cama ':'Habitación ')+h.unit,0,2.47,-5.77,1.83,.41,dark);
  }
  return finish();
}
