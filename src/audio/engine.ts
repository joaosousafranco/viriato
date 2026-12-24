import type { CivId } from '../sim/civs';
import { LAYERS, type Layer, type Mix } from './mix';
import type { SoundPrefs } from './prefs';
import { trackFor, trackUrl } from './tracks';
import { BED_GAINS, CITY_LEVEL, MASTER_GAIN, MUSIC_LEVEL } from './voicing';

/**
 * The Web Audio side. It only plays: what the town sounds like is decided by `cityMix`, and which recording plays by `trackFor`, both tested.
 * One context, started on the first tap (lifted finger), click or key; does nothing at all where Web Audio is missing.
 */
export interface Engine {
  setMusic(on: boolean): void;
  setCity(on: boolean): void;
  setCiv(civ: CivId): void;
  /** Feed it the mix a few times a second; each layer eases towards its level. */
  update(mix: Mix): void;
}

const FADE = 0.5; // seconds to fade a part in or out
const MUSIC_FADE = 3; // seconds to bring a recording in, or to crossfade to the next

/** Filtered noise beds. `crowd` has none: a murmur made of noise sounds artificial, so that layer is not played. */
const BEDS: Partial<Record<Layer, { type: BiquadFilterType; freq: number; q: number; gain: number }>> = {
  fire: { type: 'bandpass', freq: 1400, q: 0.6, gain: BED_GAINS.fire! },
  market: { type: 'bandpass', freq: 700, q: 0.8, gain: BED_GAINS.market! },
  water: { type: 'bandpass', freq: 800, q: 0.5, gain: BED_GAINS.water! },
  nature: { type: 'highpass', freq: 4200, q: 0.4, gain: BED_GAINS.nature! },
};

/** Short one-off sounds, with how often (per second) each plays at full level. */
const ONE_OFFS: Partial<Record<Layer, { rate: number; play: (c: AudioContext, out: AudioNode, t: number) => void }>> = {
  fire: { rate: 6, play: (c, o, t) => click(c, o, t, 2600, 0.05, 0.3) },
  work: { rate: 1.6, play: (c, o, t) => tone(c, o, t, 420, 0.09, 0.3, 'triangle') },
  building: { rate: 1.6, play: (c, o, t) => tone(c, o, t, 260, 0.12, 0.3, 'triangle') },
  nature: { rate: 0.35, play: (c, o, t) => chirp(c, o, t) },
};

function tone(c: AudioContext, out: AudioNode, t: number, f: number, len: number, vol: number, type: OscillatorType): void {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

function click(c: AudioContext, out: AudioNode, t: number, f: number, len: number, vol: number): void {
  tone(c, out, t, f * (0.7 + Math.random() * 0.6), len, vol, 'sawtooth');
}

function chirp(c: AudioContext, out: AudioNode, t: number): void {
  const o = c.createOscillator();
  const g = c.createGain();
  const base = 2200 + Math.random() * 1800;
  o.frequency.setValueAtTime(base, t);
  o.frequency.exponentialRampToValueAtTime(base * 1.4, t + 0.08);
  g.gain.setValueAtTime(0.2, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.15);
}

export function createEngine(initial: SoundPrefs, opts: { base?: string } = {}): Engine {
  const base = opts.base ?? import.meta.env.BASE_URL;
  const Ctx: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  const prefs = initial; // shared with the menu: one source of truth
  let civ: CivId = 'rome';
  let latest: Mix | null = null;
  if (!Ctx) return { setMusic: (on) => void (prefs.music = on), setCity: (on) => void (prefs.city = on), setCiv: () => {}, update: () => {} };

  let ctx: AudioContext | null = null;
  let musicGain: GainNode;
  let cityGain: GainNode;
  const beds = new Map<Layer, GainNode>();
  let playing: { file: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  const recordings = new Map<string, Promise<AudioBuffer | null>>();

  function ramp(g: GainNode, v: number, secs: number): void {
    const t = ctx!.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(v, t + secs);
  }

  function build(): void {
    ctx = new Ctx!();
    const master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    // a compressor in front of the speakers: loud enough on small ones, with a limiter holding the peaks near -1 dBFS
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 10;
    comp.ratio.value = 8;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;
    // then a limiter, to catch the peaks the compressor lets through
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;
    master.connect(comp);
    comp.connect(limiter);
    limiter.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = prefs.music ? MUSIC_LEVEL : 0;
    cityGain = ctx.createGain();
    cityGain.gain.value = prefs.city ? CITY_LEVEL : 0;
    musicGain.connect(master);
    cityGain.connect(master);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const l of LAYERS) {
      const cfg = BEDS[l];
      if (!cfg) continue;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = cfg.type;
      f.frequency.value = cfg.freq;
      f.Q.value = cfg.q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(cityGain);
      src.start();
      beds.set(l, g);
    }
    syncMusic();
    if (latest) update(latest);
  }

  /** Each recording is fetched and decoded once; a failure is forgotten, so a later switch or civilization change tries again. */
  function recording(file: string, url: string): Promise<AudioBuffer | null> {
    let p = recordings.get(file);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        .then((raw) => ctx!.decodeAudioData(raw))
        .catch(() => {
          recordings.delete(file);
          return null;
        });
      recordings.set(file, p);
    }
    return p;
  }

  /** Make the recording of the current civilization the one playing, crossfading from the last. Nothing is fetched while Music is off or before the first gesture. */
  function syncMusic(): void {
    if (!ctx || !prefs.music) return;
    const file = trackFor(civ);
    if (playing?.file === file) return;
    void recording(file, trackUrl(civ, base)).then((buf) => {
      if (!ctx || !buf || !prefs.music || trackFor(civ) !== file || playing?.file === file) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true; // the files are cut to loop with no seam
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(musicGain);
      src.start();
      ramp(gain, 1, MUSIC_FADE);
      if (playing) {
        ramp(playing.gain, 0, MUSIC_FADE);
        playing.src.stop(ctx.currentTime + MUSIC_FADE + 0.1);
        // a decoded track is ~80 MB: forget the old one, so it is freed once it has faded out (fetched again if needed)
        recordings.delete(playing.file);
      }
      playing = { file, src, gain };
    });
  }

  function unlock(): void {
    if (!ctx) build();
    if (document.hidden) return;
    void ctx!.resume();
  }
  // A touch only counts as a user activation when it ends (iOS: touchend/click; Chrome: pointerup too), never on pointerdown.
  for (const e of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(e, unlock, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  });

  function update(mix: Mix): void {
    latest = mix;
    if (!ctx || ctx.state !== 'running' || !prefs.city) return;
    const t = ctx.currentTime;
    for (const l of LAYERS) {
      const bed = beds.get(l);
      if (bed) bed.gain.setTargetAtTime(mix[l] * BEDS[l]!.gain, t, 0.5);
      const one = ONE_OFFS[l];
      // four updates a second: the chance of one sound per update
      if (one && Math.random() < (mix[l] * one.rate) / 4) one.play(ctx, cityGain, t + Math.random() * 0.2);
    }
  }

  return {
    setMusic(on) {
      prefs.music = on;
      if (ctx) ramp(musicGain, on ? MUSIC_LEVEL : 0, FADE);
      if (on) syncMusic();
    },
    setCity(on) {
      prefs.city = on;
      if (ctx) ramp(cityGain, on ? CITY_LEVEL : 0, FADE);
    },
    setCiv(c) {
      civ = c;
      syncMusic();
    },
    update,
  };
}
