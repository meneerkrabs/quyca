import assert from 'node:assert/strict';
import { open } from './browser.mjs';

const {page,close,errors}=await open({query:'test&hora=21&nivel=medio'});
try {
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:3});
  const panel=page.locator('.drive-cabina');
  assert.equal(await panel.count(),0);
  await page.evaluate(()=>{
    const {ctx}=quyca;
    if (Math.abs(ctx.clock.hours-21)>.5) throw Error('Hora de inicio incorrecta');
    Object.assign(ctx.player,{mode:'voertuig',vehicle:'auto'});
  });
  await page.keyboard.press('c');
  await panel.waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('quyca.test.vista')),'cabina');
  await page.evaluate(()=>{quyca.ctx.player.vehicle='motor';});
  await panel.waitFor({state:'hidden'});
  await page.evaluate(()=>{quyca.ctx.player.vehicle='taxi';});
  await panel.waitFor({state:'visible'});
  await page.keyboard.press('c');
  await panel.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('quyca.test.vista')),'exterior');
  assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
  assert.deepEqual(errors,[]);
} finally { await close(); }
// Aislar la fachada: ni los peatones ni la cámara cambian la comparación.
const ciudad=await open({query:'test&lugar=bogota&hora=21&nivel=medio',mobile:true});
try {
  const p=ciudad.page;
  const cdp=await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:3});
  await p.waitForFunction(()=>{
    let hay=false;
    quyca.ctx.scene.traverse(m=>{ if(!m.isInstancedMesh && m.geometry?.attributes.surface && m.geometry.attributes.uv) hay=true; });
    return hay;
  });
  const resultado=await p.evaluate(()=>{
    const {ctx:c}=quyca, T=c.THREE, gl=c.renderer;
    gl.setAnimationLoop(null);
    let material;
    c.scene.traverse(m=>{ if(!m.isInstancedMesh && m.geometry?.attributes.surface && m.geometry.attributes.uv) material=m.material; });
    const geo=new T.PlaneGeometry(12,8), uv=geo.attributes.uv;
    for(let i=0;i<4;i++) uv.setXY(i,uv.getX(i)*9,uv.getY(i)*5);
    geo.setAttribute('surface',new T.Uint8BufferAttribute([3,3,3,3],1));
    geo.setAttribute('color',new T.Float32BufferAttribute(new Array(12).fill(.4),3));
    const pared=new T.Mesh(geo,material), escena=new T.Scene();
    escena.add(pared);
    const camara=new T.OrthographicCamera(-6,6,4,-4,.1,20);
    camara.position.z=8;
    const destino=new T.WebGLRenderTarget(180,100);
    function medir(h) {
      c.clock.hours=h;
      quyca.step(0);
      gl.setRenderTarget(destino);
      gl.render(escena,camara);
      const rgba=new Uint8Array(180*100*4);
      gl.readRenderTargetPixels(destino,0,0,180,100,rgba);
      gl.setRenderTarget(null);
      return rgba.filter((v,i)=>i%4===0);
    }
    const noche=medir(21), madrugada=medir(3), dia=medir(12), vuelta=medir(21);
    destino.dispose(); geo.dispose();
    const suma=valores=>valores.reduce((s,n)=>s+n,0);
    return {iguales:noche.every((v,i)=>v===vuelta[i]),noche:suma(noche),madrugada:suma(madrugada),dia:suma(dia)};
  });
  assert.ok(resultado.iguales && resultado.noche>resultado.madrugada && resultado.madrugada>resultado.dia,JSON.stringify(resultado));
  assert.deepEqual(ciudad.errors,[]);
} finally { await ciudad.close(); }
