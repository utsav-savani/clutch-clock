import type { Bus, BusMessage } from '../app/ports';

/**
 * Same-machine messaging between the game window and the leaderboard window.
 * BroadcastChannel needs no network at all; the localStorage "storage" event is a fallback.
 */
export function broadcastBus(name = 'clutch-clock'): Bus {
  const local = new Set<(m: BusMessage) => void>();
  const remote = new Set<(m: BusMessage) => void>();
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(name);
    channel.onmessage = (e: MessageEvent<BusMessage>) => remote.forEach((f) => f(e.data));
  } catch {
    window.addEventListener('storage', (e) => {
      if (e.key !== `${name}:bus` || !e.newValue) return;
      try {
        const m = JSON.parse(e.newValue) as { msg: BusMessage };
        remote.forEach((f) => f(m.msg));
      } catch {
        /* ignore */
      }
    });
  }
  return {
    publish(msg) {
      if (channel) channel.postMessage(msg);
      else
        try {
          localStorage.setItem(`${name}:bus`, JSON.stringify({ msg, n: Math.random() }));
        } catch {
          /* ignore */
        }
      local.forEach((f) => f(msg));
    },
    subscribe(fn) {
      // Receives messages from other windows only; our own publishes are delivered to `local`.
      remote.add(fn);
      return () => remote.delete(fn);
    },
  };
}
