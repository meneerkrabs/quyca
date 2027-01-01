import {brand,customer,fee,near,price,service} from './domicilio.js';

export function celular(ctx,{stall:puesto,show,button,text,money,go,visible,notify}) {
  // El centro del puesto queda dentro de una manzana. Entregar en la vía de acceso.
  const stall={...puesto,x:2004,z:-4949};
  const {t,inventory:bag,peers}=ctx;
  const local=ctx.interiors?.restaurant;
  const shop=local && ctx.interiors.destination(local);
  const app=service(ctx,shop,stall);
  const phases={
    offer:t('Wachten op bezorger','Esperando que acepten'),
    cooking:t('De keuken is bezig','En preparación'),ready:t('Klaar om af te halen','Listo para recoger'),
    transit:t('Onderweg','En camino'),outside:t('Ik sta buiten. Kom naar het kraampje.','«Estoy afuera». Acércate al puesto.'),
    accepted:t('Wacht tot de keuken klaar is','Espera a que termine la cocina'),
    waiting:t('Haal het op bij de deur','Recoge en la puerta'),pickup:t('Wacht bij de deur','Espera en la puerta'),
    carrying:t('Breng het naar de klant','Lleva el pedido al puesto'),
    arrived:t('Wacht bij het kraampje op bevestiging','Espera la confirmación junto al puesto'),
    return:t('Wachten op de afrekening','Esperando el cierre del pedido'),
  };
  const notes={yes:t('Ontvangen en betaald','Recibido y pagado'),paid:t('Verdiend','Ganaste')+' '+money(fee),
    no:t('Teruggekregen','Reembolso')+' '+money(price),closed:t('Geannuleerd','Pedido cancelado'),
    withdrawn:t('Bezorging afgebroken','Reparto cancelado'),
    error:t('Opslaan mislukt of onvoldoende geld','No se pudo guardar o falta saldo')};
  let stamp,previous='',check=false;
  const name=id=>peers.get(id)?.name??t('Offline','Sin conexión');
  function goal(d) {return customer(d)||['carrying','arrived'].includes(d.phase)?stall:shop;}
  function signature() {
    const d=bag.delivery;
    return JSON.stringify([d,bag.cash,app.notice,[...app.offers.values()].map(o=>o.id),
      d?[name(d.peer),near(ctx.player,goal(d)),app.canConfirm()]:[...peers.keys()]]);
  }
  function open() {
    const d=bag.delivery;
    const old=visible(brand) && document.activeElement?.dataset.domi;
    stamp=signature();
    show(brand);
    function add(id,label,fn) {
      const b=button(label,()=>{check=false;fn();open();});
      b.dataset.domi=id;
      if(old===id) b.focus();
      return b;
    }
    text('La Olla Azul  →  Puesto Nube · San Andrés');
    text('Arroz con coco · '+money(price)+' · '+t('waarvan bezorging','incluye domicilio de')+' '+money(fee));
    text(t('Spelgeld','Saldo del juego')+' · '+money(bag.cash));
    if(notes[app.notice]) text(notes[app.notice]);
    if(!d) {
      if(notes[app.notice] && app.notice!=='error') return add('done',t('Gereed','Listo'),app.dismiss);
      if(!shop) return text(t('Gesloten','Local cerrado'));
      if(!peers.size) text(t('Verbind met een vriend via het groepsmenu.','Conéctate con alguien desde el menú de grupo.'));
      for(const o of app.offers.values()) add('accept',t('Bezorgen voor ','Repartir para ')+name(o.peer),()=>app.accept(o));
      for(const id of peers.keys()) add('order',t('Bestel via ','Pedir con ')+name(id)+' · '+money(price),()=>app.order(id));
      text(t('Vast bedrag, geen tijdslimiet. Stop bij rood en volg de rijrichting.','Pago fijo, sin límite de tiempo. Respeta el semáforo y el sentido de la vía, incluso si llueve.'));
      text('«Reparto por la mañana y estudio dibujo por la tarde». Sol · «En cada descanso arreglo una bici del barrio». Mar');
      return;
    }
    text(name(d.peer)+' · '+phases[d.phase]);
    if(!peers.has(d.peer)) text(t('Ga terug naar dezelfde groep om verder te gaan.','Vuelve al mismo grupo para continuar.'));
    const v=goal(d), here=near(ctx.player,v);
    if(v && d.phase!=='return') {
      button(t('Route','Ruta')+' · '+v.name,()=>go({...v,delivery:true})).dataset.domi='route';
      if(!here) text(t('Stop binnen 9 m.','Detente a menos de 9 m.'));
    }
    if(d.phase==='waiting' && here) add('pick',t('Ophalen','Recoger'),app.pick);
    if(d.phase==='carrying' && here) add('arrive',t('Ik sta buiten','Estoy afuera'),app.arrive);
    if(app.canConfirm()) add('confirm',t('Ontvangst bevestigen','Confirmar entrega'),app.confirm);
    if(d.phase==='return') return;
    if(!check) add('cancel',t('Annuleren…','Cancelar…'),()=>{check=true;});
    else {
      const late=['transit','outside'].includes(d.phase);
      add('sure',customer(d)?t('Niet ontvangen, geld terug','No lo recibí, pedir reembolso'):t('Bezorging afbreken','Solicitar cancelación'),
        customer(d)?late?app.failed:app.cancel:app.withdraw);
      add('back',t('Terug','Volver'),()=>{});
    }
  }
  function update() {
    app.tick();
    const d=bag.delivery, status=d?.phase??(app.offers.size?'offer':app.notice);
    if(previous!==status) {
      check=false;previous=status;
      if(status && !visible(brand)) notify(brand+' · '+(!d && app.offers.size?t('Nieuwe bestelling','Nuevo pedido'):phases[status]||notes[status]||''));
    }
    if(visible(brand) && stamp!==signature()) open();
  }
  return {update,open,menu:()=>{check=false;open();},label:brand};
}
