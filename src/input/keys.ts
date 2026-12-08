/** Tracks held keys and reports single presses. */
export function createKeys(onPress: (key: string) => void, away: () => boolean = () => false): { held(key: string): boolean } {
  const down = new Set<string>();
  const norm = (e: KeyboardEvent): string => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  window.addEventListener('keydown', (e) => {
    // `away`: the front page is up, and its buttons and scrolling want the keys for themselves
    if (away() || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return;
    const k = norm(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    if (!down.has(k)) onPress(k);
    down.add(k);
  });
  window.addEventListener('keyup', (e) => down.delete(norm(e)));
  window.addEventListener('blur', () => down.clear());
  return { held: (key) => down.has(key) };
}
