// El anfitrión del mundo no decide quién lleva la cancha. Solo dos arranques
// independientes pueden competir; tras la admisión manda el orden de puesto.
const counter = n => Number.isSafeInteger(n) && n > 0 && n < 1e15;
const transition = s => JSON.stringify([s.ph,s.s,s.ko,s.ls,s.out,s.win]);

export class Session {
  constructor(match) {
    this.match = match;
    this.owner = null;
    this.round = this.seq = this.revision = 0;
    this.commands = new Map();
    this.missing = new Set();
    this.pending = this.opening = false;
  }
  begin(id) {
    this.owner = id;
    this.match.setHumans([id]);
    this.restart();
    this.opening = true;
  }
  restart() {
    this.offer = this.witness = null;
    this.relay = null;
    this.awaitCommit = false;
    this.opening = false;
    this.round = Math.max(Date.now(), this.round + 1);
    this.seq = this.revision = 0;
    this.commands.clear();
    this.missing.clear();
    this.pending = false;
    this.match.reset();
  }
  reconcile(present) {
    if (this.awaitCommit && present.includes(this.match.myId)) return;
    this.awaitCommit = false;
    if (this.relay && present.includes(this.match.myId)) return;
    this.relay = null;
    if (!this.owner || present.includes(this.owner)) return;
    // No reducir el censo al subconjunto visible: dos particiones verían dos sucesores.
    const members = this.match.humans.filter(id => id !== this.owner);
    if (members.length > 1 && members.includes(this.match.myId) && present.includes(this.match.myId)) {
      const sample = this.match.pack();
      this.relay = {members, ids:sample.ids, phase:transition(sample), restart:false,
        proposal:0, votes:new Map()};
      return;
    }
    const left = this.match.humans.filter(id => present.includes(id));
    this.takeover(left);
  }
  takeover(left) {
    this.offer = null;
    this.relay = null;
    this.owner = left[0] ?? null;
    this.match.setHumans(left, { me: this.match.myId });
    this.commands.clear();
    this.missing.clear();
    this.pending = this.opening = false;
    // El sucesor publica su última fase recibida antes de avanzar el reloj.
    this.published = null;
  }
  requestRestart() {
    const r = this.relay;
    if (!r || r.proposal || r.restart) return false;
    r.restart = true;
    r.votes.clear();
    return true;
  }
  vote(present) {
    const r = this.relay;
    if (!r || present.includes(this.owner) || !r.members.every(id => present.includes(id))) return null;
    return {...this.command(),ids:r.ids,phase:r.phase,restart:r.restart,proposal:r.proposal};
  }
  // La primera plaza propone una secuencia posterior a todas las muestras. Cada
  // superviviente debe devolver esa propuesta, no basta un acuse anterior al corte.
  collect(from,d,present) {
    // Tras un relevo directo, una plaza que solo recibió la concesión puede
    // demostrar la reserva anunciada por el titular. Nunca se adopta su marcador.
    const w = this.witness;
    if (w && from === w.id && d?.owner === w.owner && d.round === this.round &&
        counter(d.seq) && d.seq >= w.at && counter(d.revision) && d.revision <= d.seq &&
        Array.isArray(d.ids) && d.ids.length === 6 && w.ids.every((id,i)=>d.ids[i] === id) &&
        present.includes(from) && !present.includes(w.owner) &&
        (this.relay || (this.owner === this.match.myId && this.match.humans.length === 1))) {
      this.owner = w.owner;
      this.relay = {members:w.ids.filter(id=>id && id !== w.owner), ids:w.ids,
        phase:null, restart:false, proposal:0, votes:new Map()};
      this.witness = null;
      return false;
    }
    const r = this.relay, me = this.match.myId;
    if (!this.vote(present) || from === me || !r.members.includes(from) || !d ||
        d.owner !== this.owner || d.round !== this.round || d.restart !== r.restart ||
        !counter(d.seq) || !counter(d.revision) || d.revision > d.seq ||
        !Array.isArray(d.ids) || d.ids.length !== 6 || !r.ids.every((id,i)=>id === d.ids[i]) ||
        (!r.restart && (!r.phase || d.revision !== this.revision || d.phase !== r.phase))) return false;
    if (me !== r.members[0]) {
      if (from === r.members[0] && counter(d.proposal) && d.proposal > Math.max(d.seq,this.seq) && !r.proposal)
        r.proposal = d.proposal;
      return false;
    }
    if (d.proposal !== r.proposal || (r.proposal && d.seq >= r.proposal)) return false;
    r.votes.set(from,d.seq);
    if (r.votes.size !== r.members.length - 1) return false;
    if (!r.proposal) {
      r.proposal = 1 + Math.max(this.seq,...r.votes.values());
      r.votes.clear();
      return false;
    }
    // Mantener también la plaza que se reservó antes de perder la conexión.
    this.match.players.forEach((q,i) => { q.human = r.ids[i]; });
    this.takeover(r.members);
    if (r.restart) this.restart();
    else this.seq = r.proposal - 1;
    return true;
  }
  changed() {
    return !this.revision || this.published !== this.match.phase;
  }
  state() {
    const {humans, phase} = this.match;
    if (humans.length > 1) this.opening = false;
    if (this.changed()) {
      this.revision = this.seq + 1;
      this.published = phase;
      this.missing = new Set(humans.filter(id => id !== this.owner));
    }
    for (const id of this.missing) if (!humans.includes(id)) this.missing.delete(id);
    this.pending = this.missing.size > 0;
    const offer = this.offer && {id:this.offer.id,at:this.offer.at,grant:this.offer.grant};
    return { ...this.match.pack(), offer:offer ?? null, owner:this.owner, round:this.round, seq:++this.seq,
      revision:this.revision, pending:this.pending, opening:this.opening };
  }
  // Un envío no equivale a una entrega. Solo cuentan respuestas de los puestos
  // de esa fase, nunca de espectadores ni de una ronda anterior.
  ack(from,d) {
    if (this.relay || d.owner !== this.owner || d.round !== this.round || d.revision !== this.revision ||
        !counter(d.seq) || d.seq < this.revision || d.seq > this.seq || !this.missing.delete(from)) return false;
    this.pending = this.missing.size > 0;
    return true;
  }
  receive(from, d, me, present) {
    if (!d || d.owner !== from || from === me || !present.includes(from) || !counter(d.round) || !counter(d.seq) ||
        !counter(d.revision) || d.revision > d.seq || typeof d.pending !== 'boolean' || typeof d.opening !== 'boolean' ||
        !Array.isArray(d.ids) || !d.ids.includes(from) || d.ids.some(id => id !== null && !present.includes(id)) ||
        (d.opening && d.ids.filter(Boolean).length !== 1) ||
        (d.offer === undefined && d.ids.filter(Boolean).length > 2)) return false;
    const conflict = this.owner && this.owner !== from;
    const r = this.relay;
    if (r) {
      if (!r.proposal || from !== r.members[0] || d.opening || d.ids.length !== 6 ||
          !r.ids.every((id,i) => (id === this.owner ? null : id) === d.ids[i]) ||
          (r.restart ? d.round <= this.round : d.round !== this.round || d.revision !== r.proposal ||
            transition(d) !== r.phase)) return false;
    } else if (conflict) {
      // Si ambas pulsaron Jugar antes de conocer las poses, gana la ronda más
      // antigua. El id desempata sin depender del orden de llegada de los paquetes.
      if (!this.opening || (d.opening && (d.round > this.round || (d.round === this.round && from > this.owner)))) return false;
    } else if (d.round < this.round || (d.round === this.round && (d.seq <= this.seq ||
        (!this.opening && d.opening) ||
        d.revision < this.revision || (d.revision === this.revision && d.ph !== this.match.phase) ||
        d.s?.[0] < this.match.score[0] || d.s?.[1] < this.match.score[1]))) return false;
    let sample = d, witness = null;
    if (d.offer != null) {
      const {id,at,grant} = d.offer;
      const free = d.ids.indexOf(null);
      if (r || d.opening || free < 0 || !counter(at) || at > d.seq || typeof grant !== 'boolean' ||
          typeof id !== 'string' || !id.length || id.length > 128 || !present.includes(id) || d.ids.includes(id)) return false;
      const ids = [...d.ids];
      ids[free] = id;
      if (id === me && grant) sample = {...d,ids};
      if (d.ids.includes(me)) witness = {owner:from,id,at:grant ? at : at+1,ids};
    }
    if (this.match.apply(sample) < 0) return false;
    // Retirar la oferta no prueba que la otra pantalla haya visto la retirada.
    // Conservar un solo testigo mientras siga la misma ronda y la plaza esté libre.
    const prior = this.witness;
    const unchanged = prior && prior.owner === from && this.round === d.round &&
      prior.ids.every((id,i) => d.ids[i] === (id === prior.id ? null : id));
    this.witness = witness ?? (unchanged ? prior : null);
    this.offer = null;
    this.awaitCommit = !!(r || this.awaitCommit) && d.pending;
    this.relay = null;
    this.match.myId = me;
    this.match.me = this.match.slotOf(me);
    this.owner = from;
    this.round = d.round;
    this.seq = d.seq;
    this.revision = d.revision;
    this.published = d.ph;
    this.pending = d.pending;
    this.opening = d.opening;
    return true;
  }
  command() {
    return { owner:this.owner, round:this.round, seq:this.seq, revision:this.revision };
  }
  recent(d) {
    return d.owner === this.owner && d.round === this.round && counter(d.seq) && d.seq <= this.seq && d.seq > this.seq - 10;
  }
  join(from,d) {
    if (this.offer || !this.recent(d) || this.match.humans.length >= 6 || this.match.slotOf(from)) return false;
    this.opening = false;
    if (this.match.humans.length === 1) this.match.setHumans([this.owner,from], {me:this.owner});
    else this.offer = {id:from,at:this.seq+1,grant:false,waiting:new Set(this.match.humans.filter(id=>id!==this.owner))};
    return true;
  }
  // Primero reservan los puestos existentes. Solo entonces se concede la plaza;
  // no se publica el nuevo equipo hasta que la persona entrante la confirme.
  admit(from,d) {
    const o = this.offer;
    if (!o || !this.recent(d) || d.seq < o.at || !o.waiting.delete(from)) return false;
    if (o.waiting.size) return false;
    if (!o.grant) {
      o.grant = true;
      o.at = this.seq + 1;
      o.waiting.add(o.id);
    } else {
      this.match.setHumans([...this.match.humans,o.id],{me:this.owner});
      this.offer = null;
    }
    return true;
  }
  accept(from, d) {
    if (!this.match.slotOf(from) || !this.recent(d) || d.seq <= (this.commands.get(from) ?? 0)) return false;
    this.commands.set(from,d.seq);
    return true;
  }
}
