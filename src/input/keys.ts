/** Tracks held keys and reports single presses. `inUse`: a key was used more lately than the mouse or a finger. */
export function createKeys(onPress: (key: string) => void, away: () => boolean = () => false): { held(key: string): boolean; inUse(): boolean } {
  const down = new Set<string>();
  let typing = false;
  window.addEventListener('pointerdown', () => (typing = false), true);
  const norm = (e: KeyboardEvent): string => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener('keydown', (e) => {
    // `away`: the front page is up, and its buttons and scrolling want the keys for themselves
    if (away() || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return;
    typing = true;
    const k = norm(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    if (!down.has(k)) onPress(k);
    down.add(k);
  });
  window.addEventListener('keyup', (e) => down.delete(norm(e)));
  window.addEventListener('blur', () => down.clear());
  return { held: (key) => down.has(key), inUse: () => typing };
}
