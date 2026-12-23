/** Toasts that arrive together are shown one after another, so none is lost. */
export interface ToastQueue {
  /** Add a line. Returns the line to show now, or null when one is already on show. */
  push(msg: string): string | null;
  /** The shown line is done: the next to show, or null when the queue is empty. */
  next(): string | null;
  /** How long a line stays up: longer sentences stay longer, and shorter when others wait. */
  hold(msg: string): number;
  clear(): void;
}

export function toastQueue(): ToastQueue {
  const waiting: string[] = [];
  let showing: string | null = null;
  return {
    push(msg) {
      // the same line twice in a row is one line
      if (msg === showing || msg === waiting[waiting.length - 1]) return null;
      if (showing === null) return (showing = msg);
      waiting.push(msg);
      return null;
    },
    next() {
      showing = waiting.shift() ?? null;
      return showing;
    },
    hold: (msg) => Math.max(waiting.length ? 1800 : 2600, msg.length * (waiting.length ? 50 : 80)),
    clear() {
      waiting.length = 0;
      showing = null;
    },
  };
}
