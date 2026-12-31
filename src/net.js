import { joinRoom } from 'trystero';
import { packPose, readPose, cellOf } from './pose.js';

const APP = 'meneerkrabs/chyquy/v0';

// Verbindt spelers rechtstreeks via WebRTC. Openbare relays zorgen alleen voor de kennismaking.
export function join({ world, password, x = 0, z = 0, onPose, onLeave, onError }) {
  const room = joinRoom({ appId: APP, password, maxUsers: 20 }, `${world}:${cellOf(x, z)}`);
  const pose = room.makeUserState('pose', null);
  pose.onChange((raw, { userId, self, removed }) => {
    if (self) return;
    if (removed) return onLeave?.(userId);
    const p = readPose(raw);
    if (p) onPose?.(userId, p);
  });
  room.onError?.((e) => onError?.(e));
  return { move: (p) => pose.set(packPose(p)), leave: () => room.leave() };
}
