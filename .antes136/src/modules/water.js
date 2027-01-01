import {
  chart,
  navigable,
  clamp,
  dive,
  breathe,
  bay,
  closed,
  cast,
  line,
  settle,
  nearby,
  profile,
} from '../water/model.js';
import { panel } from '../water/panel.js';
import { skiff, wake, tackle, dispose } from '../water/shapes.js';
import { reef } from '../water/reef.js';
import { inside } from '../world.js';

export function create(ctx) {
  const { world, player, camera, scene, t, bus } = ctx;
  const schools = world.places.filter((p) => p.kind === 'sport=scuba_diving');
  const place = (name) => world.places.find((p) => p.name === name);
  const docks = [place('Muelle Toninos'), place("Nene's Marina")],
    islands = [place('Johnny Cay'), place('El Acuario')];
  const west = world.places.find((p) => p.id === 'n3166634771'),
    piscina = place('La Piscinita');
  const control = {},
    ui = panel(ctx, control),
    { text, button, select } = ui;
  let arrival = 0,
    spray,
    sea,
    loading,
    open = false,
    mode = '',
    where = '',
    anchor,
    origin,
    site,
    sub,
    boat,
    rod,
    fish,
    tank = false,
    night = false,
    torch = false;
  let school = schools.findIndex((p) => p.name === 'Barco Hundido'),
    dock = 0,
    goal = 0,
    depth = dive(),
    notice = '',
    until = 0,
    time = 0,
    pitch = 0,
    photoTarget,
    trip = false;
  const p = {},
    journal = [],
    tasks = new Set(),
    ledger = new Set();
  let localMoney = false,
    cash = 100000,
    stars = 0,
    serial = 0,
    ac,
    noise,
    filter,
    gain;
  const month = ctx.test ? 5 : new Date().getMonth() + 1;
  const session = ctx.test ? 'test' : (globalThis.crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  const uid = () => `water:${session}:${++serial}`;
  const logKey = 'quyca:water:photos';
  let restored = false;
  function restorePhotos() {
    if (restored || ctx.test) return;
    restored = true;
    try {
      const list = JSON.parse(localStorage.getItem(logKey) ?? '[]');
      if (Array.isArray(list))
        for (const f of list.slice(0, 36))
          if (typeof f?.url === 'string' && f.url.startsWith('data:image/jpeg;base64,')) journal.push(f);
    } catch {
      /* Privémodus: het sessielogboek blijft beschikbaar. */
    }
  }

  const labels = () => ({
    parrot: t('Papegaaivis', 'Pez loro'),
    angel: t('Keizersvis', 'Pez ángel'),
    turtle: t('Schildpad', 'Tortuga'),
    lion: t('Koraalduivel', 'Pez león'),
    ray: t('Rog', 'Raya'),
    shark: t('Verpleegsterhaai', 'Tiburón nodriza'),
    eel: t('Murene', 'Morena'),
    barracuda: 'Barracuda',
    grunt: t('Knorvis', 'Ronco'),
    snapper: t('Snapper', 'Pargo'),
    jack: t('Horsmakreel', 'Jurel'),
  });
  function message(s) {
    notice = s;
    until = time + 4;
  }
  function earn(e) {
    if (ledger.has(e.id)) return;
    ledger.add(e.id);
    cash += e.amount;
    bus.emit('earn', { ...e, reason: labels()[e.reason] ?? e.reason });
  }
  function pay(amount, reason, go) {
    let answered = false;
    function done(ok) {
      if (answered) return;
      answered = true;
      if (ok) {
        cash -= amount;
        go();
      } else message(t('Te weinig geld', 'Saldo insuficiente'));
    }
    bus.emit('buy', { id: uid(), amount, reason, done });
    if (!answered) {
      localMoney = true;
      done(cash >= amount);
    }
  }
  function audio() {
    if (ctx.test || ac || !window.AudioContext) return;
    ac = new AudioContext();
    noise = ac.createBufferSource();
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
      a = buf.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    noise.buffer = buf;
    noise.loop = true;
    filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 310;
    gain = ac.createGain();
    gain.gain.value = 0;
    noise.connect(filter).connect(gain).connect(ac.destination);
    noise.start();
  }
  const keys = {};
  addEventListener('keydown', (e) => {
    if (mode) keys[e.code] = true;
  });
  addEventListener('keyup', (e) => delete keys[e.code]);
  addEventListener('blur', () => {
    for (const k in keys) delete keys[k];
    for (const k in control) control[k] = false;
  });
  function safe(at) {
    return nearby(
      world,
      at,
      true,
      0,
      (x, z) =>
        [
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ].every(([a, b]) => world.onLand(x + a, z + b)) &&
        !world.buildings.some(
          (b) => Math.abs(x - b.ring[0][0]) < 130 && Math.abs(z - b.ring[0][1]) < 130 && inside(x, z, b.ring),
        ),
    );
  }
  function floatable(x, z) {
    return navigable(sea, x, z);
  }
  function water(at) {
    return nearby(world, at, false);
  }
  function setMode(next) {
    mode = next;
    player.busy = 'water';
    player.mode = next;
    open = false;
    p.speed = 0;
    for (const k in control) control[k] = false;
  }
  function dry() {
    sub?.close();
    sub = null;
    player.underwater = 0;
    if (gain) gain.gain.setTargetAtTime(0, ac.currentTime, 0.09);
  }
  function home(at = anchor) {
    if (mode === 'duik' && depth.depth > 0) {
      depth.rescue = true;
      depth.finish = true;
      return;
    }
    const land = safe(at) ?? anchor;
    if (!land) return;
    dry();
    if (boat) dispose(boat);
    if (rod) dispose(rod);
    boat = rod = fish = spray = null;
    arrival = 0;
    trip = tank = false;
    mode = '';
    open = false;
    const dest = { ...land, yaw: 0 };
    Object.assign(player, dest, { y: ctx.drive.space.ground(land.x, land.z), speed: 0, busy: false, mode: 'voet' });
    bus.emit('teleport', dest);
    display();
  }
  function enter(at, name = '', diving = false) {
    origin = { x: at.x, z: at.z };
    site = profile(sea, origin, name);
    depth = dive();
    pitch = diving ? -0.23 : -0.36;
    torch = night;
    if (boat) boat.visible = false;
    setMode(diving ? 'duik' : 'zwem');
    Object.assign(p, origin, { yaw: site.type === 'wall' ? 0.22 : 0 });
    if (!diving) depth.depth = 0.45;
    display();
  }
  function start(at, action) {
    const land = safe(at);
    if (!land || (at === player && Math.hypot(at.x - land.x, at.z - land.z) > 80)) {
      message(t('Geen veilige kust', 'Sin costa segura'));
      return;
    }
    anchor = land;
    where = at.name ?? t('Strand', 'Playa');
    const spot =
      action === 'boat'
        ? nearby(
            world,
            land,
            false,
            30,
            (x, z) =>
              floatable(x, z) &&
              [
                [12, 0],
                [-12, 0],
                [0, 12],
                [0, -12],
              ].every(([u, v]) => !world.onLand(x + u, z + v)),
          )
        : water(land);
    if (!spot || Math.hypot(spot.x - land.x, spot.z - land.z) > 180) {
      message(t('Ga dichter naar zee', 'Acércate al mar'));
      return;
    }
    const yaw = at === piscina || at === west ? Math.PI / 2 : Math.atan2(land.x - spot.x, land.z - spot.z);
    if (action === 'swim') {
      enter({ x: spot.x - Math.sin(yaw) * 9, z: spot.z - Math.cos(yaw) * 9 });
      if (world.onLand(p.x, p.z)) enter(spot);
      p.yaw = yaw;
      return;
    }
    if (action === 'shore') {
      if (bay(land.x, land.z)) {
        message(t('Visverbod in de baai', 'Prohibido en la bahía'));
        return;
      }
      Object.assign(p, land, { yaw });
      setMode('voet');
      fish = { phase: 'ready' };
      display();
      return;
    }
    const diving = action === 'school';
    pay(
      diving ? 18000 : 12000,
      diving ? t('Duikschool', 'Escuela de buceo') : t('Boothuur', 'Alquiler de lancha'),
      () => {
        trip = diving;
        const target = diving ? water(schools[school]) : spot;
        Object.assign(p, target, { yaw: diving ? 0 : yaw });
        if (diving) where = schools[school].name;
        // De lange transfer is ingekort; vaar de laatste meters tot de duikboei.
        if (diving) {
          for (let distance = 2; distance <= 36; distance += 2) {
            if (!floatable(target.x, target.z + distance) || world.onLand(target.x, target.z + distance)) break;
            arrival = distance;
          }
          p.z += arrival;
        }
        boat = skiff();
        spray = wake();
        boat.add(spray);
        scene.add(boat);
        setMode('boot');
        display();
      },
    );
  }
  function book() {
    restorePhotos();
    ui.reset(true);
    text(t('Seaflower · Logboek', 'Seaflower · Bitácora'), 'strong');
    text(
      t('Speldiepte, geen navigatiekaart', 'Profundidades de juego, no usar para navegación') +
        ' · AWS Terrain Tiles / Mapzen · NOAA ETOPO1 · USGS GMTED2010, SRTM · Allen Coral Atlas CC BY 4.0 · © OpenStreetMap',
    );
    text(t('Respect', 'Respeto') + ` ★ ${stars} · ` + t('Beheer', 'Conservación') + ` ${tasks.size}/3`);
    for (const f of journal) {
      const el = text(`${f.site} · ${labels()[f.kind]} · ${f.depth} m`);
      if (f.url) {
        const img = document.createElement('img');
        img.src = f.url;
        el.prepend(img);
      }
    }
    button('back', t('Terug', 'Volver'), display);
  }
  function photo() {
    if (!photoTarget) {
      message(t('Richt op een dier', 'Apunta a un animal'));
      return;
    }
    const kind = photoTarget;
    let url;
    if (ctx.renderer) {
      const canvas = document.createElement('canvas');
      canvas.width = 240;
      canvas.height = 135;
      ctx.renderer.render(scene, camera);
      canvas.getContext('2d').drawImage(ctx.renderer.domElement, 0, 0, 240, 135);
      url = canvas.toDataURL('image/jpeg', 0.77);
    }
    restorePhotos();
    journal.unshift({ url, kind, site: where, depth: depth.depth.toFixed(1) });
    if (journal.length > 36) journal.pop();
    if (!ctx.test)
      try {
        localStorage.setItem(logKey, JSON.stringify(journal));
      } catch {
        /* Alleen deze sessie. */
      }
    if (kind === 'lion') task('lion');
    bus.emit('found', { id: 'foto-' + kind, kind: 'onderwater', name: labels()[kind] });
    message(t('Foto bewaard: ', 'Foto guardada: ') + labels()[kind]);
  }
  function task(key) {
    if (tasks.has(key)) return;
    tasks.add(key);
    stars++;
    earn({ id: uid(), amount: 4500, reason: t('Rifbeheer', 'Cuidado del arrecife') });
    display();
  }
  function work(key) {
    const obj = sub?.[key];
    if (!obj) return;
    if (
      Math.hypot(p.x - origin.x - obj.position.x, p.z - origin.z - obj.position.z, depth.depth + obj.position.y) >
      5
    ) {
      message(t('Zwem naar de bodem, 4 m noord van de boei', 'Ve al fondo, 4 m al norte de la boya'));
      return;
    }
    obj.visible = key === 'plant';
    task(key);
  }
  function fishing() {
    if (bay(p.x, p.z)) {
      message(t('Visverbod in de baai', 'Prohibido pescar en la bahía'));
      return;
    }
    fish = { phase: 'ready' };
    p.speed = 0;
    display();
  }
  const load = async () =>
    (sea ??= await (loading ??= fetch(world.base + 'diepte.bin')
      .then((r) => r.arrayBuffer())
      .then((b) => chart(new Uint8Array(b)))));
  let wading = false;
  bus.on('water:enter', async (at) => {
    if (wading || mode || player.busy) return;
    wading = true;
    try {
      await load();
      if (!player.busy && !mode && player.mode === 'voet' && Math.hypot(player.x - at.x, player.z - at.z) < 8) {
        audio();
        start({ x: at.x, z: at.z }, 'swim');
      }
    } catch {
      loading = null;
      message(t('Diepte laden mislukt', 'Error al cargar profundidad'));
    }
    wading = false;
  });
  function display() {
    ui.reset();
    if (!mode && !open) {
      button('menu', matchMedia('(pointer: coarse)').matches ? t('Zee', 'Mar') : t('Zee · B', 'Mar · B'), async () => {
        if (player.busy) return;
        audio();
        try {
          await load();
          if (!player.busy) {
            open = true;
            display();
          }
        } catch {
          loading = null;
          message(t('Diepte laden mislukt', 'Error al cargar profundidad'));
        }
      });
      return;
    }
    if (open) {
      ui.reset(true);
      text(t('San Andrés · Aan zee', 'San Andrés · En el mar'), 'strong');
      if (localMoney) text(t('Lokaal saldo: ', 'Saldo local: ') + `$${cash}`);
      text(
        t(
          'Snorkel vanaf de kust of reis naar een zwemtrap. Niets aanraken of voeren.',
          'Nada desde la costa o viaja a una escalera. No toques ni alimentes a los animales.',
        ),
      );
      button('here', t('Hier zwemmen', 'Nadar aquí'), () => start(player, 'swim'));
      button('west', 'West View', () => start(west, 'swim'));
      button('piscina', 'La Piscinita', () => start(piscina, 'swim'));
      text(
        t(
          'Duikschool · overtocht + uitrusting $18.000. Spel, geen duiktraining.',
          'Escuela de buceo · traslado y equipo $18.000. Juego, no es formación de buceo.',
        ),
      );
      select(
        'site',
        schools.map((s, i) => [i, s.name + (s.name === 'Barco Hundido' ? (s.x > 0 ? ' E' : ' W') : '')]),
        school,
        (v) => (school = +v),
      );
      button('night', night ? t('Nacht', 'Noche') : t('Dag', 'Día'), () => {
        night = !night;
        display();
      });
      button('school', t('Boot naar boei', 'Lancha a la boya'), () => start(docks[dock], 'school'));
      text(t('Zelf varen · huur $12.000', 'Navegar · alquiler $12.000'));
      select(
        'dock',
        docks.map((d, i) => [i, d.name]),
        dock,
        (v) => (dock = +v),
      );
      button('rent', t('Huur boot', 'Alquilar'), () => start(docks[dock], 'boat'));
      button('shore', t('Vissen · La Piscinita', 'Pesca · La Piscinita'), () => start(piscina, 'shore'));
      button('local', t('Hier vissen', 'Pescar aquí'), () => {
        if (!bay(player.x, player.z)) start(player, 'shore');
        else message(t('Visverbod in de baai', 'Prohibido en la bahía'));
      });
      button('log', t('Logboek', 'Bitácora'), book);
      button('close', t('Sluiten', 'Cerrar'), () => {
        open = false;
        display();
      });
      return;
    }
    if (!fish && (!trip || mode !== 'boot')) ui.stick();
    const hold = (id, label) => button(id, label, null, true);
    if (fish) {
      if (fish.phase === 'ready') {
        ui.reset(true);
        text(t('Don Joel, oude visser (fictief)', 'Don Joel, viejo pescador (ficticio)'), 'strong');
        text(
          t(
            '“Werp uit, wacht tot hij bijt en trek dan meteen. Vier de lijn bij hoge spanning. Houd haar tussen 23 en 82%.”',
            '“Lanza, espera la picada y tira enseguida. Suelta si se tensa mucho. Mantén la tensión entre 23 y 82%.”',
          ),
        );
        text(
          t(
            'CORALINA · stand 31-12-2026 · spelregels, geen viskaart. Geen visserij in de baai, geen harpoen voor toeristen. Papegaaivis, schildpad en haai altijd terug. Caracol pala gesloten 1 juni t/m 31 oktober, kreeft en krab 1 april t/m 31 juli.',
            'CORALINA · consulta 31-12-2026 · reglas de juego, no es carta de pesca. Prohibido pescar en la bahía y usar arpón como turista. Pez loro, tortuga y tiburón siempre se liberan. Vedas: caracol pala 1 junio a 31 octubre, langosta y cangrejo 1 abril a 31 julio.',
          ),
        );
        const seasonal = [
          ['conch', 'Caracol pala'],
          ['lobster', t('Kreeft', 'Langosta')],
          ['crab', t('Krab', 'Cangrejo')],
        ].filter(([k]) => closed(k, month));
        if (seasonal.length)
          text(t('Nu gesloten: ', 'En veda ahora: ') + seasonal.map(([, name]) => name).join(', '));
        for (const isRod of [true, false])
          button(isRod ? 'rod' : 'hand', isRod ? t('Hengel', 'Caña') : t('Handlijn', 'Línea de mano'), () => {
            fish = cast(
              uid(),
              isRod,
              sea.depth(p.x - Math.sin(p.yaw) * 35, p.z - Math.cos(p.yaw) * 35),
              ctx.clock.hours,
              p.x,
              month,
              ctx.test ? () => 0 : Math.random,
            );
            rod = tackle(isRod);
            scene.add(rod);
            display();
          });
      } else if (fish.phase === 'caught') {
        const finish = (sell) => {
          if (settle(fish, sell, earn)) {
            if (!sell) stars++;
            message(sell ? `+$${fish.amount}` : t('Vrijgelaten +1 ★', 'Liberado +1 ★'));
            fishing();
          }
        };
        button('release', t('Terugzetten +1 ★', 'Liberar +1 ★'), () => finish(false));
        if (!fish.protected) button('sell', t('Verkoop', 'Vender') + ` $${fish.amount}`, () => finish(true));
      } else if (fish.phase === 'lost') button('retry', t('Opnieuw', 'Reintentar'), fishing);
      else hold('pull', t('Trek · spatie', 'Tira · espacio'));
      if (boat)
        button('sail', t('Varen', 'Navegar'), () => {
          if (rod) dispose(rod);
          rod = fish = null;
          display();
        });
    } else if (mode === 'boot') {
      if (trip) {
        if (!tank)
          button('tank', t('Fles, vest en masker om', 'Equipar botella, chaleco y máscara'), () => {
            p.z -= arrival;
            arrival = 0;
            p.speed = 0;
            tank = true;
            display();
          });
        else button('dive', t('Duik', 'Bucear'), () => enter(p, where, true));
      } else {
        select(
          'goal',
          islands.concat(docks).map((d, i) => [i, d.name]),
          goal,
          (v) => (goal = +v),
        );
        button('moor', t('Aanmeren', 'Atracar'), () => {
          const land = nearby(world, p, true);
          if (land && Math.hypot(p.x - land.x, p.z - land.z) < 85 && Math.abs(p.speed) < 3) home(land);
          else message(t('Binnen 85 m, langzamer dan 3 m/s', 'A menos de 85 m y 3 m/s'));
        });
        button('fish', t('Vissen', 'Pesca'), fishing);
        button('swim', t('Snorkel', 'Esnórquel'), () => enter(p));
      }
    } else {
      hold('up', '↑ R');
      hold('down', '↓ F');
      hold('lookUp', '↗');
      hold('lookDown', '↘');
      button('photo', t('Foto', 'Foto'), photo);
      button('lamp', t('Lamp', 'Luz'), () => (torch = !torch));
      if (!tasks.has('trash')) button('trash', t('Afval rapen', 'Recoger basura'), () => work('trash'));
      if (!tasks.has('plant')) button('plant', t('Koraal planten', 'Plantar coral'), () => work('plant'));
      if (boat)
        button('return', t('Naar boot', 'A la lancha'), () => {
          if (mode === 'duik' && depth.depth > 0) depth.rescue = true;
          else board();
        });
    }
    button('home', t('Terug naar wal', 'Volver a tierra'), () => home());
  }
  function board() {
    dry();
    Object.assign(p, origin);
    boat.visible = true;
    setMode('boot');
    display();
  }
  function update(dt) {
    time += dt;
    const pad = ui.gamepad(mode || open),
      input = ctx.input;
    let hint = '';
    if (mode) {
      const sailing = mode === 'boot',
        wet = mode === 'zwem' || mode === 'duik';
      const steer = control.steer || pad.steer || input.steer || Number(!!keys.KeyD) - Number(!!keys.KeyA);
      const gas =
        control.gas || pad.gas || input.throttle - input.brake || Number(!!keys.KeyW) - Number(!!keys.KeyS);
      const axis =
        Number(!!(control.down || keys.KeyF || input.down || pad.down)) - Number(!!(control.up || keys.KeyR || input.up || pad.up));
      if (sailing && arrival) {
        const delta = Math.min(arrival, dt * Math.min(12, arrival + 1));
        arrival -= delta;
        p.z -= delta;
        p.speed = arrival ? delta / (dt || 1) : 0;
      }
      if ((!fish && !trip) || wet) {
        p.yaw -= steer * dt * (sailing ? 0.95 : 1.55);
        p.speed += ((sailing ? 19 : 3.7) * gas - p.speed) * Math.min(1, dt * (sailing ? 0.77 : 4));
        const x = p.x - Math.sin(p.yaw) * p.speed * dt,
          z = p.z - Math.cos(p.yaw) * p.speed * dt;
        if (
          (x === p.x && z === p.z) ||
          ((!wet || site.bottom(x, z) > depth.depth + 0.55) &&
            Math.abs(x) < 6000 &&
            Math.abs(z) < 8100 &&
            !world.onLand(x, z) &&
            (!sailing || floatable(x, z)))
        ) {
          p.x = x;
          p.z = z;
        } else {
          p.speed = 0;
          const land = mode === 'zwem' && gas > 0 && nearby(world, p, true);
          const out = land && [land.x - p.x, land.z - p.z];
          // Zwem je naar het strand, dan loop je vanzelf de zee uit.
          if (out && Math.hypot(...out) < 18 && -Math.sin(p.yaw) * out[0] - Math.cos(p.yaw) * out[1] > 0) {
            home({ x: land.x, z: land.z });
            return;
          }
          if (gas) message(t('Kust of rif: draai om', 'Costa o arrecife: gira'));
        }
      }
      const sx = Math.sin(p.yaw),
        sz = Math.cos(p.yaw);
      let trim = 0, bank = 0;
      // El terreno se actualiza antes del movimiento, incluso al cambiar de costa.
      if (wet || sailing) {
        const { height, focus } = ctx.sea;
        const { x, z } = p;
        focus(x, z);
        p.y = height(x, z);
        // Proa y popa a dos metros del centro; estribor y babor a uno.
        trim = Math.atan((height(x - 2*sx, z - 2*sz) - height(x + 2*sx, z + 2*sz)) / 4);
        bank = Math.atan((height(x + sz, z - sx) - height(x - sz, z + sx)) / 2);
      }
      if (wet) {
        const h = site.bottom(p.x, p.z);
        if (mode === 'duik') {
          breathe(depth, dt, axis, h);
          if (depth.started && !depth.depth) {
            if (depth.finish) home();
            else {
              board();
              update(0);
            }
            message(t('Weer boven · duik voltooid', 'En superficie · fin del buceo'));
            return;
          }
          hint = `${where} · ${depth.depth.toFixed(1)} m / ${h.toFixed(1)} m · ${depth.air.toFixed(0)} bar · ↑ ${Math.max(0, depth.rate).toFixed(1)} m/s`;
          hint +=
            '\n' +
            (depth.rescue
              ? t('Buddy helpt omhoog', 'Ascenso asistido')
              : depth.air < 45
                ? t('Weinig lucht, stijg op', 'Poco aire, asciende')
                : t('F dalen · R rustig stijgen', 'F bajar · R subir despacio'));
          if (depth.stop > 0) hint += ' · ' + t('Stop op 5 m', 'Parada a 5 m') + ` ${Math.ceil(depth.stop)} s`;
        } else {
          depth.depth = clamp(depth.depth + axis * dt, 0, Math.min(2.6, h - 0.52));
          hint =
            `${where} · ${depth.depth.toFixed(1)} m · ` + t('R ademhalen · F snorkel', 'R respirar · F esnórquel');
        }
        // Mantener la profundidad respecto a la ola y atenuar su efecto al bucear.
        const influence = clamp(2 - depth.depth, 0, 1);
        p.y = p.y * influence - depth.depth;
        pitch = clamp(
          pitch +
            dt *
              ((control.lookUp ? 1 : 0) -
                (control.lookDown ? 1 : 0) -
                pad.pitch +
                (keys.KeyI ? 1 : 0) -
                (keys.KeyK ? 1 : 0)),
          -1.36,
          0.8,
        );
        camera.position.set(p.x, p.y + (depth.depth ? 0 : 0.55), p.z);
        camera.rotation.set(pitch + trim * .2 * influence, p.yaw, bank * .15 * influence, 'YXZ');
        player.underwater = depth.depth;
        if (depth.depth) {
          if (!sub) {
            player.yaw = p.yaw;
            sub = reef(ctx, site, sea, origin, night);
            sub.trash.visible = !tasks.has('trash');
            sub.plant.visible = tasks.has('plant');
            if (gain) gain.gain.setTargetAtTime(0.12, ac.currentTime, 0.14);
          }
          photoTarget = sub.update(dt, { ...p, underwater: depth.depth }, torch);
          hint +=
            '\n' +
            (photoTarget ? labels()[photoTarget] + ' · ' : '') +
            (tasks.has('lion')
              ? t('Koraalduivel geteld ✓', 'Pez león registrado ✓')
              : t('Fotografeer een koraalduivel', 'Fotografía un pez león'));
        } else {
          dry();
          photoTarget = null;
        }
      } else {
        if (!sailing) p.y = ctx.drive.space.ground(p.x, p.z);
        if (boat) {
          spray.visible = Math.abs(p.speed) > 2;
          spray.scale.z = 0.85 + 0.08 * Math.sin(time * 11);
          boat.position.set(p.x, p.y, p.z);
          boat.rotation.set(trim, p.yaw, bank, 'YXZ');
        }
        if (fish) {
          camera.position.set(p.x - sx * (sailing ? 3 : 2), p.y + 2.55, p.z - sz * (sailing ? 3 : 2));
          camera.rotation.set(-0.21 + (sailing ? trim * .2 : 0), p.yaw, sailing ? bank * .15 : 0, 'YXZ');
          const phase = fish.phase;
          if (['bite', 'fight', 'wait'].includes(phase)) line(fish, dt, control.pull || keys.Space || pad.pull);
          if (rod) {
            rod.position.copy(camera.position);
            rod.quaternion.copy(camera.quaternion);
            rod.rotateX(fish.phase === 'bite' ? -0.09 : fish.tension * 0.16);
          }
          if (phase !== fish.phase && ['caught', 'lost'].includes(fish.phase)) {
            if (rod) dispose(rod);
            rod = null;
            display();
          }
          hint = {
            ready: '',
            wait: t('Wachten op beet…', 'Esperando la picada…'),
            bite: t('Beet! Trek nu!', '¡Picó! ¡Tira ya!'),
            lost: t('Ontsnapt', 'Se escapó'),
            fight:
              t('Spanning', 'Tensión') +
              ` ${Math.round(fish.tension * 100)}%  ▰  ${Math.round(fish.progress * 100)}%`,
            caught: labels()[fish.kind] + (fish.protected ? t(' · beschermd', ' · protegido') : ''),
          }[fish.phase];
        } else {
          camera.position.set(p.x + sx * 9, p.y + 5.1, p.z + sz * 9);
          camera.lookAt(p.x - sx * 3, p.y + 1 + 2 * trim, p.z - sz * 3);
          camera.rotateZ(bank * .12);
          const dest = islands.concat(docks)[goal],
            dx = dest.x - p.x,
            dz = dest.z - p.z,
            angle = Math.atan2(-dx, -dz) - p.yaw;
          hint = trip
            ? where +
              ' · ' +
              t('Duikschool', 'Escuela de buceo') +
              (arrival ? ' · ' + Math.ceil(arrival) + ' m' : '')
            : `${dest.name} · ${Math.round(Math.hypot(dx, dz))} m · ${Math.sin(angle) > 0 ? '←' : '→'} ${Math.round((Math.acos(Math.cos(angle)) * 180) / Math.PI)}°\n${p.speed.toFixed(1)} m/s · ${t('Diepte', 'Fondo')} ${sea.depth(p.x, p.z).toFixed(1)} m`;
        }
      }
      Object.assign(player, p, { busy: 'water', mode });
    }
    const info = time < until ? notice : hint;
    if (ui.meter.textContent !== info) ui.meter.textContent = info;
  }
  bus.on('lang', display);
  display();
  return { update, control };
}
