import { nightId } from '../net/protocol.js';

// La autoridad es la misma que publica el reloj del mundo. El plazo usa tiempo real.
const morning = c => c.day + Number(c.hours >= 7);
export function night({clock,net,peers,bus}, now = () => performance.now()) {
  let poll, voted, requested = null;
  const send = data => net.send('night',data);
  function apply(day,id) {
    if (id) net.morning = {id,day,hours:7};
    voted = null;
    if (clock.day > day || (clock.day === day && clock.hours >= 7)) return;
    clock.day = day;
    clock.hours = 7;
    bus?.emit('interiors:morning');
  }
  function finish(ok) {
    const {day,id} = poll;
    poll = null;
    send({op:ok?'commit':'cancel',id});
    if (ok) apply(day,id);
  }
  function start(from,request) {
    const id = crypto.randomUUID(), day = morning(clock), members = [...peers.keys(),net.id];
    poll = {id,day,members,host:net.id,end:now()+30000,yes:new Set(from?[from]:[])};
    send({op:'ask',id,day,members,...(request ? {request} : {})});
  }
  function update() {
    if (requested && (requested.host !== net.hostId || requested.day !== morning(clock) ||
        requested.end <= now())) requested = null;
    if (!poll) return;
    if (poll.host !== net.hostId || net.host !== (poll.host === net.id)) { poll = null; return; }
    if (now() >= poll.end || poll.day !== morning(clock)) {
      if (net.host) finish(false);
      else poll = null;
      return;
    }
    if (!net.host) return;
    if ([...peers.keys()].some(id => !poll.members.includes(id))) {
      finish(false);
      start(null);
      return;
    }
    for (const id of poll.members) if (id !== net.id && !peers.has(id)) poll.yes.delete(id);
    poll.members = poll.members.filter(id => id === net.id || peers.has(id));
    if (poll.members.every(id => poll.yes.has(id))) finish(true);
    else if (!peers.size) finish(false);
  }
  function vote(yes) {
    update();
    if (!poll) return;
    if (!net.host) {
      voted = yes ? poll : null;
      send({op:'vote',id:poll.id,yes});
    }
    else if (!yes) return finish(false);
    if (yes) poll.yes.add(net.id);
    update();
  }
  function request() {
    update();
    if (poll) return vote(true);
    if (net.host && !peers.size) return apply(morning(clock));
    if (net.host) start(net.id);
    else {
      const request = crypto.randomUUID(), day = morning(clock);
      requested = {request,day,host:net.hostId,end:now()+30000};
      send({op:'request',day,request});
    }
  }
  function receive({from,type,data:d}) {
    if (type !== 'night' || !d || !peers.has(from)) return;
    update();
    if (net.host) {
      if (d.op === 'witness' && voted && voted.host !== net.id && voted.members.includes(from) &&
          d.id === voted.id && d.day === voted.day && d.hours === 7 && morning(clock) === d.day) {
        apply(d.day,d.id);
        poll = null;
        return;
      }
      if (!poll && d.op === 'request' && d.day === morning(clock) &&
          (d.request === undefined || nightId(d.request))) start(null,d.request);
      else if (poll && d.op === 'vote' && d.id === poll.id && typeof d.yes === 'boolean') {
        if (!d.yes) return finish(false);
        poll.yes.add(from);
        update();
      }
    } else if (from === net.hostId) {
      if (d.op === 'ask' && nightId(d.id) && d.day === morning(clock) &&
          Array.isArray(d.members) && d.members.length <= 20 && d.members.every(x=>typeof x === 'string') && d.members.includes(net.id) && d.members.includes(from)) {
        const yes = new Set();
        const accept = requested && requested.request === d.request;
        requested = null;
        voted = null;
        poll = {id:d.id,day:d.day,members:d.members,host:from,end:now()+30000,yes};
        if (accept) vote(true);
      } else if (poll && poll.id === d.id && ['commit','cancel'].includes(d.op)) {
        if (d.op === 'commit' && poll.yes.has(net.id)) apply(poll.day,poll.id);
        voted = null;
        poll = null;
      }
    }
  }
  return {request,receive,update,vote,get pending(){return poll && !poll.yes.has(net.id);},
    get seconds(){return poll ? Math.ceil((poll.end-now())/1000) : 0;}};
}
