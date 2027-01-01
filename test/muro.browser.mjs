import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { open } from './browser.mjs';

await mkdir('dist/schermen',{recursive:true});
for(const mobile of [false,true]) {
  const {page,errors,close}=await open({mobile,query:'test&taal=es&manual'});
  try {
    const click=el=>el[mobile?'tap':'click']();
    const boton=name=>click(page.getByRole('button',{name,exact:true}));
    const abrir=async()=>{
      await click(page.locator('.game-menu'));
      await boton('Bogotá · Plaza de Bolívar');
      await page.locator('.plaza-muro').waitFor();
    };
    const estado=()=>page.evaluate(()=>{
      const {clock,player,plaza}=quyca.ctx;
      return [clock.hours,clock.day,player.x,player.z,player.vehicle,plaza.p];
    });
    const foto=async nombre=>{
      await page.evaluate(()=>quyca.ctx.draw());
      await page.screenshot({path:`dist/schermen/muro-${nombre}-${mobile?'movil':'pc'}.png`});
    };
    const guardado=()=>page.evaluate(()=>localStorage.getItem('quyca.muro.v1'));
    const lienzo=page.locator('.muro canvas');
    const aviso=()=>page.locator('.muro output').innerText();
    const pixel=()=>lienzo.evaluate(c=>[...c.getContext('2d').getImageData(225,165,1,1).data]);
    await abrir();
    await foto('entrada');
    assert.ok(await page.evaluate(()=>document.querySelector('.plaza-cerro').getBoundingClientRect().right<document.querySelector('.plaza-muro').getBoundingClientRect().left));
    const antes=await estado();
    if(mobile) await boton('Pintar muro');
    else {
      await page.locator('.plaza-muro').focus();
      await page.keyboard.press('Enter');
      assert.ok(await lienzo.evaluate(c=>c===document.activeElement));
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Space');
      assert.equal((await guardado())[9*32+17],'1');
      await boton('Deshacer');
    }
    const {x,y,width,height}=await lienzo.boundingBox();
    const punto=(a,b)=>[x+(a+.5)*width/32,y+(b+.5)*height/18];
    const sello=(a,b)=>mobile?page.touchscreen.tap(...punto(a,b)):page.mouse.click(...punto(a,b));
    await boton('Amarillo'); await boton('Círculo'); await sello(7,5);
    const sol=await guardado();
    assert.equal(sol[5*32+7],'3');
    assert.deepEqual(await pixel(),[255,186,40,255]);
    await boton('Verde'); await boton('Rombo'); await sello(20,8);
    assert.equal((await guardado())[8*32+20],'4');
    await boton('Deshacer'); assert.equal(await guardado(),sol);
    for(const i of [13,17,21,25]) await sello(i,10);
    await boton('Azul'); await boton('Pincel');
    if(mobile) {
      for(let i=1;i<31;i++) await sello(i,14);
    } else {
      await page.mouse.move(...punto(1,14)); await page.mouse.down();
      await page.mouse.move(...punto(30,14)); await page.mouse.up();
    }
    const final=await guardado();
    assert.equal(final.slice(14*32+1,14*32+31),'1'.repeat(30));
    assert.ok(await page.evaluate(()=>{
      const rect=el=>el.getBoundingClientRect();
      const c=rect(document.querySelector('.muro canvas'));
      return c.left>=0 && c.right<=innerWidth && [...document.querySelectorAll('.muro button')].every(b=>{
        const r=rect(b); return r.height>=44 && r.top>c.bottom && r.bottom<=innerHeight && r.left>=0 && r.right<=innerWidth;
      });
    }));
    await foto('diseno');
    await page.keyboard.down('w');
    await page.evaluate(()=>quyca.step(.1));
    if(mobile) await boton('Volver a la plaza'); else await page.keyboard.press('Escape');
    await page.evaluate(()=>quyca.step(.1));
    await page.keyboard.up('w');
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.plaza-muro')));
    assert.deepEqual(await estado(),antes);
    await page.reload();
    await page.waitForFunction(()=>window.quyca?.frames>2,null,{timeout:90000});
    await abrir(); await boton('Pintar muro');
    assert.deepEqual(await pixel(),[255,186,40,255]);
    for(const aceptar of [false,true]) {
      page.once('dialog',d=>aceptar?d.accept():d.dismiss());
      await boton('Borrar todo');
      assert.equal(await guardado(),aceptar?'0'.repeat(576):final);
    }
    await boton('Deshacer'); assert.equal(await guardado(),final);
    await page.evaluate(()=>{ Storage.prototype.setItem=()=>{throw Error('cuota');}; });
    await sello(2,2);
    assert.match(await aviso(),/No se pudo guardar/);
    assert.equal(await guardado(),final);
    await boton('Volver a la plaza');
    await page.evaluate(()=>{ Storage.prototype.getItem=()=>{throw Error('bloqueado');}; });
    await boton('Pintar muro'); assert.match(await aviso(),/No se pudo leer/);
    await boton('Volver a la plaza');
    assert.deepEqual(errors,[]);
    console.log(mobile?'móvil':'escritorio','muro, foco, persistencia y fallos OK');
  } finally { await close(); }
}
