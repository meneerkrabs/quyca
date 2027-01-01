import { controller } from '../drive/control.js';
import { controls } from '../drive/input.js';
import { follow } from '../drive/camera.js';
import { models } from '../drive/models.js';
import { engine } from '../drive/audio.js';

export function create(ctx) {
  const drive = controller(ctx), poll = controls(ctx), audio = engine(ctx);
  const camera = follow(ctx, drive.space), draw = models(ctx);
  ctx.drive = {
    resetInput: poll.reset,
    get pose() { return drive.pose; },
    auto: drive.auto,
    space: drive.space,
    get parked() { return ctx.lent ? null : drive.parked; },
    toggle: drive.toggle,
    start: drive.start,
    taxi: drive.taxi,
    get source() { return drive.source; },
  };
  return {
    readInput(dt) { poll(dt); audio(); },
    update(dt) {
      poll(dt);
      if(ctx.player.bici || ctx.player.trote) ctx.input.run=true;
      if(!ctx.player.sentado) drive.update(dt);
      audio();
      // Zee en bus nemen de speler over: laat het figuur niet bevroren achter.
      if (ctx.player.busy) return draw.clear();
      const pose = drive.pose;
      draw(dt, ctx.drive.parked, camera(dt, pose), pose);
    },
  };
}
