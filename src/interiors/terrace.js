import { Group } from 'three';
import { workshop } from './scene.js';

// Al otro lado de la puerta. La mesa se pone al amanecer.
export function terrace(morning) {
  const {box,round,sign,finish}=workshop(new Group());
  const wood='#a65d3c', milk='#ffefd5', teal='#007979';
  box(0,-.08,4,16,.15,9,wood);
  for(let n=-16;n<=16;n++) box(n*.5,0,4,.48,.025,9,'#e1a56f');
  box(0,2,12,42,30,.1,morning?'#7edaf9':'#243867');
  box(0,-3.3,11.8,42,9,.1,morning?'#159ca5':'#0a445f');
  round(-2.2,3.8,11,1.3,1.3,.1,morning?'#ffcd56':milk);
  for(let j=0;j<23;j++) {
    box(Math.sin(j*15)*8,.24+.19*(j%5),11.6,.24+.08*(j%4),.03,.04,milk);
    if(!morning) round(Math.cos(j*7)*9,2+(j%8)*.62,11.6,.06,.06,.06,milk);
  }
  for(const x of [-4,4]) box(x,1.7,4,.18,3.4,.18,teal);
  for(let n=-18;n<=18;n++) box(n*.43,.53,5,.07,1.06,.07,milk);
  box(0,1.08,5,16,.09,.16,teal);
  for(let n=-9;n<=9;n++) round(n*.49,3+.012*n*n,5,.13,.18,.13,'#ffb32a');
  if(morning) {
    box(0,.82,2.9,3.7,.12,1.55,teal);
    for(const x of [-1,0,1]) {
      round(x,.91,2.65,.78,.066,.78,milk);
      round(x,.96,2.65,.46,.066,.33,'#ffffff');
      round(x,1,2.65,.17,.1,.17,'#ffbb16');
      box(x-.25,1.04,3.19,.25,.32,.25,'#f67954');
      box(x-.25,1.21,3.19,.22,.02,.22,'#45211b');
    }
    sign('Café de la casa',0,2.35,4.92,2.13,.46,teal,milk,Math.PI);
  }
  return finish();
}
