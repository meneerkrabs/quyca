import test from 'node:test';
import assert from 'node:assert/strict';
import { plaza } from '../src/net/plaza.js';

// El relé simulado solo presenta extremos de la misma sala. Las decisiones,
// cadencias y el traspaso de sala son los del módulo de producción.
test('200 clientes: aforo, cruce en pareja, salida, reunión y abuso',async()=>{
  let t=0;
  const salas=new Map();
  function entrada(id) {
    const ctx={test:true,world:{},net:{},visitantes:new Map(),
      player:{x:Math.floor(id/50)*800,z:0,y:0,yaw:0,speed:0,mode:'voet'}};
    function unir(config,key) {
      assert.match(config.appId,/lab/);
      if(!salas.has(key)) salas.set(key,new Map());
      const sala=salas.get(key), meta={userId:id,peerId:id};
      const canal={onReceive:f=>canal.acepta=f,onMessage:f=>canal.recibe=f,
        async send(raw,{target}) {
          const otro=sala.get(target)?.canal;
          if(otro?.acepta({...meta,kind:'message',byteLength:raw.length})) otro.recibe(raw,meta);
        }};
      const room={meta,canal,makeAction:()=>canal,onPeerJoin:f=>room.alta=f,onPeerLeave:f=>room.baja=f,
        onError:f=>room.error=f,getPeers:()=>({}),async leave(){
          if(sala.delete(id)) for(const otro of sala.values()) otro.baja(meta);
        }};
      queueMicrotask(()=>{
        if(sala.size>=config.maxUsers) return room.error({code:'room-full'});
        for(const otro of sala.values()) {otro.alta(meta);room.alta(otro.meta)}
        sala.set(id,room);
      });
      return room;
    }
    const bloqueados=new Set();
    const red=plaza(ctx,'Sol',bloqueados,()=>{},{unir,ahora:()=>t,limite:20});
    return {red,ctx,bloqueados};
  }
  const grupo=Array.from({length:200},(_,i)=>entrada(String(i)));
  async function paso(n) {
    while(n--) {
      for(const {red} of grupo) red.update();
      await Promise.resolve(); t+=500;
      for(const {ctx} of grupo) assert.ok(ctx.visitantes.size<=20);
    }
  }
  await paso(34);
  assert.ok(grupo.every(g=>g.ctx.visitantes.size>0));
  assert.ok(salas.get('0:0/3')?.size);
  const pareja=grupo.slice(44,46);
  for(let i=0;i<26;i++) {
    for(const g of pareja) g.ctx.player.x+=20;
    await paso(1);
    assert.ok(pareja[0].ctx.visitantes.has('45'),'no perder al compañero al cruzar');
  }
  for(const g of grupo.splice(0,44).concat(grupo.splice(4))) await g.red.leave();
  await paso(135);
  for(const {ctx} of grupo) assert.equal(ctx.visitantes.size,3);
  const canal=salas.get('todos').get('44').canal;
  const datos={userId:'45',peerId:'45',kind:'message',byteLength:257};
  assert.equal(canal.acepta(datos),false);
  assert.ok(grupo[0].bloqueados.has('45'));
  for(let i=0;i<25;i++) canal.acepta({...datos,userId:'46',peerId:'46',byteLength:50});
  assert.ok(grupo[0].bloqueados.has('46'));
  await paso(2);assert.equal(grupo[0].ctx.visitantes.size,1);
  const sala=salas.get('todos').get('44');
  let aceptados=0;
  for(let i=0;i<200;i++) {
    const meta={userId:'nuevo'+i,peerId:'nuevo'+i};
    sala.alta(meta);
    if(canal.acepta({...meta,kind:'message',byteLength:50})) aceptados++;
    sala.baja(meta);
  }
  assert.ok(aceptados<=20,'limitar la rotación de identidades');
  assert.ok(canal.acepta({userId:'47',peerId:'47',kind:'message',byteLength:50}));
});
