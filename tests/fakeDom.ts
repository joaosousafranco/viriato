/** The few parts of a browser the front page and the council card touch: the tests run in node, with no DOM package. */
export class Fake {
  children: Fake[] = [];
  parent: Fake | null = null;
  className = '';
  textContent = '';
  innerHTML = '';
  disabled = false;
  type = '';
  min = '';
  max = '';
  step = '';
  scrollTop = 0;
  width = 0;
  height = 0;
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  classes = new Set<string>();
  classList = {
    add: (c: string) => void this.classes.add(c),
    remove: (c: string) => void this.classes.delete(c),
    contains: (c: string) => this.classes.has(c),
  };
  value = '';
  private handlers: Record<string, (() => void)[]> = {};
  constructor(readonly tag: string) {}
  append(...nodes: (Fake | string)[]): void {
    for (const n of nodes) {
      const node = typeof n === 'string' ? Object.assign(new Fake('#text'), { textContent: n }) : n;
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceWith(next: Fake): void {
    const at = this.parent?.children.indexOf(this) ?? -1;
    if (at < 0) return;
    this.parent!.children[at] = next;
    next.parent = this.parent;
    this.parent = null;
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  addEventListener(type: string, f: () => void): void {
    (this.handlers[type] ??= []).push(f);
  }
  fire(type: string): void {
    for (const f of this.handlers[type] ?? []) f();
  }
  getContext(): unknown {
    return new Proxy({}, { get: () => () => ({}), set: () => true });
  }
  click(): void {
    if (!this.disabled) this.fire('click');
  }
  all(): Fake[] {
    return [this, ...this.children.flatMap((c) => c.all())];
  }
}

type Globals = { document?: unknown; window?: unknown };

/** Put a fake `document` and `window` in place; returns the way back. */
export function installDom(): () => void {
  const g = globalThis as Globals;
  const before = { document: g.document, window: g.window };
  g.document = { createElement: (tag: string) => new Fake(tag), body: new Fake('body') };
  g.window = { addEventListener: () => {} };
  return () => Object.assign(g, before);
}
