import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from '../../src/audio/engine';
import { LAYERS, type Mix } from '../../src/audio/mix';
import { MUSIC_TRACKS } from '../../src/audio/tracks';
import { defaultVolumes } from '../../src/audio/prefs';
import { BED_VOICES, volumeGain } from '../../src/audio/voicing';

/** A recording stand-in for Web Audio: enough to see what the engine asks of it. */
class Param {
  value = 0;
  ramps: number[] = [];
  targets: number[] = [];
  cancelScheduledValues(): void {}
  setValueAtTime(v: number): void {
    this.value = v;
  }
  linearRampToValueAtTime(v: number): void {
    this.ramps.push(v);
  }
  exponentialRampToValueAtTime(): void {}
  setTargetAtTime(v: number): void {
    this.targets.push(v);
  }
}
class Node {
  gain = new Param();
  frequency = new Param();
  Q = new Param();
  threshold = new Param();
  knee = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  type = '';
  buffer: unknown = null;
  loop = false;
  started = 0;
  stopped: number[] = [];
  connect(n: unknown): unknown {
    return n;
  }
  start(): void {
    this.started++;
  }
  stop(t?: number): void {
    this.stopped.push(t ?? 0);
  }
}
const made: { ctx: Ctx[]; gains: Node[]; oscillators: number; sources: Node[] } = { ctx: [], gains: [], oscillators: 0, sources: [] };
class Ctx {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 100;
  destination = new Node();
  resumes = 0;
  suspends = 0;
  compressors: Node[] = [];
  constructor() {
    made.ctx.push(this);
  }
  createGain(): Node {
    const n = new Node();
    made.gains.push(n);
    return n;
  }
  createBuffer(_c: number, len: number): { getChannelData(): Float32Array } {
    return { getChannelData: () => new Float32Array(len) };
  }
  createDynamicsCompressor(): Node {
    const n = new Node();
    this.compressors.push(n);
    return n;
  }
  decoded: unknown[] = [];
  decodeAudioData(raw: { url: string }): Promise<unknown> {
    const buf = { decodedFrom: raw.url };
    this.decoded.push(buf);
    return Promise.resolve(buf);
  }
  createBufferSource = (): Node => {
    const n = new Node();
    made.sources.push(n);
    return n;
  };
  createBiquadFilter = (): Node => new Node();
  createOscillator = (): Node => {
    made.oscillators++;
    return new Node();
  };
  resume(): Promise<void> {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.suspends++;
    this.state = 'suspended';
    return Promise.resolve();
  }
}

const full = (v: number): Mix => Object.fromEntries(LAYERS.map((l) => [l, v])) as Mix;
let fetched: string[] = [];
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
let win: EventTarget & { AudioContext?: unknown; setInterval: typeof setInterval };
let doc: EventTarget & { hidden: boolean };
const press = (): void => void win.dispatchEvent(new Event('pointerup'));

beforeEach(() => {
  made.ctx = [];
  made.gains = [];
  made.oscillators = 0;
  made.sources = [];
  fetched = [];
  vi.stubGlobal('fetch', (url: string) => {
    fetched.push(url);
    return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve({ url }) });
  });
  win = Object.assign(new EventTarget(), { AudioContext: Ctx, setInterval: (() => 0) as unknown as typeof setInterval });
  doc = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
});
afterEach(() => vi.unstubAllGlobals());

describe('audio engine', () => {
  it('does nothing, and does not throw, where Web Audio is missing', () => {
    delete win.AudioContext;
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() });
    expect(() => {
      e.setMusic(false);
      e.setCity(false);
      e.setCiv('rome');
      e.update(full(1));
      press();
    }).not.toThrow();
    expect(made.ctx).toHaveLength(0);
  });

  it('stays silent until the first tap or key, then starts one context', () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() });
    expect(made.ctx).toHaveLength(0);
    e.update(full(1));
    press();
    press();
    win.dispatchEvent(new Event('keydown'));
    expect(made.ctx).toHaveLength(1);
    expect(made.ctx[0].resumes).toBeGreaterThan(0);
  });

  for (const gesture of ['pointerup', 'touchend', 'click', 'keydown']) {
    it(`starts and resumes the context from a lone ${gesture} (touch counts it, not pointerdown)`, () => {
      createEngine({ music: true, city: true, volumes: defaultVolumes() });
      expect(made.ctx).toHaveLength(0);
      win.dispatchEvent(new Event(gesture));
      expect(made.ctx).toHaveLength(1);
      expect(made.ctx[0].resumes).toBeGreaterThan(0);
      expect(made.ctx[0].state).toBe('running');
    });
  }

  it('shares the prefs object it is given, so the menu and the engine agree', () => {
    const prefs = { music: true, city: true, volumes: defaultVolumes() };
    const e = createEngine(prefs);
    e.setMusic(false);
    expect(prefs.music).toBe(false);
  });

  it('fetches no music before the first gesture, then one track, once', async () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() }, { base: '/viriato/' });
    e.setCiv('rome');
    await settle();
    expect(fetched).toEqual([]);
    press();
    press();
    win.dispatchEvent(new Event('click'));
    await settle();
    expect(fetched).toEqual([`/viriato/audio/${MUSIC_TRACKS.rome}`]);
    const music = made.sources.filter((s) => s.loop && (s.buffer as { decodedFrom?: string } | null)?.decodedFrom);
    expect(music).toHaveLength(1);
    expect(music[0].started).toBe(1);
  });

  it('fades the track in from silence', async () => {
    createEngine({ music: true, city: true, volumes: defaultVolumes() }, { base: './' });
    press();
    await settle();
    const trackGain = made.gains[made.gains.length - 1];
    expect(trackGain.gain.value).toBe(0);
    expect(trackGain.gain.ramps).toEqual([1]);
  });

  it('fetches nothing while Music is off, and starts the track when it is switched on', async () => {
    const e = createEngine({ music: false, city: true, volumes: defaultVolumes() }, { base: './' });
    press();
    await settle();
    expect(fetched).toEqual([]);
    e.setMusic(true);
    await settle();
    expect(fetched).toHaveLength(1);
    e.setMusic(false);
    e.setMusic(true);
    await settle();
    expect(fetched).toHaveLength(1);
  });

  it('silences the music with its switch: the music bus fades to nothing, and back', async () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() }, { base: './' });
    press();
    await settle();
    const music = made.gains[1];
    e.setMusic(false);
    expect(music.gain.ramps.at(-1)).toBe(0);
    e.setMusic(true);
    expect(music.gain.ramps.at(-1)).toBeGreaterThan(0);
  });

  it('crossfades to the other recording when the civilization changes, and keeps one when the file is the same', async () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() }, { base: './' });
    press();
    await settle();
    e.setCiv('andalus'); // same recording as Rome
    await settle();
    expect(fetched).toHaveLength(1);
    e.setCiv('norse');
    await settle();
    expect(fetched).toEqual([`./audio/${MUSIC_TRACKS.rome}`, `./audio/${MUSIC_TRACKS.norse}`]);
    const music = made.sources.filter((s) => s.loop && (s.buffer as { decodedFrom?: string } | null)?.decodedFrom);
    expect(music).toHaveLength(2);
    expect(music[0].stopped).toHaveLength(1); // the old one is stopped after its fade
    expect(music[1].stopped).toHaveLength(0);
    const [old, next] = made.gains.slice(-2);
    expect(old.gain.ramps.at(-1)).toBe(0);
    expect(next.gain.ramps).toEqual([1]);
  });

  it('lets go of the previous recording after a crossfade, so only one decoded track is kept (fetched again if needed)', async () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() }, { base: './' });
    press();
    await settle();
    e.setCiv('norse');
    await settle();
    expect(fetched).toHaveLength(2);
    e.setCiv('rome');
    await settle();
    expect(fetched).toEqual([`./audio/${MUSIC_TRACKS.rome}`, `./audio/${MUSIC_TRACKS.norse}`, `./audio/${MUSIC_TRACKS.rome}`]);
  });

  it('carries on without music, and does not throw, when the file cannot be fetched', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    createEngine({ music: true, city: true, volumes: defaultVolumes() }, { base: './' });
    press();
    await settle();
    expect(made.sources.filter((s) => (s.buffer as { decodedFrom?: string } | null)?.decodedFrom)).toHaveLength(0);
  });

  it('starts a part at once only if its switch is on', () => {
    createEngine({ music: false, city: true, volumes: defaultVolumes() });
    press();
    // master, music, city are the first three gains
    const [, music, city] = made.gains;
    expect(music.gain.value).toBe(0);
    expect(city.gain.value).toBe(1);
  });

  it('fades a part out and back in when its switch is flipped', () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() });
    press();
    const [, music, city] = made.gains;
    e.setMusic(false);
    expect(music.gain.ramps).toEqual([0]);
    expect(city.gain.ramps).toEqual([]);
    e.setCity(false);
    e.setCity(true);
    expect(city.gain.ramps).toEqual([0, 1]);
  });

  it('plays no town sound while the town switch is off, and no beds move', () => {
    const e = createEngine({ music: true, city: false, volumes: defaultVolumes() });
    press();
    const before = made.oscillators;
    for (let i = 0; i < 50; i++) e.update(full(1));
    expect(made.oscillators).toBe(before);
    expect(made.gains.every((g) => g.gain.targets.length === 0)).toBe(true);
  });

  it('eases the town beds towards the mix when the switch is on', () => {
    const e = createEngine({ music: true, city: true, volumes: defaultVolumes() });
    press();
    e.update(full(1));
    expect(made.gains.some((g) => g.gain.targets.length > 0)).toBe(true);
    e.update(full(0));
    expect(made.gains.some((g) => g.gain.targets.includes(0))).toBe(true);
  });

  it('suspends when the tab is hidden and resumes when it is back', () => {
    createEngine({ music: true, city: true, volumes: defaultVolumes() });
    press();
    const c = made.ctx[0];
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(c.suspends).toBe(1);
    const resumes = c.resumes;
    doc.hidden = false;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(c.resumes).toBe(resumes + 1);
  });

  it('does not start from a pointerdown alone: a touch counts only when it ends', () => {
    createEngine({ music: true, city: true, volumes: defaultVolumes() });
    win.dispatchEvent(new Event('pointerdown'));
    expect(made.ctx).toHaveLength(0);
  });

  it('does not start playing from a tap in a hidden tab', () => {
    createEngine({ music: true, city: true, volumes: defaultVolumes() });
    doc.hidden = true;
    press();
    expect(made.ctx[0].resumes).toBe(0);
  });
});

describe('audio engine loudness and platform', () => {
  it('routes the mix master → compressor → limiter → speakers, before the speakers, with a master gain that is not quiet', () => {
    const links: [unknown, unknown][] = [];
    const orig = Node.prototype.connect;
    Node.prototype.connect = function (n: unknown) {
      links.push([this, n]);
      return orig.call(this, n);
    };
    try {
      createEngine({ music: true, city: true, volumes: defaultVolumes() });
      press();
    } finally {
      Node.prototype.connect = orig;
    }
    const ctx = made.ctx[0];
    const [comp, limiter] = ctx.compressors;
    expect(ctx.compressors).toHaveLength(2);
    expect(links.some(([a, b]) => a === made.gains[0] && b === comp)).toBe(true);
    expect(links.some(([a, b]) => a === comp && b === limiter)).toBe(true);
    expect(links.some(([a, b]) => a === limiter && b === ctx.destination)).toBe(true);
    expect(limiter.threshold.value).toBeLessThanOrEqual(-2);
    expect(limiter.ratio.value).toBeGreaterThanOrEqual(20);
    expect(limiter.attack.value).toBeLessThanOrEqual(0.003);
    expect(made.gains[0].gain.value).toBeGreaterThanOrEqual(0.8);
  });

  describe('volumes', () => {
    const started = (prefs = { music: true, city: true, volumes: defaultVolumes() }) => {
      const e = createEngine(prefs, { base: './' });
      press();
      return { e, prefs };
    };
    it('sets each sound by its own gain, from the stored volumes', () => {
      const volumes = { ...defaultVolumes(), water: 0.5, fire: 0 };
      started({ music: true, city: true, volumes });
      const values = made.gains.map((g) => g.gain.value);
      expect(values).toContain(volumeGain(0.5));
      expect(values).toContain(0);
    });
    it('eases to a new level, without a jump, and keeps it in the shared prefs', () => {
      const { e, prefs } = started();
      const before = made.gains.map((g) => g.gain.targets.length);
      e.setVolume('water', 0.5);
      const moved = made.gains.filter((g, i) => g.gain.targets.length > before[i]);
      expect(moved).toHaveLength(1);
      expect(moved[0].gain.targets).toEqual([volumeGain(0.5)]);
      expect(prefs.volumes.water).toBe(0.5);
    });
    it('silences a sound at 0, and a stray value is held to 0..1', () => {
      const { e, prefs } = started();
      e.setVolume('nature', 0);
      expect(made.gains.some((g) => g.gain.targets.includes(0))).toBe(true);
      e.setVolume('nature', 5);
      expect(prefs.volumes.nature).toBe(1);
      e.setVolume('nature', NaN);
      expect(prefs.volumes.nature).toBe(0);
    });
    it('moves the music level, and leaves it silent while Music is off', () => {
      const { e } = started();
      const music = made.gains.find((g) => g.gain.value === 0.6)!;
      e.setVolume('music', 0.5);
      expect(music.gain.targets).toEqual([0.6 * volumeGain(0.5)]);
      e.setMusic(false);
      e.setVolume('music', 1);
      expect(music.gain.targets).toEqual([0.6 * volumeGain(0.5)]);
      e.setMusic(true);
      expect(music.gain.ramps.at(-1)).toBe(0.6);
    });
    it('remembers a volume set before the first tap', () => {
      const prefs = { music: true, city: true, volumes: defaultVolumes() };
      const e = createEngine(prefs, { base: './' });
      e.setVolume('fire', 0.25);
      expect(prefs.volumes.fire).toBe(0.25);
      press();
      expect(made.gains.map((g) => g.gain.value)).toContain(volumeGain(0.25));
    });
    it('does nothing, and does not throw, where Web Audio is missing', () => {
      delete win.AudioContext;
      const prefs = { music: true, city: true, volumes: defaultVolumes() };
      const e = createEngine(prefs);
      expect(() => e.setVolume('water', 0.3)).not.toThrow();
      expect(prefs.volumes.water).toBe(0.3);
    });
    it('plays each bed from dark noise between two edges, with a slow swell', () => {
      started();
      expect(BED_VOICES.water).toBeDefined();
      // one slow oscillator for the swell and one for the drift of each bed
      expect(made.oscillators).toBe(Object.keys(BED_VOICES).length * 2);
    });
  });
});
