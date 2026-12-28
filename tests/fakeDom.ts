/** The few parts of a browser the front page and the council card touch: the tests run in node, with no DOM package. */
export class Fake {
  children: Fake[] = [];
  parent: Fake | null = null;
  className = '';
  private own = '';
  get textContent(): string {
    return this.own;
  }
  /** As in a browser, writing the text throws the children away: a screen redrawn holds only what was drawn last. */
  set textContent(t: string) {
    this.own = t;
    for (const c of this.children ?? []) c.parent = null;
    this.children = [];
  }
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
    toggle: (c: string, on?: boolean) => void (on ?? !this.classes.has(c) ? this.classes.add(c) : this.classes.delete(c)),
  };
  value = '';
  private handlers: Record<string, ((e?: unknown) => void)[]> = {};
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
  /** The element last focused, as `document.activeElement` would say. */
  static focused: Fake | null = null;
  focus(): void {
    Fake.focused = this;
  }
  setAttribute(k: string, v: string): void {
    this.attrs[k] = v;
  }
  addEventListener(type: string, f: (e?: unknown) => void): void {
    (this.handlers[type] ??= []).push(f);
  }
  fire(type: string, event?: unknown): void {
    for (const f of this.handlers[type] ?? []) f(event);
  }
  get lastElementChild(): Fake | null {
    return this.children.at(-1) ?? null;
  }
  /** By tag name only, which is all the map asks for. */
  querySelector(tag: string): Fake | null {
    return this.all().slice(1).find((n) => n.tag === tag) ?? null;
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
  g.document = {
    createElement: (tag: string) => new Fake(tag),
    createElementNS: (_ns: string, tag: string) => new Fake(tag),
    body: new Fake('body'),
    get activeElement(): Fake | null {
      return Fake.focused;
    },
  };
  const window = new Fake('window');
  Fake.focused = null;
  g.window = window;
  return () => Object.assign(g, before);
}
