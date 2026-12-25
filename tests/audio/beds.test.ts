import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEngine } from '../../src/audio/engine';
import { LAYERS, type Layer, type Mix } from '../../src/audio/mix';
import { defaultVolumes, VOLUME_KEYS, type SoundPrefs, type VolumeKey } from '../../src/audio/prefs';
import engineSource from '../../src/audio/engine.ts?raw';
import { BED_VOICES, MUSIC_LEVEL, volumeGain } from '../../src/audio/voicing';

/**
 * A Web Audio stand-in that remembers the whole graph (who connects to whom), every filter's settings,
 * every noise buffer's samples and every call made on a gain, so the tests can follow a bed from its noise to the speakers.
 */
class Param {
  value = 0;
  calls: string[] = [];
  targets: { v: number; tc: number }[] = [];
  cancelScheduledValues(): void {
    this.calls.push('cancel');
  }
  setValueAtTime(v: number): void {
    this.calls.push('setValue');
    this.value = v;
  }
  linearRampToValueAtTime(): void {
    this.calls.push('linearRamp');
  }
  exponentialRampToValueAtTime(): void {
    this.calls.push('expRamp');
  }
  setTargetAtTime(v: number, _t: number, tc: number): void {
    this.calls.push('target');
    this.targets.push({ v, tc });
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
  buffer: { samples: Float32Array } | null = null;
  loop = false;
  out: unknown[] = [];
  connect(n: unknown): unknown {
    this.out.push(n);
    return n;
  }
  start(): void {}
  stop(): void {}
}
let nodes: { gains: Node[]; filters: Node[]; sources: Node[]; oscillators: Node[]; buffers: Float32Array[] };
class Ctx {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = new Node();
  createGain(): Node {
    const n = new Node();
    nodes.gains.push(n);
    return n;
  }
  createBuffer(_c: number, len: number): { samples: Float32Array; getChannelData(): Float32Array } {
    const samples = new Float32Array(len);
    nodes.buffers.push(samples);
    return { samples, getChannelData: () => samples };
  }
  createDynamicsCompressor = (): Node => new Node();
  createBufferSource = (): Node => {
    const n = new Node();
    nodes.sources.push(n);
    return n;
  };
  createBiquadFilter = (): Node => {
    const n = new Node();
    nodes.filters.push(n);
    return n;
  };
  createOscillator = (): Node => {
    const n = new Node();
    nodes.oscillators.push(n);
    return n;
  };
  decodeAudioData = (): Promise<unknown> => Promise.resolve({});
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    return Promise.resolve();
  }
}

let win: EventTarget & { AudioContext?: unknown; setInterval: typeof setInterval };
beforeEach(() => {
  nodes = { gains: [], filters: [], sources: [], oscillators: [], buffers: [] };
  vi.stubGlobal('fetch', () => new Promise(() => {})); // no recording ever arrives: the music bus stays as the engine set it
  win = Object.assign(new EventTarget(), { AudioContext: Ctx, setInterval: (() => 0) as unknown as typeof setInterval });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
});
afterEach(() => vi.unstubAllGlobals());

const start = (prefs: SoundPrefs = { music: true, city: true, volumes: defaultVolumes() }) => {
  const e = createEngine(prefs, { base: './' });
  win.dispatchEvent(new Event('pointerup'));
  // creation order in the engine: master, music, city, then a volume node per layer
  const [master, music, city] = nodes.gains;
  return { e, prefs, master, music, city };
};
/** Every node reached from `from`, following connections. */
const reach = (from: Node): Set<unknown> => {
  const seen = new Set<unknown>();
  const walk = (n: unknown): void => {
    if (seen.has(n) || !(n instanceof Node)) return;
    seen.add(n);
    n.out.forEach(walk);
  };
  walk(from);
  return seen;
};
const rms = (d: Float32Array): number => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
/** Sample-to-sample change against loudness: white noise is near 1.4, pink about half, brown far lower. */
const brightness = (d: Float32Array): number => {
  let diff = 0;
  for (let i = 1; i < d.length; i++) diff += (d[i] - d[i - 1]) ** 2;
  return Math.sqrt(diff / d.length) / rms(d);
};
const beds = (): { layer: Layer; src: Node }[] => nodes.sources.map((src, i) => ({ layer: LAYERS.filter((l) => BED_VOICES[l])[i], src })); // the engine makes them in LAYERS order

describe('town beds, as built by the engine', () => {
  it('makes one looping noise source per bed, and no other', () => {
    start();
    expect(nodes.sources).toHaveLength(Object.keys(BED_VOICES).length);
    expect(nodes.sources.every((s) => s.loop)).toBe(true);
  });

  it('runs every bed through a high-pass at its low edge and then a low-pass at its high edge, both inside 200..1300 Hz', () => {
    start();
    for (const { layer, src } of beds()) {
      const voice = BED_VOICES[layer]!;
      const hp = src.out[0] as Node;
      const lp = hp.out[0] as Node;
      expect(hp.type, layer).toBe('highpass');
      expect(lp.type, layer).toBe('lowpass');
      expect(hp.frequency.value, layer).toBe(voice.low);
      expect(lp.frequency.value, layer).toBe(voice.high);
      expect(hp.frequency.value, layer).toBeGreaterThanOrEqual(200);
      expect(lp.frequency.value, layer).toBeLessThanOrEqual(1300);
    }
  });

  it('lets no bed reach the town without passing both filters (no unfiltered path)', () => {
    start();
    const [, , city] = nodes.gains;
    for (const { src } of beds()) {
      const hp = src.out[0] as Node;
      expect(src.out).toHaveLength(1);
      expect(hp.out).toHaveLength(1);
      expect(reach(src).has(city)).toBe(true);
      expect(reach(src).has(hp.out[0])).toBe(true);
    }
    expect(nodes.filters.filter((f) => f.type === 'highpass')).toHaveLength(Object.keys(BED_VOICES).length);
    expect(nodes.filters.filter((f) => f.type === 'lowpass')).toHaveLength(Object.keys(BED_VOICES).length);
    expect(nodes.filters.every((f) => f.type === 'highpass' || f.type === 'lowpass')).toBe(true); // no bandpass left
  });

  it('fills the noise buffers as pink and brown only, each normalised to the same loudness, none white', () => {
    start();
    const colours = new Set(Object.values(BED_VOICES).map((v) => v!.noise));
    expect([...colours].sort()).toEqual(['brown', 'pink']);
    expect(nodes.buffers).toHaveLength(2);
    // white noise made from the same kind of source: the reference for "bright"
    const white = new Float32Array(48000).map(() => Math.random() * 2 - 1);
    for (const buf of nodes.buffers) {
      expect(rms(buf)).toBeCloseTo(0.25, 2);
      expect(Math.max(...buf.map(Math.abs))).toBeLessThanOrEqual(1);
      expect(brightness(buf)).toBeLessThan(brightness(white) * 0.7);
    }
  });

  it('gives each bed the buffer of its own colour', () => {
    start();
    const [pink, brown] = nodes.buffers; // the engine fills pink first
    for (const { layer, src } of beds()) {
      const want = BED_VOICES[layer]!.noise === 'pink' ? pink : brown;
      expect(src.buffer!.samples, layer).toBe(want);
    }
  });

  it('no longer uses white noise anywhere in the engine', () => {
    const engine = engineSource;
    expect(engine).not.toMatch(/fillWhite|Math\.random\(\)\s*\*\s*2\s*-\s*1/);
    expect(engine).not.toMatch(/bandpass/);
  });
});

describe('volume sliders, as wired by the engine', () => {
  const SOUND_KEYS = VOLUME_KEYS.filter((k) => k !== 'music');
  /** The gain nodes a slider moved: they have a target and nothing else on them. */
  const moved = (before: number[]): Node[] => nodes.gains.filter((g, i) => g.gain.calls.length > (before[i] ?? 0));
  const snapshot = (): number[] => nodes.gains.map((g) => g.gain.calls.length);

  for (const key of SOUND_KEYS) {
    it(`${key}: ramps exactly one gain towards its level, slowly, and never sets its value outright`, () => {
      const { e } = start();
      const before = snapshot();
      e.setVolume(key, 0.4);
      const hit = moved(before);
      expect(hit).toHaveLength(1);
      expect(hit[0].gain.calls.slice(before[nodes.gains.indexOf(hit[0])])).toEqual(['target']);
      expect(hit[0].gain.targets.at(-1)!.v).toBe(volumeGain(0.4));
      expect(hit[0].gain.targets.at(-1)!.tc).toBeGreaterThan(0); // a time constant of 0 would be a jump
      expect(hit[0].gain.targets.at(-1)!.tc).toBeLessThanOrEqual(0.2); // and it must still follow the finger
    });
    it(`${key}: 0 silences that sound's gain and leaves the others alone`, () => {
      const { e } = start();
      const before = snapshot();
      e.setVolume(key, 0);
      const hit = moved(before);
      expect(hit).toHaveLength(1);
      expect(hit[0].gain.targets.at(-1)!.v).toBe(0);
    });
  }

  it('sends each slider to a different gain', () => {
    const { e } = start();
    const hit = SOUND_KEYS.map((key) => {
      const before = snapshot();
      e.setVolume(key, 0.2);
      return moved(before)[0];
    });
    expect(new Set(hit).size).toBe(SOUND_KEYS.length);
  });

  it('puts each slider before its own bed: the bed reaches the town through exactly that gain', () => {
    const { e, city } = start();
    for (const [layer, key] of [['water', 'water'], ['nature', 'nature'], ['fire', 'fire'], ['market', 'market']] as [Layer, VolumeKey][]) {
      const src = beds().find((b) => b.layer === layer)!.src;
      const before = snapshot();
      e.setVolume(key, 0.3);
      const slider = moved(before)[0];
      expect(reach(src).has(slider), `${layer} bed passes the ${key} slider`).toBe(true);
      expect(slider.out).toEqual([city]);
      for (const other of beds().filter((b) => b.layer !== layer)) expect(reach(other.src).has(slider), `${other.layer} does not`).toBe(false);
    }
  });

  it('puts the one-off sounds (taps, crackles, chirps) behind the same slider as their layer', () => {
    const { e, city } = start();
    vi.spyOn(Math, 'random').mockReturnValue(0); // every chance comes up: each layer plays its one-off
    try {
      for (const layer of ['fire', 'work', 'building', 'nature'] as Layer[]) {
        const first = nodes.oscillators.length;
        e.update(Object.fromEntries(LAYERS.map((l) => [l, l === layer ? 1 : 0])) as Mix);
        const fresh = nodes.oscillators.slice(first);
        expect(fresh.length, layer).toBeGreaterThan(0);
        const before = snapshot();
        e.setVolume(layer as VolumeKey, 0.5);
        const slider = moved(before)[0];
        expect(slider.out).toEqual([city]);
        for (const o of fresh) expect(reach(o).has(slider), `${layer} one-off passes its slider`).toBe(true);
      }
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('applies every volume set before the first tap when audio starts', () => {
    const prefs: SoundPrefs = { music: true, city: true, volumes: defaultVolumes() };
    const e = createEngine(prefs, { base: './' });
    const set: Record<string, number> = { music: 0.5, water: 0.2, nature: 0.3, fire: 0.4, market: 0.6, work: 0.7, building: 0.8 };
    for (const [k, v] of Object.entries(set)) e.setVolume(k as VolumeKey, v);
    expect(nodes.gains).toHaveLength(0);
    win.dispatchEvent(new Event('pointerup'));
    const values = nodes.gains.map((g) => g.gain.value);
    for (const k of SOUND_KEYS) expect(values, k).toContain(volumeGain(set[k]));
    expect(values).toContain(MUSIC_LEVEL * volumeGain(0.5));
  });

  it('starts a sound at 0 when its stored volume is 0, whatever the town switch says', () => {
    const volumes = { ...defaultVolumes(), market: 0 };
    start({ music: true, city: true, volumes });
    expect(nodes.gains.filter((g) => g.gain.value === 0).length).toBeGreaterThan(0);
  });
});

describe('music volume and the Music switch', () => {
  it('starts at the slider level when Music is on', () => {
    const { music } = start({ music: true, city: true, volumes: { ...defaultVolumes(), music: 0.5 } });
    expect(music.gain.value).toBeCloseTo(MUSIC_LEVEL * 0.25);
  });
  it('starts silent when Music is off, whatever the slider says', () => {
    const { music } = start({ music: false, city: true, volumes: { ...defaultVolumes(), music: 0.5 } });
    expect(music.gain.value).toBe(0);
  });
  it('eases to the new music level without setting a value outright (it holds the current one, then targets)', () => {
    const { e, music } = start();
    const at = music.gain.value;
    e.setVolume('music', 0.5);
    expect(music.gain.calls.slice(-3)).toEqual(['cancel', 'setValue', 'target']);
    expect(music.gain.value).toBe(at); // the "set" re-pins the current value, so there is no jump
    expect(music.gain.targets.at(-1)!.v).toBeCloseTo(MUSIC_LEVEL * 0.25);
    expect(music.gain.targets.at(-1)!.tc).toBeGreaterThan(0);
  });
  it('0 silences the music', () => {
    const { e, music } = start();
    e.setVolume('music', 0);
    expect(music.gain.targets.at(-1)!.v).toBe(0);
  });
  it('keeps the music at 0 while Music is off, then brings it to the slider level when switched on', () => {
    const { e, music, prefs } = start({ music: false, city: true, volumes: defaultVolumes() });
    const calls = music.gain.calls.length;
    e.setVolume('music', 0.5);
    expect(music.gain.calls.length).toBe(calls); // nothing was asked of the music bus
    expect(music.gain.value).toBe(0);
    expect(prefs.volumes.music).toBe(0.5); // but the choice is kept
    e.setMusic(true);
    expect(music.gain.calls.at(-1)).toBe('linearRamp');
    // the ramp's target is the slider's level, not full level
    const ramps: number[] = [];
    (music.gain as unknown as { linearRampToValueAtTime(v: number): void }).linearRampToValueAtTime = (v) => void ramps.push(v);
    e.setMusic(false);
    e.setMusic(true);
    expect(ramps).toEqual([0, MUSIC_LEVEL * 0.25]);
  });
  it('does not touch the town sounds when the music slider moves, or the music when a town slider moves', () => {
    const { e, music } = start();
    const calls = music.gain.calls.length;
    e.setVolume('water', 0.1);
    expect(music.gain.calls.length).toBe(calls);
    const others = nodes.gains.filter((g) => g !== music).map((g) => g.gain.calls.length);
    e.setVolume('music', 0.1);
    expect(nodes.gains.filter((g) => g !== music).map((g) => g.gain.calls.length)).toEqual(others);
  });
});
