import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&taal=es&net=1'});
  try {
    page.setDefaultTimeout(8000);
    const click=async name=>{
      const b=page.getByRole('button',{name,exact:true});
      await (mobile?b.tap():b.click());
    };
    const foto=async escena=>{
      assert.ok(await page.evaluate(()=>{
        const [h,f]=['header','footer'].map(s=>document.querySelector('.cable '+s).getBoundingClientRect());
        return h.bottom<innerHeight/2-100 && f.top>innerHeight/2+90 && f.left>=0 && f.right<=innerWidth;
      }));
      await page.screenshot({path:`dist/schermen/cable-${escena}-${mobile?'movil':'pc'}.png`});
    };
    // Al arrancar con renderizado por software el primer clic puede tardar
    // más de 8 s aun con el botón visible. Mantener el límite corto en la cabina.
    const menu=page.locator('.game-menu');
    await (mobile?menu.tap({timeout:30000}):menu.click({timeout:30000}));
    await page.getByText(/TransMiCable: baja primero del vehículo/).waitFor({state:'visible'});
    assert.equal(await page.getByText('Bogotá · TransMiCable',{exact:true}).count(),0);
    await page.keyboard.press('Escape');
    const pos=await page.evaluate(()=>{
      const {ctx}=quyca;
      ctx.bus.emit('vehicle',{vehicle:'voet'});
      ctx.bus.emit('transmilenio:anden',{portal:'Tunal'});
      return [ctx.player.x,ctx.player.z];
    });
    const entrada=page.getByRole('button',{name:'Bogotá · TransMiCable',exact:true});
    await (mobile?entrada.tap({timeout:30000}):entrada.click({timeout:30000}));
    await click('Caminar al andén');
    await foto('tunal');
    const estaciones=['Tunal','Juan Pablo II','Manitas','Mirador del Paraíso'];
    for(const i of [1,2,3,2,1,0]) {
      await click('Subir · '+estaciones[i]);
      await click('Partir');
      await page.keyboard.press('Escape');
      assert.ok(await page.evaluate(()=>quyca.ctx.cable && document.querySelector('.cable').open));
      await page.evaluate(()=>quyca.step(3));
      if(i===1) await foto('viaje');
      await page.evaluate(()=>quyca.step(6));
      assert.equal(await page.locator('.cable span').innerText(),estaciones[i]);
      if(i===3) {
        await click('Visitar el barrio');await click('Tienda');await foto('tienda');
        await click('Cancha');assert.match(await page.locator('.cable output').innerText(),/Dani/);
        await click('Volver al andén');
      }
    }
    await click('Volver a la isla');
    assert.deepEqual(await page.evaluate(()=>[quyca.ctx.player.x,quyca.ctx.player.z]),pos);
    assert.ok(await page.evaluate(()=>!quyca.ctx.player.busy && !quyca.ctx.cable && document.activeElement.matches('.game-menu')));
    assert.deepEqual(await page.evaluate(()=>quyca.errors),[]);
    assert.deepEqual(errors,[]);
    console.log('TransMiCable ida y vuelta',mobile?'móvil':'escritorio');
  } finally {await close();}
}
