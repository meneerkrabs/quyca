import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import { servir } from './node.mjs';
test('servicio local, origen y límites',async t=>{
  const origin='http://localhost', srv=await servir({origin,port:0});
  t.after(()=>srv.close());
  const url=`ws://127.0.0.1:${srv.address().port}/mundo`;
  const abrir=(o=origin)=>new WebSocket(url,{origin:o});
  await once(abrir('http://otro'),'error');
  const sano=abrir(); await once(sano,'open');
  const hola=JSON.stringify(['hola','isla','Mar']), pose=JSON.stringify(['p',0,0,0,0,0,'voet']);
  sano.send(hola); sano.send(pose);
  for(const dato of ['{','x'.repeat(4000),'[NaN]','["hora",5]','["p",900,0,0,0,0,"voet"]','["p",0,0,0,0,0,"voet","otro"]',null]) {
    const s=abrir(); await once(s,'open'); s.send(hola); s.send(pose);
    if(dato) s.send(dato); else for(let i=0;i<45;i++) s.send(pose);
    await once(s,'close');
  }
  assert.equal(JSON.parse((await once(sano,'message'))[0])[1],1);
  sano.close();
});
