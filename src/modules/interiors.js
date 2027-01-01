import { bedroom } from '../interiors/bedroom.js';
import { hasBreakfast } from '../interiors/dormitory.js';
import { dorm, hotels, book, expired, validStay } from '../interiors/stay.js';
import { lodging } from '../interiors/lodging.js';
import { rest } from '../interiors/rest.js';
import { people } from '../models/people.js';
import { shops, restaurant, products, hours, openAt, clear, total, checkout, edible, consume } from '../interiors/rules.js';
import { facade, room, dispose } from '../interiors/scene.js';

import { comedor } from '../interiors/comedor.js';
import { plaza, counter, choice, mapText, serve, visitorsAt } from '../interiors/plaza.js';
const places = [...shops,...hotels,dorm,restaurant,plaza].filter(Boolean);
const money = n => '$' + n.toLocaleString('es-CO');
const distance = (p,x,z) => Math.hypot(p.x-x,p.z-z);

export function create(ctx) {
  const { THREE:T, player, input, drive, clock, bus, t } = ctx;
  const night = rest(ctx);
  const drawOutside = ctx.draw;
  const visitors = new Map();
  const coarse = matchMedia('(pointer:coarse)');
  let active, lastSent = 0, release = false;
  for (const shop of places) ctx.scene.add(facade(shop,drive.space));

  const style = document.createElement('style');
  style.textContent = `
    #hud:has(.interiors-hud:not([hidden])) :is(.game-chart,.game-task,.game-address,.game-stats,.game-context,.drive-extra,.game-car){display:none}
    #hud:has(.interiors-hud:not([hidden])) .drive-pad{display:flex}
    #hud:has(.interiors-hud:not([hidden])) .game-toast:not(:has(output:empty)){top:auto;bottom:212px;max-width:75vw}
    .interiors-night{position:absolute;top:30%;left:50%;transform:translateX(-50%);width:max-content;max-width:95vw;background:#102e37ed;color:white;padding:10px;border-radius:16px;z-index:5;font:600 13px system-ui}
    .interiors-night button{margin-left:6px;padding:12px 9px;background:#ffd361;border:none;border-radius:10px;color:#11373c}
    .interiors-info,.interiors-act,.interiors-use,.interiors-back{position:absolute;color:white;background:#102e37ed;
      font:600 14px system-ui;border:0;border-radius:16px;padding:11px 16px;line-height:1.45}
    .interiors-info{top:14px;left:14px;white-space:pre-line;border-left:4px solid #ffd361;max-width:48vw}
    .interiors-act{bottom:138px;left:50%;transform:translateX(-50%);background:#ffd361;color:#11373c;width:max-content;max-width:90vw}
    .interiors-use,.interiors-back{left:14px;top:108px;background:#136855}
    .interiors-back{background:#613a33;top:136px}
    .interiors-plaza .interiors-info{font-size:12px;line-height:1.35;padding:9px;white-space:pre-line}
    .interiors-stop{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    .interiors-plaza .interiors-use{top:auto;bottom:140px;left:14px;min-height:44px}
    .interiors-plaza .interiors-act{bottom:196px;min-height:44px;max-width:92vw}
    #hud:has(.interiors-plaza:not([hidden])) .game-toast:not(:has(output:empty)){bottom:275px}
    #hud:has(.game-panel:not([hidden]),.net-panel>div:not([hidden])) .interiors-hud{display:none}
    @media(pointer:coarse){.interiors-act{bottom:154px}.interiors-info{font-size:12px}}
  `;
  ctx.hud.append(style);
  const hud = document.createElement('div');
  hud.className = 'interiors-hud';
  hud.hidden = true;
  ctx.hud.append(hud);
  const bedroomUI = bedroom(ctx,hud,night.propose);
  const dining=comedor(ctx,hud,exit);
  function element(name,click) {
    const el = document.createElement(click ? 'button':'div');
    el.className = 'interiors-'+name;
    if (click) el.onclick = click;
    hud.append(el);
    return el;
  }
  const info = element('info'), act = element('act',action), use = element('use',secondary), back = element('back',secondary);
  const stop=element('stop');
  stop.setAttribute('role','status');
  stop.setAttribute('aria-live','polite');
  stop.setAttribute('aria-atomic','true');
  const item = () => edible(ctx.inventory.items);
  const eat = id => ctx.inventory.change(s => consume(s,id),'Consumo');
  const notify = text => bus.emit('notify',{text});
  function near() {
    if (player.busy || player.passenger || player.mode !== 'voet' || ctx.paused || ctx.netOpen) return;
    return places.find(({puerta:[x,z,yaw]}) => distance(player,x,z)<2.35 &&
      (player.x-x)*Math.sin(yaw)+(player.z-z)*Math.cos(yaw)>0);
  }
  function label() {
    const shop = near();
    if (!shop) return '';
    return openAt(shop,clock) ? t('Naar binnen','Entrar')+' · '+shop.nombre :
      t('Gesloten','Cerrado')+' · '+hours(shop,clock).join(':00 - ')+':00';
  }
  function enter() {
    const shop = near();
    if (!shop) return;
    if (!openAt(shop,clock)) return notify(label());
    if (shop===dorm) bus.emit('interiors:dorm');
    show(shop,false);
  }
  function show(shop,privateRoom) {
    dining.close();
    bedroomUI.close(false);
    if (active) {
      dispose(active.scene);
      active.scene.clear();
    }
    if (privateRoom) ctx.net.send('interior',null);
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(68,1,.045,32);
    const light = new T.DirectionalLight(0xfff4de,1.65);
    light.position.set(3,6,4);
    const sky = new T.HemisphereLight(0xfffaff,0xffdfbf,1.95);
    scene.add(shop.lodging ? lodging(shop,privateRoom) : room(shop), light, sky);
    if (shop.dining) {bus.emit('interiors:mesa');dining.open(scene);}
    const visit = active = { shop,scene,camera,light,sky,privateRoom,x:0,z:-.65,yaw:0,pitch:-.095,basket:[],token:null };
    if (!privateRoom) people({scene,camera,quality:ctx.quality,gfx:ctx.gfx},23).then(crowd => {
      if (active === visit) visit.crowd = crowd;
      else dispose(scene);
    });
    player.busy = 'interior';
    player.speed = 0;
    ctx.draw = () => {
      if (!ctx.renderer.info.autoReset) ctx.renderer.info.reset();
      ctx.renderer.render(scene,camera);
    };
    hud.hidden = false;
    hud.classList.toggle('interiors-plaza',!!shop.locales);
    stop.hidden=!shop.locales;
    lastSent = 0;
    frame(0);
    if (shop.locales) use.focus({preventScroll:true});
  }
  function exit() {
    dining.close();
    bedroomUI.close(false);
    if (active.privateRoom) {
      show(active.shop,false);
      release = true;
      return;
    }
    const {scene,shop} = active;
    const [x,z,yaw] = shop.puerta;
    active = null;
    hud.hidden = true;
    ctx.draw = drawOutside;
    dispose(scene);
    scene.clear();
    player.busy = false;
    bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw:yaw+Math.PI});
    ctx.net.send('interior',null);
    release = true;
    if (shop.locales) {
      stop.textContent='';
      notify('');
      ctx.hud.querySelector('.game-menu')?.focus({preventScroll:true});
    }
  }

  // La posición pública queda en la puerta. Nunca se recibe dinero ni inventario por la red.
  bus.on('net:msg',({from,type,data}) => {
    if (type !== 'interior' || !ctx.peers.has(from)) return;
    if (!data) return visitors.delete(from);
    const [id,x,z,yaw] = Array.isArray(data) ? data : [];
    const shop = places.find(s => s.id === id);
    if (!shop || shop===dorm || ![x,z,yaw].every(Number.isFinite) || Math.abs(yaw)>7 || !clear(shop,x,z)) return;
    visitors.set(from,{shop,x,z,yaw,time:performance.now()});
  });
  function frame(dt) {
    const {camera,shop,x,z,yaw,pitch,crowd,basket} = active;
    if (camera.aspect !== ctx.camera.aspect) {
      camera.aspect = ctx.camera.aspect;
      camera.fov = camera.aspect < 1 ? 104 : 73;
      camera.updateProjectionMatrix();
    }
    camera.position.set(x,1.58,z);
    camera.rotation.set(pitch,yaw,0,'YXZ');
    if (active.seated) {
      camera.position.set(shop.mesa.x-1.02,1.22,shop.mesa.z);
      camera.lookAt(shop.mesa.x+.69,1.13,shop.mesa.z);
    }
    if (shop.dining) {
      camera.position.set(0,2.25,-.36);
      camera.lookAt(0,.82,-4.25);
      dining.draw(crowd);
    }
    if (shop!==dorm && !active.privateRoom && ctx.peers.size && performance.now()-lastSent >= 110) {
      lastSent = performance.now();
      ctx.net.send('interior',[shop.id,x,z,yaw]);
    }
    if (crowd) {
      if (shop.locales) visitorsAt(active,crowd,ctx.quality==='laag',dt);
      else {
        const [u,v] = shop.caja;
        const look = shop.tipo==='hostal'?8:shop.tipo==='hotel'?12:4;
        crowd.add({x:u,y:0,z:v-1,look,id:'caja'});
        shop.clientes.forEach(([x,z,yaw],i) => crowd.add({x,y:0,z,yaw,look:i+6,id:'fila'+i}));
      }
      const eye=active.seated?camera.position:active;
      for (const [id,p] of visitors) if (p.shop === shop && distance(p,eye.x,eye.z)>.42) {
        const look = Array.from(id).reduce((v,c) => (v*33+c.charCodeAt(0))%997,0);
        crowd.add({id,look,x:p.x,y:0,z:p.z,yaw:p.yaw+Math.PI,shirt:ctx.peers.get(id)?.color});
      }
      crowd.flush(dt);
    }
    // Mantener el botón de origen disponible para devolverle el foco al cerrar.
    if (!bedroomUI.active && !shop.dining) display(shop,basket);
  }
  function hasKey(shop) { return validStay(ctx.inventory.stay,shop,clock); }
  function deadline(day) { return t('Dag ','Día ')+day+' · 11:00'; }
  function desk() { return !active.privateRoom && Math.abs(active.x)<1.45 && active.z< -2; }
  function summary(shop) {
    const key = hasKey(shop);
    const unit = shop.tipo==='hostal'?t('Bed','Cama'):t('Kamer','Habitación');
    return shop.nombre+' · '+money(ctx.inventory.cash)+'\n'+
      (key ? t('Sleutel','Llave')+' · '+unit+' '+shop.unit : t('Spelprijs','Precio de juego')+' '+money(shop.price))+
      '\n'+t('Tot ','Hasta ')+deadline(key?ctx.inventory.stay.until:clock.day+1);
  }
  function display(shop,basket) {
    const {inventory} = ctx;
    const text = shop.locales ? mapText(shop,active.z) : shop.lodging ? summary(shop) : shop.nombre+' · '+money(inventory.cash)+'\n'+t('Mandje','Canasta')+' '+basket.length+' · '+money(total(basket))+
      '\n'+(openAt(shop,clock) ? t('Spelprijzen','Precios de juego') : t('Gesloten · uitgang vrij','Cerrado · salida libre'));
    if (info.textContent !== text) info.textContent = text;
    const option = target();
    if (shop.locales && !option && document.activeElement===act) use.focus({preventScroll:true});
    act.hidden = !option;
    const suffix = coarse.matches ? '' : ' · F / X';
    const title = option ? option.label+suffix : '';
    if (act.textContent !== title) act.textContent = title;
    if (shop.locales) {
      // Una sola indicación por parada, no al cambiar la opción ni en cada cuadro.
      const local=counter(shop,active.z);
      const here=local ?? (active.z< -shop.fondo/2?'end':'door');
      if (active.stop!==here) {
        active.stop=here;
        stop.lang=ctx.lang;
        const side=local?.lado<0?t('links','izquierda'):t('rechts','derecha');
        const place=local ? `${local.nombre}, ${local.tipo}, ${side}` :
          here==='end'?t('Einde van de gang','Fondo del pasillo'):t('Ingang en uitgang','Entrada y salida');
        const action=local && option ? `. ${t(...local.accion)}${t(' met F of X',' con F o X')}` : '';
        stop.textContent=place+action+t('. Naar buiten met E of Y.','. Salir con E o Y.');
      }
      back.hidden=true;
      use.hidden=false;
      const label=t('Naar buiten','Salir')+(suffix?' · E / Y':'');
      if (use.textContent!==label) use.textContent=label;
      return;
    }
    if (shop.lodging) {
      use.hidden = true;
      back.hidden = !(hasKey(shop) && desk());
      back.textContent = t('Uitchecken','Entregar la llave')+(suffix?' · E / Y':'');
      return;
    }
    back.hidden = !basket.length;
    use.hidden = !!basket.length || !item();
    const key = suffix ? ' · E / Y' : '';
    const secondaryText = basket.length ? t('Terugleggen','Devolver')+' · '+products[basket.at(-1)][0]+key :
      item() ? t('Gebruik','Usar')+' · '+item().name+key : '';
    const button = basket.length ? back : use;
    if (button.textContent !== secondaryText) button.textContent = secondaryText;
  }
  function target() {
    const {shop,x,z,basket} = active;
    if (shop.locales) {
      if (active.seated) return {stand:true,label:t('Opstaan','Levantarse')};
      const local=counter(shop,z);
      if (!local) return;
      const next=choice(ctx.inventory.items,local);
      if (next===null) return;
      return {local,label:t(...local.accion)+(next && local.opciones.length>1?' · '+next:'')};
    }
    if (Math.abs(x)<1.15 && z> -1.25 && Math.cos(active.yaw)<0) return {exit:true,label:active.privateRoom?t('Balie','Recepción'):t('Naar buiten','Salir')};
    if (shop.lodging) {
      if (shop===dorm) {
        const d=ctx.inventory.dorm;
        const breakfast=hasBreakfast(d,ctx.inventory.stay,clock);
        if (desk() && breakfast && (!hasKey(shop) || !d.choice)) return {dorm:true,label:t('Ontbijt','Desayuno')};
        if (active.privateRoom && z< -2 && Math.abs(x)<1.23)
          return {dorm:true,label:breakfast ? t('Ontbijt','Desayuno') : t('Slaapzaal','Dormitorio compartido')};
      }
      if (active.privateRoom && !active.rested && z< -2 && Math.abs(x)<1.23) return {sleep:true,label:ctx.peers.size ?
        t('Uitrusten en voorstellen de nacht over te slaan','Descansar y proponer pasar la noche') :
        t('Slapen tot 07:00','Dormir hasta las 07:00')};
      if (desk()) return {desk:true,label:hasKey(shop) ? t('Naar bed','Ir a la cama')+' · '+shop.unit :
        t('Inchecken','Registrarse')+' · '+money(shop.price)};
      return;
    }
    const [u,v,width] = shop.caja;
    if (Math.abs(x-u)<width/2+.16 && Math.abs(z-v)<1.8)
      return {pay:true,label:basket.length ? t('Betalen','Pagar')+' · '+money(total(basket)) : t('Leeg mandje','Canasta vacía')};
    for(const [a,b,w,...ids] of shop.estantes) {
      if (Math.abs(x-a)>w/2+.15 || Math.abs(z-b)>1.8) continue;
      const id = ids[Math.min(ids.length-1,Math.max(0,Math.floor(((x-a)/w+.5)*ids.length)))];
      const [name,cost] = products[id];
      return {id,label:(shop.mostrador?t('Vragen','Pedir'):t('Pakken','Tomar'))+' · '+name+' · '+money(cost)};
    }
  }
  function action() {
    if (!active || ctx.paused || ctx.netOpen) return;
    const option = target();
    if (!option) return;
    if (option.exit) return exit();
    const {inventory} = ctx;
    const {basket,token,shop} = active;
    if (option.stand) { active.seated=false; return; }
    if (option.local) {
      const l=option.local;
      const name=choice(inventory.items,l);
      if (inventory.change(s=>serve(s,l),l.nombre)) {
        active.seated=!!l.silla;
        notify(name || (l.silla?'Un tinto para ti':'Helado de mango'));
        if (l.opciones?.length===1) use.focus({preventScroll:true});
      }
      return;
    }
    if (option.dorm) return bedroomUI.open(active);
    if (option.sleep) {
      if (hasKey(shop) && !active.rested) {
        active.rested = night.sleep(shop);
      }
      return;
    }
    if (option.desk) {
      if (hasKey(shop)) return show(shop,true);
      if (inventory.stay) return notify(t('Check eerst elders uit','Primero entrega la otra llave'));
      if (inventory.cash<shop.price) return notify(t('Te weinig geld','Saldo insuficiente'));
      if (inventory.change(s => book(s,shop,clock,crypto.randomUUID()),'Hospedaje')) notify(shop.welcome);
      return;
    }
    if (option.pay) {
      if (!basket.length) return;
      if (inventory.cash < total(basket)) return notify(t('Te weinig geld','Saldo insuficiente'));
      if (!inventory.change(s => checkout(s,token,basket),'Mercado')) return;
      notify(t('Bewaard','Guardado')+' · '+money(total(basket)));
      basket.length = 0;
      active.token = null;
    } else if (basket.length < 30) {
      active.token ??= crypto.getRandomValues(new Uint32Array(4)).join('.');
      basket.push(option.id);
    } else notify(t('Mandje vol','Canasta llena'));
  }
  function secondary() {
    if (!active || ctx.paused || ctx.netOpen) return;
    if (active.shop.locales) return exit();
    if (active.shop.lodging) {
      if (desk() && hasKey(active.shop)) checkoutStay();
      return;
    }
    if (active.basket.length) active.basket.pop();
    else if (item()) eat(item().id);
  }
  function checkoutStay() {
    if (ctx.inventory.change(s => { s.stay = null; return true; },'Salida'))
      notify(t('Uitgecheckt','Salida registrada'));
  }
  function resume(shop) {
    if (active || player.busy || player.passenger) return;
    const [x,z,yaw] = shop.puerta;
    bus.emit('vehicle',{vehicle:'voet'});
    bus.emit('teleport',{x:x+1.65*Math.sin(yaw),z:z+1.65*Math.cos(yaw),yaw});
    show(shop,hasKey(shop));
  }
  function update(dt) {
    if (expired(ctx.inventory?.stay,clock)) {
      if (ctx.inventory.expireStay()) notify(t('Uitgecheckt','Salida registrada'));
      if (active?.privateRoom) exit();
    }
    night.update();
    for (const [id,p] of visitors)
      if (!ctx.peers.has(id) || performance.now()-p.time>1800) visitors.delete(id);
    if (bedroomUI.active) {
      bedroomUI.update();
      if (active) frame(dt);
      return;
    }
    if (ctx.paused || ctx.netOpen) {
      if (active && ctx.peers.size) frame(dt);
      return;
    }
    if (!active) {
      if (!input.throttle) release = false;
      const shop = near();
      if (shop && !release && input.throttle && openAt(shop,clock)) {
        const [x,z,yaw] = shop.puerta;
        if (distance(player,x,z)<1 && Math.cos(player.yaw-yaw)>.65) enter();
      }
      return;
    }
    if (release && input.brake) return;
    release = false;
    const p = active;
    if (p.seated) {
      if (input.enter) return exit();
      if (input.action) action();
      frame(dt);
      return;
    }
    if (p.shop.dining) {
      dining.update();
      if (active) frame(dt);
      return;
    }
    p.yaw = (p.yaw-input.steer*dt*2.3-input.lookX)%(2*Math.PI);
    p.pitch = Math.min(.6,Math.max(-1,p.pitch-input.lookY));
    const step = (input.throttle-input.brake)*Math.min(.1,dt)*2.35;
    const x = p.x-step*Math.sin(p.yaw), z = p.z-step*Math.cos(p.yaw);
    if (Math.abs(x)<.83 && z>-.38) return exit();
    if (clear(p.shop,x,p.z)) p.x = x;
    if (clear(p.shop,p.x,z)) p.z = z;
    if (p.z>=-2) p.rested = false;
    if (input.action) action();
    else if (input.enter) secondary();
    if (active) frame(dt);
  }
  function destination(place) {
    const shop = places.find(s => s.id === place.id);
    if (!shop) return place;
    const [x,z] = shop.puerta;
    return { ...place,x,z,name:shop.nombre,door:true };
  }
  return { update, resume, get resting(){return bedroomUI.active;}, returnPoint:id => id===dorm.id?dorm:hotels.find(h => h.id === id), sleep:night.sleep, near, enter, label, eat, destination, visiting:id => visitors.has(id),
    restaurant,closeBedroom:bedroomUI.close,
    get visit() { return ctx.test ? active : undefined; } };
}
