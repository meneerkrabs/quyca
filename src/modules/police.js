// Control de policía en un puesto de la Vía Circunvalar: sin casco en escúter o moto, alto y papeles.
// Amistoso y por procedimiento: como máximo una advertencia y una multa, nunca violencia.
import { people } from '../models/people.js';
import { checkpoint, createControl, step, settle, signal, verdict, shoulder, RADIUS, FINE } from '../police/model.js';
import { panel } from '../police/panel.js';
import { stand } from '../police/stand.js';

const LOOK = 13, // con gorra (del color de la camisa) y pantalón azul oscuro
  UNIFORM = 0x14264f;
const money = (n) => '$' + n.toLocaleString('es-CO');

export function create(ctx) {
  const { world, player: p, bus, t, clock } = ctx;
  const space = ctx.drive.space;
  const cp = checkpoint(world);
  // De pie en el hombrillo derecho; si está ocupado, el izquierdo y después más cerca de la vía.
  cp.officer = spot(cp, space);
  const right = (cp.officer.x - cp.x) * Math.cos(cp.yaw) - (cp.officer.z - cp.z) * Math.sin(cp.yaw);
  const show = stand(ctx, cp.officer, cp.yaw, Math.sign(right), space.ground);
  const ui = panel(ctx);
  const ctl = createControl();
  let crowd;
  people(ctx, 2).then((v) => {
    crowd = v;
  });
  const pose = () => ({ x: p.x, z: p.z, speed: p.speed, vehicle: p.vehicle, mode: p.mode, busy: p.busy || p.passenger });
  const buenos = () => (clock.hours < 12 ? 'Buenos días' : clock.hours < 19 ? 'Buenas tardes' : 'Buenas noches');
  const fine = (mail) =>
    bus.emit('police', {
      kind: 'fine',
      amount: FINE,
      reason: mail
        ? t('Multa: zonder helm · komt per post', 'Multa: sin casco · llega por correo')
        : t('Multa: zonder helm', 'Multa: sin casco'),
    });
  function papers() {
    const v = verdict(!!ctx.helmet, ctx.warnings ?? 0);
    if (v === 'ok') ui.result('Todo en orden. Buen viaje.');
    else if (v === 'warning') {
      ui.result('Advertencia. Usa el casco.');
      bus.emit('police', { kind: 'warning' });
    } else {
      ui.result('Multa por no llevar casco: ' + money(FINE));
      fine(false);
    }
  }
  function apply(event) {
    if (event === 'signal') {
      const active = ctx.drive.auto?.active;
      bus.emit('police:signal');
      bus.emit('notify', { kind: 'info', text: active
        ? t('Politiecontrole: automaat stopt', 'Control de policía: se detiene el piloto')
        : t('Stop! Politiecontrole', '¡Alto! Control de policía') });
    }
    else if (event === 'talk') ui.open(buenos() + '. Documento y casco, por favor.', 'Mostrar los papeles', papers, () => settle(ctl));
    else if (event === 'greet') ui.open(buenos() + '. Todo en orden. Buen viaje.', null, null, () => settle(ctl));
    else if (event === 'escape') {
      fine(true);
      ui.notice(`Multa: ${money(FINE)} · sin casco · llega por correo`);
    } else if (event === 'end') ui.close();
  }
  function draw(dt) {
    show(ctx.camera);
    if (!crowd) return;
    const d = Math.hypot(p.x - cp.x, p.z - cp.z);
    // Mira al tráfico que viene; con alguien cerca, a esa persona.
    const yaw = ctl.phase !== 'idle' || d < RADIUS ? Math.atan2(p.x - cp.officer.x, p.z - cp.officer.z) : cp.yaw;
    crowd.add({
      id: 'police',
      x: cp.officer.x,
      y: space.ground(cp.officer.x, cp.officer.z),
      z: cp.officer.z,
      yaw,
      look: LOOK,
      shirt: UNIFORM,
      clip: ctl.wave > 0 ? 'wave' : 'idle',
    });
    crowd.flush(dt);
  }
  let delay = 0;
  bus.on('police:theft', () => {
    ctx.report = true;
    delay = 2;
    bus.emit('notify', { text:t('Een getuige heeft de diefstal gemeld','Un testigo reportó el robo') });
  });
  function theft() {
    const finish = text => {
      ctx.report = false;
      bus.emit('notify', {text});
    };
    ui.choose('Un testigo vio cómo tomó el vehículo. ¿Qué desea hacer?', [
      [t('Teruggeven','Devolver'), () => {
        if (ctx.drive.source !== 'theft') {
          ui.message('Ya no tiene el vehículo. Puede pagar o reclamar.');
          return false;
        }
        ctx.drive.toggle();
        if (ctx.drive.source === 'theft') return false;
        finish('Vehículo devuelto. Gracias.');
      }],
      [t('Boete betalen','Pagar multa')+' · '+money(45000), () => {
        if (ctx.inventory.cash < 45000) {
          ui.message(t('Onvoldoende saldo','Saldo insuficiente'));
          return false;
        }
        bus.emit('police',{kind:'fine', amount:45000, reason:t('Diefstal','Robo')});
        finish('Multa pagada.');
      }],
      [t('Bezwaar maken','Reclamar'), () => {
        bus.emit('police',{kind:'warning'});
        finish('Reclamo registrado. Solo hay un testimonio: queda una advertencia sin multa.');
      }],
    ]);
  }
  function update(dt) {
    if (!(dt > 0)) return;
    if (ctx.report && ctl.phase === 'idle') {
      if (delay > 0 && (delay -= dt) <= 0) theft();
      if (delay <= 0) ui.pad();
    } else for (const e of step(ctl, pose(), !!ctx.helmet, cp, dt)) apply(e);
    draw(dt);
  }
  // A petición (una misión, una prueba): empieza un control ahora si el jugador va en dos ruedas sin casco.
  function control() {
    if (ctl.phase !== 'idle' || ctl.cooldown > 0 || ctx.helmet || !signal(ctl, pose())) return false;
    apply('signal');
    return true;
  }
  ctx.police = { checkpoint: cp, control, get stopping() { return ctl.phase === 'signal' || ctl.phase === 'talk'; }, ...(ctx.test ? { state: () => ctl } : {}) };
  return { update, ...(ctx.test ? { state: () => ctl } : {}) };
}

// Hombrillo derecho para el rumbo de la vía; ocupado, entonces el izquierdo o más cerca del asfalto.
function spot(c, space) {
  const d = c.road.width / 2 + 1.6;
  for (const [side, m] of [
    [1, d],
    [-1, d],
    [1, d - 1.2],
    [-1, d - 1.2],
  ]) {
    const s = shoulder(c.x, c.z, c.yaw, side * m);
    if (space.free({ x: s.x, z: s.z, yaw: c.yaw, vehicle: 'voet' })) return s;
  }
  return c.officer;
}