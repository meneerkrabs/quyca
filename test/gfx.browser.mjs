import assert from 'node:assert/strict';
import { open } from './browser.mjs';

for (const method of ['log','gewoon','omgekeerd']) {
  const {page,close,errors} = await open({ mobile:true, query:`test&medir=1&nivel=basico&diepte=${method}` });
  try {
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const depth = await page.evaluate(() => quyca.ctx.gfx.depth);
    assert.equal(depth, method === 'omgekeerd' && !await page.evaluate(() =>
      !!quyca.ctx.renderer.getContext().getExtension('EXT_clip_control')) ? 'log' : method);
    assert.equal(await page.evaluate(() => quyca.ctx.gfx.level), 'basico');
    assert.match(await page.locator('#gfx-meter').innerText(), /p95/);
    await page.locator('#gfx-meter button').last().click();
    await page.evaluate(() => {
      const {ctx,modules} = quyca;
      ctx.renderer.setAnimationLoop(null);
      modules.nature.setTime('fixed', 10);
      window.place = (x,z,yaw) => {
        const pose = {x,z,yaw,vehicle:'golfkar'};
        Object.assign(ctx.player,pose,{speed:0}); ctx.bus.emit('teleport',pose);
        for(let i=0;i<40;i++) quyca.step(1/60);
      };
      place(2021,-4943,0);
    });
    for (const name of ['via','cabina','playa','isla','noche','agua']) {
      if (name === 'agua') {
        await page.keyboard.press('b');
        await page.locator('#water-west').click();
      }
      const result = await page.evaluate(name => {
        const {ctx,modules,step} = quyca, {camera, renderer, player} = ctx;
        if (name === 'cabina' || name === 'playa') {
          dispatchEvent(new KeyboardEvent('keydown',{code:'KeyC'})); step(1/60);
          dispatchEvent(new KeyboardEvent('keyup',{code:'KeyC'})); step(1/60);
        }
        if (name === 'playa') place(1800,-5191,0);
        if (name === 'isla') {
          camera.position.set(1200,4200,900); camera.lookAt(0,0,-1500);
        }
        if (name === 'noche') { modules.nature.setTime('fixed',23); place(2021,-4943,0); }
        if (name === 'agua') {
          modules.water.control.down=true;
          for(let i=0;i<90;i++) step(1/60);
          if (!(player.underwater>0)) throw Error('sin inmersión');
        }
        // Comparar el mismo instante con desplazamiento subpíxel. No avanzar ni olas ni tráfico.
        const gl = renderer.getContext(), w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
        let bits, type;
        const previous = ctx.scene.onBeforeRender;
        ctx.scene.onBeforeRender = () => {
          bits = gl.getParameter(gl.DEPTH_BITS);
          if (gl.getParameter(gl.FRAMEBUFFER_BINDING)) type = gl.getFramebufferAttachmentParameter(
            gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE);
        };
        const capture = () => {
          ctx.draw(); const data=new Uint8Array(w*h*4);
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data); return data;
        };
        const a=capture(); camera.position.x+=.001;
        const b=capture(); camera.position.x-=.001;
        ctx.scene.onBeforeRender = previous;
        if (ctx.gfx.depth === 'omgekeerd' && (bits !== 32 || type !== gl.FLOAT || !camera.reversedDepth))
          throw Error('sin profundidad invertida D32F');
        let changed=0, min=255, max=0;
        for(let i=0;i<a.length;i+=4) {
          if(Math.max(...[0,1,2].map(j=>Math.abs(a[i+j]-b[i+j])))>32) changed++;
          min=Math.min(min,a[i]); max=Math.max(max,a[i]);
        }
        return { fraction:changed/(w*h), range:max-min, near:camera.near, far:camera.far, error:gl.getError() };
      },name);
      console.log(depth,name,result);
      assert.equal(result.error,0);
      assert.ok(result.range>8 && result.fraction<.04);
      if (name==='cabina') assert.equal(result.near,.08);
      if (name==='agua') assert.equal(result.far,150);
      if (name==='via' && depth==='gewoon') assert.equal(result.near,.4);
      if (name==='isla' && depth!=='gewoon') assert.ok(result.fraction < .002);
      await page.screenshot({path:`dist/schermen/gfx-${depth}-${name}.png`});
    }
    assert.deepEqual([...errors,...await page.evaluate(()=>quyca.errors)],[]);
  } finally { await close(); }
}

for (const mobile of [false,true]) {
  const {page,close,errors} = await open({
    mobile, query:'taal=es&regreso=1',
    // Mantener el arranque real; no depender de la cuota o del clima actual de Open-Meteo.
    beforeNavigation: page => page.route(
      /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/,
      route => route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: { current: {
          time: Math.floor(Date.now()/1000), weather_code: 0, cloud_cover: 14,
          precipitation: 0, wind_speed_10m: 4, wind_direction_10m: 70,
        } },
      }),
    ),
  });
  try {
    const panel = page.locator('.game-panel');
    await page.keyboard.press('Escape');
    await panel.getByText('Ajustes',{exact:true}).click({timeout:30000});
    const quality = panel.locator('button',{hasText:'Calidad:'});
    assert.match(await quality.innerText(), /Automático/);
    const before = await page.evaluate(() => {
      const {ctx, modules} = quyca;
      return [ctx.quality, ctx.renderer.getContext().getContextAttributes().antialias,modules.life.snapshot()];
    });
    await quality.click();
    assert.match(await quality.innerText(), /Básico/);
    assert.deepEqual(await page.evaluate(() => {
      const {ctx,modules} = quyca;
      return [ctx.quality,ctx.renderer.getContext().getContextAttributes().antialias,modules.life.snapshot()];
    }), before);
    await panel.getByText('Medir rendimiento').click();
    await page.waitForFunction(()=>document.querySelector('#gfx-meter').innerText.includes('p95 ') &&
      !document.querySelector('#gfx-meter').innerText.includes('p95 n/a'));
    await page.screenshot({path:`dist/schermen/gfx-meter-${mobile?'movil':'desktop'}.png`});
    console.log(await page.locator('#gfx-meter').innerText());
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    await page.getByText('Copiar',{exact:true}).click();
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/p95/);
    await page.reload();
    await page.waitForFunction(()=>window.quyca?.frames>3);
    assert.equal(await page.evaluate(()=>quyca.ctx.gfx.level),'basico');
    await page.waitForFunction(() => quyca.ctx.weather.live === true);
    assert.deepEqual([...errors,...await page.evaluate(()=>quyca.errors)],[]);
  } finally { await close(); }
}
