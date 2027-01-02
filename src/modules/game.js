import { tanqueo } from '../combustible/inicio.js';
import { opcionesReporte } from '../inicio/reportes.js';
import { partida } from '../game/partida.js';
import { elegir } from '../inicio/panel.js';
import { celular } from '../game/celular.js';
import { mobility } from '../game/mobility.js';
import { acceso } from '../bogota/acceso.js';
import { abordar } from '../flight/visit.js';
import { spotURL } from '../game/plek.js';
import { fresh, restore, pay, instalment, price, deposit, helmetPrice } from '../game/state.js';
import { distance, atlas } from '../game/map.js';
import { sound } from '../game/audio.js';
import { ui, element } from '../game/ui.js';

export function create(ctx) {
  const { world, player: p, t, bus, clock } = ctx;
  const plaza = acceso(ctx);
  const key = ctx.test ? 'quyca.test.game' : 'quyca.game';
  const u = ui(ctx),
    audio = sound(ctx),
    panel = u.panel;
  // En Colombia el signo menos va delante: -$180.000, no $-180.000.
  const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('es-CO');
  ctx.soundOn = () => audio.enabled;
  const place = (id) => world.places.find((v) => v.id === id);
  const named = (x, z, name) => ({ x, z, name });
  const airport = { ...place('w25984942'), x: 1409, z: -5097, name: 'ADZ · Salidas' };
  const hotel = place('n3332313438'),
    kitchen = place('n3230550452');
  const shop = named(1792, -4550, 'Taller Brisa'),
    home = named(1100, -4180, 'Apartaestudio Palma');
  const stall = named(2000, -4940, 'Puesto Nube'),
    cross = named(-1510, 2140, 'Cangrejos en West View');
  const spots = [
    place('n313845738'),
    place('n3166634771'),
    place('w243996700'),
    { ...place('w1343867719'), name: "Morgan's Cave" },
    { ...place('w169875625'), name: 'First Baptist Church' },
    named(2058, -5051, 'Vista a Johnny Cay'),
  ];
  const facts = [
    [
      'Golven persen lucht en water door een opening in de rots.',
      'Las olas expulsan aire y agua por una abertura en la roca.',
    ],
    ['Aan de westkust stap je vanaf de rotsen het water in.', 'En la costa oeste se entra al agua desde las rocas.'],
    ['Hier vormt de rotskust een natuurlijk zwemgebied.', 'Aquí la costa rocosa forma una zona de baño natural.'],
    ['De piratenschat is een lokale legende.', 'El tesoro pirata es una leyenda local.'],
    [
      'Deze baptistenkerk op La Loma hoort bij de geschiedenis van de Raizal.',
      'Esta iglesia bautista en La Loma es parte de la historia raizal.',
    ],
    [
      'Het eilandje ligt ten noorden van Spratt Bight. Kijk vanaf de kust.',
      'El cayo queda al norte de Spratt Bight. Mira desde la costa.',
    ],
  ];
  const sites = [shop, home, stall, cross, airport, ...spots];
  const water = world.places
    .filter((v) => /^(sport=scuba_diving|leisure=marina|leisure=fishing|sport=fishing)$/.test(v.kind))
    .map((v) => ({
      ...v,
      color: v.kind.endsWith('marina') ? '#f88aff' : v.kind.endsWith('fishing') ? '#bdff50' : '#64faff',
    }));
  water.push({ ...spots[2], color: '#bdff50' });
  const places = world.places.map((v) => ctx.interiors?.destination(v) ?? v);
  const draw = atlas(ctx, [...sites, ...places.filter((v) => v.kind === 'amenity=restaurant' || v.door)]);
  let s = fresh(),
    focus = null,
    screen = null,
    toast = 0,
    refresh = 0,
    checkpoint = 0,
    waterOn = false,
    shift = 6,
    crabTime = 0,
    shared = null,
    rate = clock.rate;
  function notify(text) {
    u.notice.textContent = text;
    toast = 5;
  }
  bus.on('notify', (e) => notify(e.text));
  // Borrar la llave no requiere espacio libre, incluso si ya no cabe la partida.
  const roomKey = stay => key+'.stay.'+stay.id;
  const disco = partida(key, t);
  function save() {
    s.hours = clock.hours;
    s.day = clock.day;
    try {
      return disco.guardar(JSON.stringify(s));
    } catch {
      notify(t('Opslaan mislukt', 'No se pudo guardar'));
    }
  }
  try {
    const raw = disco.inicial;
    if (raw) s = restore(JSON.parse(raw));
    if (s.stay?.marked && !localStorage.getItem(roomKey(s.stay))) s.stay = null;
    if (s.stay && !s.stay.marked) {
      localStorage.setItem(roomKey(s.stay),'1');
      s.stay.marked = true;
      disco.guardar(JSON.stringify(s));
    }
  } catch {
    notify(t('Ongeldig spelbestand', 'Partida no válida'));
  }
  clock.day = s.day;
  clock.hours = s.hours;
  // Andere modules lezen de helm en de waarschuwingen; de staat blijft van deze module.
  Object.defineProperty(ctx, 'helmet', { get: () => s.helmet && s.wear });
  Object.defineProperty(ctx, 'warnings', { get: () => s.warnings });
  bus.on('police', ({ kind, amount, reason } = {}) => {
    if (kind === 'warning') s.warnings++;
    else if (kind === 'fine' && Number.isSafeInteger(amount) && amount > 0 && amount <= 10000000) {
      s.fines++;
      if (!book('fine' + s.ledger.length, -amount, String(reason)))
        notify(t('Multa niet geïnd: te weinig geld', 'Multa no cobrada: saldo insuficiente'));
    } else return;
    save();
  });
  const vehicle = () => bus.emit('vehicle', { vehicle: s.ride });
  if (!ctx.spot && p.vehicle !== s.ride) vehicle();
  if (!ctx.spot && new URLSearchParams(location.search).has('regreso')) {
    try {
      const pos = JSON.parse(localStorage.getItem(key + '.isla'));
      if (pos && Math.hypot(pos.x,pos.z) < 20000) bus.emit('teleport', pos);
    } catch { /* Mantener la posición inicial. */ }
  }
  if (ctx.spot?.invalid)
    notify(
      t(
        'Daar kun je niet starten. Je staat op de dichtstbijzijnde weg.',
        'No puedes empezar allí. Estás en la vía más cercana.',
      ),
    );
  addEventListener('pagehide', guardarSalida);
  bus.on('interiors:morning',save);
  bus.on('interiors:dorm',()=>{ if (focus?.id==='segunda-almohada') focus=null; });
  bus.on('interiors:mesa',()=>{ if (focus?.id==='olla-azul') focus=null; });
  // Saldo, recibo e inventario se guardan juntos o se descarta el cambio.
  ctx.inventory = {
    get stay() { return s.stay; },
    get dorm() { return s.dorm; },
    get mesa() { return s.mesa; },
    get delivery() { return s.delivery; },
    get pendingDeliveries() { return s.pendingDeliveries; },
    has: id => s.ledger.includes(id),
    get audible() { return audio.enabled; },
    expireStay() {
      if (!disco.vigente()) return false;
      const stay = s.stay;
      s.stay = null;
      try { localStorage.removeItem(roomKey(stay)); } catch { /* Intentar guardar sin la reserva. */ }
      return save();
    },
    get items() { return s.found; },
    get cash() { return s.cash; },
    change(apply, reason) {
      if (!disco.vigente()) return false;
      const previous = s;
      const next = { ...s, ledger: s.ledger.slice(), found: s.found.slice() };
      if (!apply(next)) return false;
      const booked = next.stay && !previous.stay;
      if (booked) {
        try { localStorage.setItem(roomKey(next.stay),'1'); }
        catch { notify(t('Opslaan mislukt', 'No se pudo guardar')); return false; }
      }
      s = next;
      if (!save()) {
        s = previous;
        if (booked) localStorage.removeItem(roomKey(next.stay));
        return false;
      }
      if (previous.stay && !next.stay) localStorage.removeItem(roomKey(previous.stay));
      const amount = s.cash - previous.cash;
      if (amount && screen) displayStats();
      if (amount) bus.emit('money', { amount, balance: s.cash, reason });
      return true;
    },
  };
  function book(id, amount, reason) {
    if (!pay(s, id, amount)) return false;
    save();
    bus.emit('money', { amount, balance: s.cash, reason });
    notify(reason + ' · ' + money(amount));
    return true;
  }
  for (const type of ['earn', 'buy'])
    bus.on(type, ({ id, amount, reason, done } = {}) => {
      const valid =
        typeof id === 'string' &&
        id.length > 0 &&
        id.length <= 120 &&
        Number.isSafeInteger(amount) &&
        amount > 0 &&
        amount <= 10000000;
      const token = 'local:' + id;
      const ok =
        valid &&
        book(
          token,
          type === 'buy' ? -amount : amount,
          String(reason ?? (type === 'buy' ? t('Aankoop', 'Compra') : t('Inkomsten', 'Ingreso'))),
        );
      if (!ok) {
        if (valid && !s.ledger.includes(token)) {
          s.ledger.push(token);
          save();
        }
        notify(t('Geen boeking: controleer saldo en nummer', 'Sin movimiento: revisa saldo y número'));
      }
      if (typeof done === 'function') done(ok);
    });
  bus.on('found', (f) => {
    if (
      !f ||
      !['id', 'kind', 'name'].every((k) => typeof f[k] === 'string' && f[k].length <= 120) ||
      s.found.some((v) => v.id === f.id)
    )
      return;
    s.found.push({ id: f.id, kind: f.kind, name: f.name });
    save();
    notify(t('Spotboek', 'Bitácora') + ' · ' + f.name);
  });
  bus.on('hit', () => {
    if (s.job) {
      s.job.hits++;
      save();
    }
    if (crabTime > 0) {
      crabTime = 0;
      notify(t('Waarschuw opnieuw', 'Vuelve a avisar'));
    }
  });
  const near = (v) => distance(p, v) < 75;
  const jobName = (j) => (j.kind === 'taxi' ? 'Taxi' : j.sunday ? 'Rondón' : 'Pescado con arroz de coco');
  const helmetLabel = () =>
    !s.helmet ? t('Geen helm', 'Sin casco') : s.wear ? t('Helm: op', 'Casco: puesto') : t('Helm: opgeborgen', 'Casco: guardado');
  function legs(j) {
    return j.kind === 'meal' ? [kitchen, spots[4]] : s.story ? [spots[4], hotel] : [hotel, airport];
  }
  function next() {
    return !s.count
      ? hotel
      : s.ride === 'golfkar' && s.cash >= price
        ? shop
        : s.cash >= deposit && !s.home
          ? home
          : s.count % 2
            ? kitchen
            : s.story
              ? spots[4]
              : hotel;
  }
  const target = () => focus || (s.job ? legs(s.job)[+s.job.loaded] : next());
  function start(kind) {
    if (s.job) return;
    s.job = { kind, loaded: false, hits: 0, time: 0, sunday: clock.day % 7 === 1 };
    save();
    go(null);
  }
  bus.on('net:msg', (msg) => {
    if (msg?.type !== 'game:route' || !['taxi', 'meal'].includes(msg.data?.kind)) return;
    shared = msg.data.kind;
    notify(t('Uitnodiging bij Werk', 'Invitación en Trabajo'));
  });
  function work() {
    const j = s.job;
    if (!j) {
      text(
        t(
          'Startronde: taxi naar ADZ, tweewieler, lunch naar La Loma en taxi terug. Spelbonus inbegrepen.',
          'Inicio: taxi a ADZ, moto, almuerzo a La Loma y taxi de vuelta. Incluye bonificación de juego.',
        ),
      );
      text(
        t(
          'Gehuurde golfkar of te voet. Neem een rit aan en tik op je opdracht bij elke halte.',
          'En carrito alquilado o a pie. Acepta un viaje y toca la tarea en cada parada.',
        ),
      );
      for (const kind of ['taxi', 'meal'])
        button(
          (kind === 'taxi' ? 'Taxi' : t('Maaltijd', 'Comida')) +
            ' · ' +
            legs({ kind })
              .map((v) => v.name)
              .join(' → '),
          () => start(kind),
        );
      if (shared)
        button(
          t('Samen starten', 'Empezar juntos') + ' · ' + (shared === 'taxi' ? 'Taxi' : t('Maaltijd', 'Comida')),
          () => start(shared),
        );
      return;
    }
    const v = legs(j)[+j.loaded];
    text(
      jobName(j) +
        ' · ' +
        legs(j)
          .map((v) => v.name)
          .join(' → '),
    );
    text(
      t('Rustig rijden en op tijd zijn levert fooi op.', 'Conduce con cuidado y llega a tiempo para ganar propina.') +
        '\n' +
        t('Botsingen', 'Choques') +
        ': ' +
        j.hits,
    );
    button(t('Volg rit', 'Seguir viaje'), () => go(null));
    button(t('Deel opdracht', 'Compartir tarea'), () => {
      ctx.net.send('game:route', { kind: j.kind });
      close();
    });
    if (near(v)) button(j.loaded ? t('Afleveren', 'Entregar') : t('Ophalen', 'Recoger'), complete);
  }
  function complete() {
    const j = s.job;
    if (!j || !near(legs(j)[+j.loaded])) return;
    if (!j.loaded) {
      j.loaded = true;
      save();
      close();
      if (!s.story && j.kind === 'taxi')
        notify(
          t(
            'Lina James: Ik monteer geluid. Naar de vertrekhal, graag!',
            'Lina James: Soy técnica de sonido. ¡A salidas, por favor!',
          ),
        );
      return;
    }
    const first = !s.story && j.kind === 'taxi';
    const tip = Math.max(0, 200000 - j.hits * 50000 - (j.time > 600 ? 80000 : 0) - (s.energy < 20 ? 20000 : 0));
    const wage = s.count === 0 ? 3200000 : 3000000;
    const id = 'job' + s.count;
    if (s.ledger.includes(id)) return;
    s.count++;
    s.job = null;
    focus = null;
    if (first) s.story = 1;
    book(id, wage + tip, t('Rit voltooid', 'Viaje terminado'));
    show(t('Afrekening', 'Liquidación'));
    text(
      t('Spelloon', 'Pago del juego') +
        ' ' +
        money(wage) +
        ' · ' +
        t('Fooi', 'Propina') +
        ' ' +
        money(tip) +
        ' · ' +
        Math.floor(j.time) +
        ' s',
    );
    if (first) button(t('Praat met Lina James', 'Hablar con Lina James'), story);
    button(t('Verder', 'Continuar'), close);
  }
  let returnFocus;
  function close() {
    plaza.cancelar();
    screen = null;
    u.overlay.hidden = true;
    returnFocus?.focus();
    returnFocus = null;
    if (ctx.net.host) clock.rate = rate;
    ctx.paused = false;
    refresh = 0;
  }
  function show(title) {
    plaza.cancelar();
    if (!screen) {
      returnFocus = document.activeElement;
      u.notice.textContent = '';
      rate = clock.rate;
      for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'])
        dispatchEvent(new KeyboardEvent('keyup', { code }));
    }
    screen = title;
    ctx.paused = true;
    if (ctx.net.host && !ctx.peers.size) clock.rate = 0;
    u.overlay.hidden = false;
    panel.replaceChildren();
    panel.scrollTop = 0;
    button('×', close).ariaLabel = t('Sluiten', 'Cerrar');
    element(panel, 'h2', title);
    panel.ariaLabel = title;
    panel.focus();
  }
  function go(v) {
    focus = v;
    if(auto?.active && distance(auto.destination,target())>.1) auto.park();
    close();
  }
  function button(label, fn) {
    return element(panel, 'button', label, fn);
  }
  function text(label) {
    return element(panel, 'p', label);
  }
  function file(label, accept, fn) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => {
      try {
        if (input.files[0]) await fn(input.files[0]);
      } catch {
        close();
        notify(t('Bestand niet bruikbaar', 'Archivo no válido'));
      }
    };
    button(label, () => input.click());
  }

  function story() {
    show(t('01 · De bagageband', '01 · La cinta de equipaje'));
    text(t('Fictie · Lina James, geluidsmonteur · ADZ', 'Ficción · Lina James, técnica de sonido · ADZ'));
    if (!s.story) {
      text(t('Neem de taxiopdracht aan.', 'Acepta el viaje en taxi.'));
      work();
      return;
    }
    if (s.story < 4 && !near(airport)) {
      button(airport.name, () => go(airport));
      return;
    }
    if (s.story === 1) {
      text(t('“Hoor je dat? Schuif de drie pieken op elkaar.”', '«¿Lo oyes? Superpón los tres picos».'));
      const wave = element(panel, 'canvas');
      wave.width = 600;
      wave.height = 180;
      const range = element(panel, 'input');
      range.type = 'range';
      range.min = -10;
      range.max = 10;
      range.value = shift;
      range.ariaLabel = t('Veiling verschuiven', 'Desplazar subasta');
      const ad = 'Anuncio: El oro de Morgan',
        auction = 'Fragmento de subasta';
      button('▶ ' + ad, () => audio.belt(0));
      button('▶ ' + auction, () => audio.belt(shift));
      button(t('Trillen', 'Vibrar'), () => {
        if (!ctx.test) navigator.vibrate?.([70, 250, 70, 450, 70, 900 + 40 * shift, 70, 250, 70, 450, 70]);
      });
      const check = button(t('Vergelijk', 'Comparar'), () => {
        if (shift === 0) {
          s.story = 2;
          save();
          story();
        }
      });
      function paint() {
        shift = +range.value;
        check.disabled = shift !== 0;
        const c = wave.getContext('2d');
        c.fillStyle = '#03151f';
        c.fillRect(0, 0, 600, 180);
        for (const [offset, color] of [
          [0, '#81f3ce'],
          [shift, '#ffb24b'],
        ]) {
          c.fillStyle = color;
          for (let i = 0; i < 50; i++) {
            const h = [12, 20, 33].includes(i - offset) ? 75 : 4 + Math.sin(i * 21) * 3;
            c.fillRect(i * 12 + 1, 90 - h, offset ? 6 : 9, 2 * h);
          }
        }
      }
      range.oninput = () => {
        paint();
        if (!ctx.test) navigator.vibrate?.(shift ? 10 : [70, 250, 70, 450, 70]);
      };
      paint();
    } else if (s.story === 2) {
      text(
        t(
          'Lina: “Dezelfde bagageband. Dat verraadt montage, geen diefstal.”\nVrachtbrief SJ-17 · ADZ → BOG',
          'Lina: «La misma cinta. Es una pista de edición, no de robo».\nGuía aérea SJ-17 · ADZ → BOG',
        ),
      );
      button(t('Bewaar dossier SJ-17', 'Guardar expediente SJ-17'), () => {
        s.story = 3;
        save();
        story();
      });
    } else if (s.story === 3) {
      text(t('Dossier SJ-17 · Waar gaat de vracht heen? BOG', 'Expediente SJ-17 · ¿Adónde va la carga? BOG'));
      button('Cartagena · CTG', () => text(t('Controleer de code.', 'Revisa el código.')));
      button('Bogotá · El Dorado', () => {
        s.story = 4;
        save();
        story();
      });
    } else {
      text(t('Dossier SJ-17 bewaard\nTicket ADZ → BOG · Bogotá El Dorado',
        'Expediente SJ-17 guardado\nTiquete ADZ → BOG · Bogotá El Dorado'));
      const reanudar = s.vuelo === 'asiento';
      if (!reanudar && !near(airport)) return button(airport.name, () => go(airport));
      if (!plaza.disponible()) return text(t('Reis alleen en rond eerst je activiteit af.',
        'Viaja en solitario y termina primero la actividad en curso.'));
      const anterior = s.vuelo === 'bogota' ? 'bogota' : '';
      function guardar(etapa) {
        const previa = s.vuelo;
        s.vuelo = etapa || anterior;
        if (save()) return true;
        s.vuelo = previa;
        return false;
      }
      const entrada = button(reanudar ? t('Vlucht hervatten','Reanudar vuelo') :
        t('Instappen voor Bogotá','Abordar vuelo a Bogotá'), () => {
        if (!entrada.isConnected || !plaza.disponible() || s.story !== 4 || (!reanudar && !near(airport))) return;
        if (!guardar('asiento')) {
          entrada.textContent = t('Opslaan mislukt · Opnieuw','No se pudo guardar · Reintentar');
          return;
        }
        const volver = retorno();
        close();
        abordar(ctx,plaza,guardar,volver,reanudar);
      });
    }
  }
  function retorno() {
    const foco = returnFocus;
    return () => {
      held = Array.from(navigator.getGamepads?.()?.[0]?.buttons ?? [], b => b.pressed);
      (foco?.isConnected && foco !== document.body ? foco : u.menu).focus({preventScroll:true});
    };
  }
  function album() {
    show(t('Spotboek', 'Bitácora'));
    for (const [i, v] of spots.entries()) {
      const id = 'spot' + i;
      button((s.photos[id] ? '✓ ' : '') + v.name, () => go(v));
      if (s.photos[id]) {
        text(t(...facts[i]));
        element(panel, 'img').src = s.photos[id];
      }
    }
    for (const f of s.found) {
      if (f.id.startsWith('mercado:')) button(t('Gebruik', 'Usar') + ' · ' + f.name, () => {
        if (ctx.interiors.eat(f.id)) album();
      });
      else text(f.name + ' · ' + f.kind);
    }
    if (s.photos.animal) element(panel, 'img').src = s.photos.animal;
    button(t('Dier fotograferen', 'Fotografiar fauna'), () => {
      const a = typeof ctx.life?.near === 'function' ? ctx.life.near(p.x, p.z, 40) : ctx.life?.near;
      const species = {
        krab: 'cangrejo',
        leguaan: 'iguana',
        hond: 'perro',
        kat: 'gato',
        kip: 'gallina',
        fregatvogel: 'fragata',
        pelikaan: 'pelícano',
        rog: 'raya',
        rifvis: 'pez de arrecife',
      };
      const animal = Array.isArray(a) ? a.find((v) => Object.hasOwn(species, v.kind) || v.kind === 'animal') : a;
      if (animal) {
        photo('animal');
        bus.emit('found', {
          id: 'life:' + String(animal.id ?? animal.kind ?? animal),
          kind: t('Dier', 'Fauna'),
          name: String(animal.name ?? t(animal.kind, species[animal.kind] ?? animal.kind) ?? animal),
        });
      } else text(t('Geen dier in de buurt', 'No hay fauna cerca'));
    });
  }
  function photo(id) {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = Math.round(320 / ctx.camera.aspect);
    ctx.renderer.render(ctx.scene, ctx.camera);
    c.getContext('2d').drawImage(ctx.renderer.domElement, 0, 0, c.width, c.height);
    s.photos[id] = c.toDataURL('image/jpeg', 0.7);
    save();
    album();
  }
  function visit(v) {
    if (!near(v)) return go(v);
    if (v === airport) return story();
    show(v.name);
    const i = spots.indexOf(v);
    if (i >= 0) {
      text(t(...facts[i]));
      button(t('Foto maken', 'Tomar foto'), () => photo('spot' + i));
      return;
    }
    if (v === cross) {
      text(
        s.crabs
          ? t('Veilig overgestoken', 'Cruce seguro')
          : t(
              'Waarschuw het verkeer en wacht hier acht seconden stil.',
              'Avisa al tráfico y espera aquí ocho segundos sin moverte.',
            ),
      );
      if (!s.crabs)
        button(t('Verkeer waarschuwen', 'Avisar al tráfico'), () => {
          ctx.life?.startCrabs?.();
          bus.emit('crabs:warning', { x: v.x, z: v.z });
          crabTime = 8;
          go(v);
        });
      return;
    }
    text(t('Fictief verkooppunt · spelprijzen', 'Punto de venta ficticio · precios de juego'));
    function buy(label, cost, apply) {
      const b = button(label + ' · ' + money(cost), () => {
        if (s.cash < cost) return;
        apply();
        book('buy' + s.ledger.length, -cost, label);
        go(null);
      });
      b.disabled = s.cash < cost;
    }
    if (v === shop) {
      if (s.ride === 'golfkar')
        for (const ride of ['scooter', 'motor'])
          buy(ride === 'motor' ? 'Moto 125 usada' : 'Escúter usado', price, () => {
            s.ride = ride;
            vehicle();
          });
      else {
        button(t('Eigen voertuig ophalen', 'Recoger vehículo propio'), () => {
          vehicle();
          close();
        });
        if (!s.helmet) buy('Casco', helmetPrice, () => (s.helmet = true));
      }
    } else if (v === stall) {
      const food = [
        ['Empanada de cangrejo', 9000, 20],
        ['Agua de coco', 5000, 12],
        ['Pescado con arroz de coco', 40000, 50],
      ];
      if (clock.day % 7 === 1) food.push(['Domingo · Rondón', 55000, 65]);
      for (const [label, cost, energy] of food)
        buy(label + ' +' + energy, cost, () => (s.energy = Math.min(100, s.energy + energy)));
    } else if (!s.home) {
      text(
        t(
          '24 m² · hypotheek 114.000.000 zonder rente. Elke 10 actieve minuten 47.500 als je genoeg hebt.',
          '24 m² · hipoteca de 114.000.000 sin intereses. Cada 10 minutos activos pagas 47.500 si tienes saldo.',
        ),
      );
      buy(t('Aanbetaling', 'Cuota inicial'), deposit, () => {
        s.home = true;
        s.debt = 114000000;
        s.seconds = 0;
      });
    } else {
      text(t('Schuld', 'Deuda') + ' ' + money(s.debt) + ' · ' + t('Kluis', 'Caja fuerte') + ' ' + money(s.stash));
      button(t('Slaap tot 07:00', 'Dormir hasta las 07:00'), () => {
        close();
        ctx.interiors.sleep();
      });
      buy(t('In kluis', 'Guardar'), 10000, () => (s.stash += 10000));
      if (s.stash)
        button(t('Kluis legen', 'Vaciar caja'), () => {
          const amount = s.stash;
          s.stash = 0;
          book('safe' + s.ledger.length, amount, v.name);
          close();
        });
      if (s.debt) buy(t('Extra aflossen', 'Abonar'), 47500, () => (s.debt -= 47500));
    }
  }
  const shareLabel = () => t('Deel deze plek', 'Compartir este lugar');
  async function share(at) {
    const url = spotURL(at);
    try {
      if (navigator.share) return await navigator.share({ url });
      await navigator.clipboard.writeText(url);
      notify(t('Link gekopieerd', 'Enlace copiado'));
    } catch (e) {
      if (e.name !== 'AbortError') prompt(shareLabel(), url);
    }
  }
  function search() {
    show(t('Zoeken', 'Buscar'));
    const input = element(panel, 'input'),
      results = element(panel, 'div');
    input.ariaLabel = input.placeholder = t('Naam van een plek', 'Nombre de un lugar');
    input.oninput = () => {
      results.replaceChildren();
      for (const v of [...sites, ...places]
        .filter((v) => v.name?.toLowerCase().includes(input.value.toLowerCase()))
        .slice(0, 20))
        element(results, 'button', v.name, () => go(v));
    };
    input.oninput();
    input.focus();
  }
  const auto=ctx.drive.auto;
  const shortcut=()=>matchMedia('(pointer: coarse)').matches?'':' · P';
  let bound;
  const halt=element(u.root,'button','',()=>auto.park());
  halt.className='game-stop';
  halt.hidden=true;
  function pilot(point) {
    if(auto.active) return auto.park();
    if(auto.start(point??target(),true)) {
      bound=auto.destination;
      if(point) go(point);
    }
  }
  function map() {
    show(t('Kaart · San Andrés', 'Mapa · San Andrés'));
    const filtro=element(panel,'input');
    filtro.placeholder=t('Zoek · gasolina','Buscar · gasolina');
    const bomba=button(combustible.nombre,combustible.ruta);
    filtro.oninput=()=>{bomba.hidden=!!filtro.value && !/gasolina|gasolinera|benzine/i.test(filtro.value);};
    const c = element(panel, 'canvas');
    c.className = 'game-map';
    c.width = 600;
    c.height = 1000;
    const layer = waterOn
      ? [...water, ...(ctx.water?.fishingSpots ?? []).map((v) => ({ ...v, color: '#bdff50' }))]
      : [];
    let selected = p,
      scale = 1;
    const center = { x: 400, z: 0 };
    const paint = () => draw(c, selected === p ? target() : selected, true, layer, scale, center);
    paint();
    const start=auto.allowed() && button('',()=>{
      close();
      pilot(selected===p?null:selected);
    });
    const label=()=>{
      if(!start) return;
      start.className='game-automatic';
      const v=auto.destination || (selected===p?target():selected);
      start.textContent=(auto.active?t('Stop','Parar'):t('Automatisch rijden','Conducción automática'))+
        ' · '+(v.name||t('Werk','Trabajo'))+shortcut();
    };
    label();
    const pick = button(shareLabel(), () => share(selected));
    c.style.cursor = 'crosshair';
    const offset = (e) => {
      const rect = c.getBoundingClientRect(),
        k = 14500 / rect.height;
      return { x: (e.clientX - rect.left - rect.width / 2) * k, z: (e.clientY - rect.top - rect.height / 2) * k };
    };
    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const next = Math.min(16, Math.max(1, scale * Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.002))));
        const d = offset(e);
        for (const axis of ['x', 'z'])
          center[axis] = next === 1 ? (axis === 'x' ? 400 : 0) : center[axis] + d[axis] * (1 / scale - 1 / next);
        scale = next;
        paint();
      },
      { passive: false },
    );
    c.onclick = (e) => {
      const d = offset(e);
      select(center.x+d.x/scale,center.z+d.z/scale);
    };
    c.nudge=(dx,dz)=>{
      const v=selected===p?(focus||p):selected;
      select(v.x+dx*45/scale,v.z+dz*45/scale);
    };
    function select(x,z) {
      selected = {
        x,z,
        yaw: 0,
        mode: 'voet',
        name: t('Kaartpunt', 'Punto')+` (${Math.round(x)}, ${Math.round(z)})`,
      };
      paint();
      label();
      pick.title = spotURL(selected);
      route.hidden = false;
    }
    const route = button(t('Naar kaartpunt', 'Ir al punto'), () => go(selected));
    route.hidden = true;
    button(t('Volg werk', 'Seguir trabajo'), () => go(null));
    button(t('Waterlaag', 'Capa marina') + (waterOn ? ' ✓' : ''), () => {
      waterOn = !waterOn;
      map();
    });
    if (waterOn)
      text(
        t('Cyaan: duiken · Roze: havens · Groen: vissen (spel)', 'Cian: buceo · Rosa: marinas · Verde: pesca (juego)'),
      );
    for (const v of sites) button(v.name, () => go(v));
    // Las paradas del bus de la vía circunvalar, la más cercana primero.
    const stops = (ctx.world.stops ?? [])
      .filter((s) => distance(p, s) < 3000)
      .sort((a, b) => distance(p, a) - distance(p, b))
      .slice(0, 4);
    for (const s of stops) button(t('Parada', 'Parada') + ' · ' + (s.name || districts.reduce((a, b) => (!a || distance(s, b) < distance(s, a) ? b : a), null)?.name || '?') + ' · ' + Math.round(distance(p, s)) + ' m', () => go(s));
  }
  function settings() {
    show(t('Instellingen', 'Ajustes'));
    button(t('Taal: Nederlands', 'Idioma: español'), () => {
      ctx.setLang(t('es', 'nl'));
      settings();
    });
    button(t('Kwaliteit: ', 'Calidad: ') + ctx.graphics.label(), () => {
      ctx.graphics.next();
      settings();
    });
    button(t('Prestaties meten', 'Medir rendimiento'), () => {
      close();
      ctx.graphics.show();
    });
    button(t('Tijd', 'Tiempo') + ' ×' + rate, () => {
      rate = rate === 24 ? 1 : rate === 1 ? 60 : 24;
      settings();
    }).disabled = !ctx.net.host;
    button(t('Geluid', 'Sonido') + ': ' + (audio.enabled ? t('aan', 'sí') : t('uit', 'no')), () => {
      audio.toggle();
      settings();
    });
    if (s.helmet)
      button(helmetLabel(), () => {
        s.wear = !s.wear;
        save();
        settings();
      });
    button(t('Exporteren', 'Exportar'), () => {
      save();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
      link.download = 'quyca.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    });
    file(t('Spel vervangen uit bestand', 'Reemplazar partida desde archivo'), '.json', async (f) => {
      if (f.size > 3000000) throw Error();
      const data = restore(JSON.parse(await f.text()));
      if (!disco.vigente()) return;
      if (data.stay) localStorage.setItem(roomKey(data.stay),'1');
      if (!disco.guardar(JSON.stringify(data))) return;
      s = data;
      clock.hours = s.hours;
      clock.day = s.day;
      location.reload();
    });
  }
  function radio() {
    show('Radio');
    button('Radio isleña', () => audio.island());
    file(t('Eigen MP3', 'Mi MP3'), 'audio/mpeg', (f) => audio.file(f));
    button(t('Stop', 'Parar'), audio.stop);
    if (!ctx.test) {
      text(t('Zenders · externe websites', 'Emisoras · sitios externos'));
      for (const [name, site] of [
        ['Radio UNAL Bogotá', 'https://radio.unal.edu.co/'],
        ['Alerta Paisa', 'https://www.alerta.com.co/alerta-paisa'],
      ])
        button(name, () => window.open(site, '_blank', 'noopener,noreferrer'));
    }
  }
  const visita = new URLSearchParams(location.search).has('visita');
  function guardarSalida() {
    if (!save()) return false;
    if (!visita) try {
      localStorage.setItem(key + '.isla', JSON.stringify({ x:p.x, z:p.z, yaw:p.yaw }));
    } catch { return false; }
    return true;
  }
  function riesgo() {
    const avisos=[];
    if (s.job || s.delivery) avisos.push(t('je klus blijft bewaard','se guarda tu trabajo'));
    if (ctx.vuelo || s.vuelo==='asiento') avisos.push(t('je kunt de vlucht hervatten','puedes reanudar el vuelo'));
    if (ctx.peers.size || ctx.net.enSala?.() || location.hash) avisos.push(t('je verlaat de groep','sales del grupo'));
    if ((p.busy && !ctx.vuelo) || ctx.drive.source || crabTime) avisos.push(t('de activiteit stopt','termina la actividad'));
    return avisos.length ? t('Bij vertrek: ','Al salir: ')+avisos.join(', ')+'.' : '';
  }
  ctx.menuViaje=()=>elegir(ctx,{guardar:guardarSalida,riesgo,continuar:()=>{}});
  function menu() {
    show(t('Pauze', 'Pausa'));
    button(t('Verdergaan met het verhaal','Continuar la historia'), visita
      ? () => elegir(ctx,{historiaDirecta:true,guardar:guardarSalida,riesgo}) : story).classList.add('viaje');
    button(t('Naar een locatie','Ir a un lugar'),()=>elegir(ctx,{busqueda:true,guardar:guardarSalida,riesgo})).classList.add('viaje');
    text(
      t('San Andrés · dag ', 'San Andrés · día ') +
        clock.day +
        ' · ' +
        (s.ride === 'golfkar'
          ? t('Golfkar (huur)', 'Carrito alquilado')
          : s.ride === 'motor'
            ? t('Motor', 'Moto')
            : t('Scooter', 'Escúter')) +
        (s.ride === 'golfkar' ? '' : ' · ' + helmetLabel()) +
        ' · ' +
        s.count +
        ' ' +
        t('ritten', 'viajes'),
    );
    button(t('Werk', 'Trabajo'), () => {
      show(t('Werk', 'Trabajo'));
      work();
    });
    rides.menu();
    if (!p.busy) button(t('Telefoon · ', 'Celular · ')+phone.label,phone.menu);
    button(t('Kaart', 'Mapa') + ' · M', map);
    button(combustible.nombre,combustible.ruta);
    button(t('Probleem melden', 'Reportar un problema'), () => {
      show(t('Probleem melden', 'Reportar un problema'));
      opcionesReporte(t, text, button);
      button(t('Terug', 'Volver'), menu);
    });
    if (plaza.disponible()) {
      const entrada = button('Bogotá · Plaza de Bolívar', async () => {
        entrada.disabled = true;
        try {
          await plaza.entrar(close, retorno());
        } catch (error) {
          console.warn(error);
          entrada.textContent = t('Opnieuw laden', 'Reintentar') + ' · Bogotá';
        } finally { entrada.disabled = false; }
      });
    }
    button(shareLabel(), () => share(p));
    if (!p.busy)
      button(t('Zee · B', 'Mar · B'), () => {
        close();
        ctx.openSea();
      }).className = 'game-sea';
    button(t('Spotboek', 'Bitácora'), album);
    button(t('Krabben', 'Cangrejos'), () => visit(cross));
    button(t('De bagageband', 'La cinta de equipaje'), story);
    for (const v of [shop, home, stall]) button(v.name, () => visit(v));
    button('Radio', radio);
    button(t('Instellingen', 'Ajustes'), settings);
    text(
      t(
        'F: actie · Esc: terug · M: kaart. Alle opdrachten, personages en verkooppunten zijn fictief.',
        'F: acción · Esc: volver · M: mapa. Las tareas, los personajes y los puestos de venta son ficticios.',
      ),
    );
    const dorm = ctx.interiors?.returnPoint('segunda-almohada');
    const local=ctx.interiors?.restaurant;
    if (local && !p.busy) button(t('Route · ','Ruta · ')+local.nombre+' · Corrientazo',()=>go(ctx.interiors.destination(local)));
    if (dorm && !p.busy) button(t('Route · ','Ruta · ')+dorm.nombre+' · $12.000', () => go(ctx.interiors.destination(dorm)));
    const lodging = ctx.interiors?.returnPoint(s.returnTo);
    if (lodging && !p.busy && !p.passenger)
      button(t('Terug · ', 'Volver · ')+lodging.nombre, () => {
        close();
        ctx.interiors.resume(lodging);
      });
    if (s.home)
      button(t('Terug naar huis', 'Volver a casa'), () => {
        close();
        bus.emit('teleport', { x: home.x, z: home.z, yaw: 0 });
      });
    button(t('Verder', 'Continuar'), close);
  }

  const rides = mobility(ctx, {show, close, button, text, money, go, shop, state:()=>s, destinations:[airport, shop, stall, ...spots]});
  function showPhone(title) {
    show(title);
    // Al volver a conducir, espacio frena en vez de pulsar de nuevo el botón del HUD.
    // El panel de juego no añade una parada al tabulador; sus botones siguen accesibles.
    if (returnFocus?.matches('button') && u.root.contains(returnFocus)) {
      u.root.tabIndex=-1;
      returnFocus=u.root;
    }
  }
  const phone = celular(ctx,{stall,show:showPhone,button,text,money,go,notify,visible:title=>screen===title});
  const hotelJob = () => s.job && target() === hotel && ctx.interiors?.near()?.id === hotel.id;
  // Teclado, mando y botón táctil consultan la misma prioridad.
  function interaction() {
    if (focus?.delivery && distance(p,focus)<9) return {label:phone.label,run:phone.menu};
    const jobLabel = () => s.job.loaded ? t('Afleveren', 'Entregar') : t('Ophalen', 'Recoger');
    if (hotelJob()) return { label: jobLabel(), run: complete };
    if (ctx.interiors?.near()) return { label: ctx.interiors.label(), run: () => ctx.interiors.enter() };
    if (ctx.busride?.canBoard()) return { label: t('In de bus stappen', 'Subir al bus'), run: () => ctx.busride.board() };
    if (ctx.futbol?.near()) return { label: t('Voetballen', 'Jugar fútbol'), run: () => ctx.futbol.open() };
    if (ctx.baile?.near()) return { label: t('Dansen', 'Bailar'), run: () => ctx.baile.open() };
    if (rides.nearby()) return { label: t('Voertuig', 'Vehículo'), run: rides.open };
    const v = target();
    let label;
    if (near(v) && (sites.includes(v) || s.job || v === hotel || v === kitchen)) {
      label = [shop, home, stall].includes(v) ? t('Kopen', 'Comprar')
        : s.job ? jobLabel() : spots.includes(v) ? t('Foto maken', 'Tomar foto') : t('Praten', 'Hablar');
    }
    return { label, run: objective };
  }
  function action() {
    return interaction().run();
  }
  function objective() {
    const v = target();
    if (focus && !near(v)) {
      map();
      return;
    }
    if ((focus || (!s.job && [shop, home].includes(v))) && sites.includes(v)) return visit(v);
    if (s.job && near(v)) return complete();
    show(t('Werk', 'Trabajo'));
    work();
  }
  let zoom = 1;
  const districts = world.places.filter(
    (v) => v.name && /^place=(neighbourhood|suburb|village|locality|town|city)$/.test(v.kind),
  );
  u.search.onclick = search;
  u.zoom.onclick = () => {
    zoom = Math.min(4, zoom * 2);
  };
  u.out.onclick = () => {
    zoom = Math.max(0.25, zoom / 2);
  };
  u.expand.onclick = map;
  u.ride.onclick = ctx.drive.toggle;
  u.net.onclick = () => ctx.openNet();
  u.task.onclick = () => {
    if (s.job && !focus) {
      show(jobName(s.job));
      work();
    } else action();
  };
  bus.on('exit', () => {
    refresh = 0;
  });
  bus.on('enter', () => {
    refresh = 0;
  });
  u.map.onclick = map;
  u.menu.onclick = menu;
  function toggle() {
    screen ? close() : menu();
  }
  function move(step) {
    const buttons = [...panel.querySelectorAll('button:enabled,input')].filter((e) => !e.hidden);
    const i = buttons.indexOf(document.activeElement);
    buttons[(i + step + buttons.length) % buttons.length]?.focus();
  }
  addEventListener(
    'keydown',
    (e) => {
      if (ctx.plaza || ctx.vuelo) {
        if (e.code === 'Escape' && !e.repeat) (ctx.plaza || ctx.vuelo).salir();
        if (e.code === 'KeyB') e.stopImmediatePropagation();
        return;
      }
      if (ctx.tanqueo?.abierto) return;
      if (ctx.netOpen) {
        if (e.code === 'Escape') ctx.openNet();
        return;
      }
      // Bailando, Esc deja de bailar; el módulo de baile se encarga.
      if (ctx.player.busy === 'baile' || ctx.player.busy === 'futbol' || ctx.futbol?.panelOpen) return;
      if (e.code === 'Escape' && document.querySelector('#water-close')) {
        document.querySelector('#water-close').click();
        return;
      }
      if (e.target.tagName === 'INPUT' && !['Escape', 'Tab'].includes(e.code) && e.target.type !== 'range') return;
      if (screen && e.code === 'Tab') {
        e.preventDefault();
        move(e.shiftKey ? -1 : 1);
        return;
      }
      if (
        screen &&
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'Space'].includes(e.code) &&
        e.target.tagName !== 'BUTTON'
      ) {
        e.stopImmediatePropagation();
        return;
      }
      if (screen && e.code.startsWith('Arrow')) {
        e.stopImmediatePropagation();
        const map=panel.querySelector('.game-map');
        if(map && !e.shiftKey) {
          e.preventDefault();
          map.nudge(+(e.code==='ArrowRight')-+(e.code==='ArrowLeft'),+(e.code==='ArrowDown')-+(e.code==='ArrowUp'));
        } else if (['ArrowUp', 'ArrowDown'].includes(e.code)) {
          e.preventDefault();
          move(e.code === 'ArrowUp' ? -1 : 1);
        }
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Escape' && !screen && ctx.interiors?.resting) ctx.interiors.closeBedroom();
      else if (e.code === 'Escape') ctx.baile?.escape?.() || toggle();
      else if (e.code === 'KeyP') screen ? panel.querySelector('.game-automatic')?.click() : pilot();
      else if (e.code === 'KeyM') screen ? close() : map();
      else if (e.code === 'KeyF' && !screen && !ctx.player.busy) action();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  let held = [], confirmPilot;
  function pad() {
    if (document.querySelector('dialog.inicio[open]')) {
      held=Array.from(navigator.getGamepads?.()?.[0]?.buttons ?? [], b=>b.pressed);
      return;
    }
    const buttons = navigator.getGamepads?.()?.[0]?.buttons ?? [];
    const edge = (i) => !!buttons[i]?.pressed && !held[i];
    if (ctx.player.busy === 'futbol' || ctx.futbol?.panelOpen) {
      confirmPilot = null;
      ctx.futbol.pad(edge);
      held = buttons.map(b => b.pressed);
      return;
    }
    // A también es el freno de mano: confirmar el piloto al soltar, no al pulsar.
    if (confirmPilot && !buttons[0]?.pressed) {
      if (screen && document.activeElement===confirmPilot) confirmPilot.click();
      confirmPilot=null;
    }
    if (edge(9)) ctx.baile?.escape?.() || toggle();
    else if (edge(8)) screen ? close() : map();
    else if (screen) {
      const map=panel.querySelector('.game-map');
      if(map && (edge(14)||edge(15)||edge(4)||edge(5))) map.nudge(+edge(15)-+edge(14),+edge(5)-+edge(4));
      else if (edge(1)) close();
      else if (edge(12) || edge(13)) move(edge(12) ? -1 : 1);
      else if (edge(0) && document.activeElement.matches('.game-automatic')) confirmPilot=document.activeElement;
      else if (edge(0) && document.activeElement.tagName === 'BUTTON' && panel.contains(document.activeElement))
        document.activeElement.click();
      else if ((edge(14) || edge(15)) && document.activeElement.type === 'range') {
        const el = document.activeElement;
        el.value = +el.value + (edge(14) ? -1 : 1);
        el.oninput();
      }
    } else if (edge(15)) pilot();
    else if (edge(2) && !ctx.player.busy) {
      ctx.input.action = false;
      action();
    }
    held = buttons.map((b) => b.pressed);
  }
  const two = (n) => String(Math.floor(n)).padStart(2, '0');
  function displayStats() {
    u.stats.textContent = money(s.cash) + ' · ' + two(clock.hours) + ':' + two((clock.hours % 1) * 60) +
      (s.energy < 25 ? '\n' + t('Energie', 'Energía') + ' ' + Math.round(s.energy) + '%' : '');
  }
  const combustible=tanqueo(ctx,()=>s,save,go,true);
  function update(dt) {
    combustible.actualizar(dt);
    phone.update();
    if (focus?.delivery && !s.delivery) focus=null;
    if(bound && bound===auto.destination && distance(bound,target())>.1) auto.park();
    halt.hidden=!auto.active || !!screen;
    if(!halt.hidden) {
      const label=t('Stop','Parar')+shortcut();
      if(halt.textContent!==label) halt.textContent=label;
    }
    rides.update();
    pad();
    if ((toast -= dt) <= 0 && u.notice.textContent) u.notice.textContent = '';
    if (screen) return;
    if (!ctx.drive.source && !s.job && !focus && !crabTime && !ctx.netOpen) ctx.trackSpot();
    if (s.job) s.job.time += dt;
    if (s.home) {
      s.seconds += dt;
      while (s.seconds >= 600) {
        s.seconds -= 600;
        const old = s.cash;
        instalment(s);
        if (old !== s.cash)
          bus.emit('money', { amount: s.cash - old, balance: s.cash, reason: t('Hypotheek', 'Hipoteca') });
        save();
      }
    }
    if (!ctx.interiors?.resting) s.energy = Math.max(0, s.energy - dt * 0.045);
    if (crabTime > 0) {
      if (!near(cross) || Math.abs(p.speed) > 0.5) crabTime = 8;
      else if ((crabTime -= dt) <= 0) {
        s.crabs = true;
        save();
        focus = null;
        notify(t('Krabben veilig!', '¡Cangrejos a salvo!'));
      }
    }
    if ((checkpoint += dt) > 10) {
      // No caducar una partida activa por el reloj o la energía de una pestaña oculta.
      if (!document.hidden) save();
      checkpoint = 0;
    }

    if ((refresh -= dt) > 0) return;
    refresh = 0.15;
    const v = rides.destination ?? target(),
      route = draw(u.mini, v, false, [], zoom),
      aim = route.find((n) => distance(p, n) > 32) ?? v;
    const angle = Math.atan2(aim.x - p.x, p.z - aim.z) + p.yaw;
    const arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][((Math.round((angle * 4) / Math.PI) % 8) + 8) % 8];
    const meters = Math.round(distance(p, v));
    const walking = p.mode === 'voet',
      parked = ctx.drive.parked;
    const canEnter = walking && parked && !parked.wet && distance(p, parked) <= 4 && ctx.drive.space.free(parked);
    u.root.classList.toggle('game-wet', !!p.busy);
    u.ride.querySelector('path').setAttribute('d', walking ? u.paths.foot : u.paths.car);
    u.ride.ariaLabel = u.ride.title = walking ? t('Instappen · E', 'Subir · E') : t('Uitstappen · E', 'Bajar · E');
    u.ride.disabled = !!p.busy;
    const road = ctx.drive.space.at(p.x, p.z);
    const district = districts.reduce((a, b) => (!a || distance(p, b) < distance(p, a) ? b : a), null);
    u.street.textContent = road?.name || 'San Andrés';
    u.district.textContent = district?.name === u.street.textContent ? '' : district?.name || 'San Andrés';
    u.map.ariaLabel = t('Kaart', 'Mapa');
    displayStats();
    u.speed.textContent = p.mode === 'voertuig' ? String(Math.round(Math.abs(p.speed) * 3.6)) : '';
    const coast = () =>
      p.mode === 'voet' && [
        [12, 0],
        [-12, 0],
        [0, 12],
        [0, -12],
      ].some(([x, z]) => !world.onLand(p.x + x, p.z + z));
    const hint = (label, key, fn) => {
      u.context.hidden = false;
      u.context.textContent = label + (matchMedia('(pointer: coarse)').matches ? '' : ' · ' + key);
      u.context.onclick = fn;
    };
    u.context.hidden = true;
    if (!p.busy) {
      const choice = p.passenger ? null : interaction();
      if (p.passenger) hint(t('Uitstappen','Bajar'), 'E', ctx.drive.toggle);
      else if (choice.label) hint(choice.label, 'F', action);
      else if (canEnter) hint(t('Instappen', 'Subir'), 'E', ctx.drive.toggle);
      else if (coast()) hint(t('Duiken', 'Bucear'), 'B', ctx.openSea);
    }
    const j = s.job;
    const title = rides.destination ? 'Taxi · '+v.name : focus
      ? t('Op weg', 'En ruta')
      : j
        ? jobName(j) + ' · ' + (j.loaded ? '2/2' : '1/2') + ' · ' + Math.floor(j.time) + ' s'
        : v === shop
          ? t('Koop een tweewieler', 'Compra una moto')
          : v === home
            ? t('Koop je studio', 'Compra tu vivienda')
            : t('Kies werk', 'Elige trabajo');
    const range = meters < 1000 ? meters + ' m' : (meters / 1000).toFixed(1).replace('.', ',') + ' km';
    u.task.textContent =
      (crabTime > 0 ? t('Blijf staan ', 'No te muevas ') + Math.ceil(crabTime) + ' s' : title) +
      ' · ' +
      arrow +
      ' ' +
      range;
    u.task.title = v.name + ' · F';
  }
  update(0);
  return {
    update,
    get balance() {
      return s.cash;
    },
    get state() { return ctx.test ? s : undefined; },
    ...(ctx.test
      ? {
          target,
          plaza,
          action,
          menu,
          story,
          map,
        }
      : {}),
  };
}