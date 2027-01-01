// La autoridad de la cancha es independiente del anfitrión del mundo. Solo se
// hereda al salir el titular, por orden de puesto, sin reordenar los equipos.
const counter = n => Number.isSafeInteger(n) && n > 0 && n < 1e15;

export class Session {
  constructor(match) {
    this.match = match;
    this.owner = null;
    this.round = this.seq = 0;
    this.commands = new Map();
  }
  begin(id) {
    this.owner = id;
    this.match.setHumans([id]);
    this.restart();
  }
  restart() {
    this.round = Math.max(Date.now(), this.round + 1);
    this.seq = 0;
    this.commands.clear();
    this.match.reset();
  }
  reconcile(present) {
    if (!this.owner || present.includes(this.owner)) return;
    const left = this.match.humans.filter(id => present.includes(id));
    this.owner = left[0] ?? null;
    this.match.setHumans(left, { me: this.match.myId });
    this.commands.clear();
  }
  state() {
    return { ...this.match.pack(), owner:this.owner, round:this.round, seq:++this.seq };
  }
  receive(from, d, me, present) {
    if (!d || d.owner !== from || !present.includes(from) || !counter(d.round) || !counter(d.seq) ||
        !Array.isArray(d.ids) || !d.ids.includes(from) ||
        d.ids.some(id => id !== null && !present.includes(id)) || (this.owner && this.owner !== from) ||
        d.round < this.round || (d.round === this.round && d.seq <= this.seq)) return false;
    if (this.match.apply(d) < 0) return false;
    this.match.myId = me;
    this.match.me = this.match.slotOf(me);
    this.owner = from;
    this.round = d.round;
    this.seq = d.seq;
    return true;
  }
  command() {
    return { owner:this.owner, round:this.round, seq:this.seq };
  }
  accept(from, d) {
    if (!this.match.slotOf(from) || d.owner !== this.owner || d.round !== this.round ||
        !counter(d.seq) || d.seq > this.seq || d.seq <= this.seq - 10 || d.seq <= (this.commands.get(from) ?? 0)) return false;
    this.commands.set(from,d.seq);
    return true;
  }
}
