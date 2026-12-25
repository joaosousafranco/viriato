import type { CivId } from '../sim/civs';
import { LAYERS, type Layer, type Mix } from './mix';
import { fillBrown, fillPink, type Fill } from './noise';
import type { SoundPrefs, VolumeKey } from './prefs';
import { trackFor, trackUrl } from './tracks';
import { BED_VOICES, CITY_LEVEL, MASTER_GAIN, MUSIC_LEVEL, volumeGain } from './voicing';

/**
 * The Web Audio side. It only plays: what the town sounds like is decided by `cityMix`, and which recording plays by `trackFor`, both tested.
 * One context, started on the first tap (lifted finger), click or key; does nothing at all where Web Audio is missing.
 */
export interface Engine {
  setMusic(on: boolean): void;
  setCity(on: boolean): void;
  /** One sound's volume, 0 to 1; it eases to the new level. The value is also kept in the shared prefs. */
  setVolume(key: VolumeKey, v: number): void;
  setCiv(civ: CivId): void;
  /** Feed it the mix a few times a second; each layer eases towards its level. */
  update(mix: Mix): void;
}

const FADE = 0.5; // seconds to fade a part in or out
const VOLUME_EASE = 0.05; // time constant (s) of a slider move: quick to follow, too slow to click
const MUSIC_FADE = 3; // seconds to bring a recording in, or to crossfade to the next

/** The beds are made of dark noise: see `BED_VOICES`. `crowd` has none: a murmur made of noise sounds artificial, so that layer is not played. */
const NOISE: Record<'pink' | 'brown', Fill> = { pink: fillPink, brown: fillBrown };

/** Which slider sets each layer of the town. `crowd` has no sound, so no slider. */
const SLIDER: Partial<Record<Layer, VolumeKey>> = { fire: 'fire', market: 'market', water: 'water', nature: 'nature', work: 'work', building: 'building' };

/** Short one-off sounds, with how often (per second) each plays at full level. */
const ONE_OFFS: Partial<Record<Layer, { rate: number; play: (c: AudioContext, out: AudioNode, t: number) => void }>> = {
  fire: { rate: 5, play: (c, o, t) => click(c, o, t, 1100, 0.06, 0.1) },
  work: { rate: 1.4, play: (c, o, t) => tone(c, o, t, 380, 0.14, 0.12, 'sine') },
  building: { rate: 1.4, play: (c, o, t) => tone(c, o, t, 300, 0.16, 0.14, 'sine') },
  nature: { rate: 0.25, play: (c, o, t) => chirp(c, o, t) },
};

function tone(c: AudioContext, out: AudioNode, t: number, f: number, len: number, vol: number, type: OscillatorType): void {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  // a few milliseconds of rise, so it is a soft tap and not a click
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}

function click(c: AudioContext, out: AudioNode, t: number, f: number, len: number, vol: number): void {
  tone(c, out, t, f * (0.7 + Math.random() * 0.6), len, vol, 'triangle');
}

function chirp(c: AudioContext, out: AudioNode, t: number): void {
  const o = c.createOscillator();
  const g = c.createGain();
  const base = 1700 + Math.random() * 1100;
  o.frequency.setValueAtTime(base, t);
  o.frequency.exponentialRampToValueAtTime(base * 1.3, t + 0.1);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.09, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.18);
}

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

export function createEngine(initial: SoundPrefs, opts: { base?: string } = {}): Engine {
  const base = opts.base ?? import.meta.env.BASE_URL;
  const Ctx: typeof AudioContext | undefined = typeof window === 'undefined' ? undefined : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  const prefs = initial; // shared with the menu: one source of truth
  let civ: CivId = 'rome';
  let latest: Mix | null = null;
  if (!Ctx) return {
      setMusic: (on) => void (prefs.music = on),
      setCity: (on) => void (prefs.city = on),
      setVolume: (key, v) => void (prefs.volumes[key] = clamp01(v)),
      setCiv: () => {},
      update: () => {},
    };

  let ctx: AudioContext | null = null;
  let musicGain: GainNode;
  let cityGain: GainNode;
  const beds = new Map<Layer, GainNode>();
  /** Each layer's own volume, between its sounds and the town: the slider moves this. */
  const volumes = new Map<Layer, GainNode>();
  let playing: { file: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  const recordings = new Map<string, Promise<AudioBuffer | null>>();

  const musicTarget = (): number => (prefs.music ? MUSIC_LEVEL * volumeGain(prefs.volumes.music) : 0);

  /** A slow wobble: an oscillator of `rate` Hz and `depth` added to a parameter, each bed at its own pace and phase. */
  function slowly(c: AudioContext, param: AudioParam, rate: number, depth: number): void {
    const lfo = c.createOscillator();
    lfo.frequency.value = rate * (0.85 + Math.random() * 0.3);
    const amount = c.createGain();
    amount.gain.value = depth;
    lfo.connect(amount).connect(param);
    lfo.start(c.currentTime + Math.random() * 10);
  }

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
    musicGain.gain.value = musicTarget();
    cityGain = ctx.createGain();
    cityGain.gain.value = prefs.city ? CITY_LEVEL : 0;
    musicGain.connect(master);
    cityGain.connect(master);
    // one buffer of each colour, shared by the beds; long enough that the loop is not heard
    const noise = {} as Record<'pink' | 'brown', AudioBuffer>;
    for (const colour of ['pink', 'brown'] as const) {
      noise[colour] = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
      NOISE[colour](noise[colour].getChannelData(0), Math.random, 0.25);
    }
    for (const l of LAYERS) {
      const slider = SLIDER[l];
      const vol = ctx.createGain();
      vol.gain.value = slider ? volumeGain(prefs.volumes[slider]) : 1;
      vol.connect(cityGain);
      volumes.set(l, vol);
      const cfg = BED_VOICES[l];
      if (!cfg) continue;
      const src = ctx.createBufferSource();
      src.buffer = noise[cfg.noise];
      src.loop = true;
      // dark noise, kept between two edges: no rumble the phone cannot play, no hiss
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = cfg.low;
      hp.Q.value = 0.5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = cfg.high;
      lp.Q.value = 0.5;
      const swell = ctx.createGain(); // slow rise and fall; the slider and the mix come after
      swell.gain.value = 1;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(hp).connect(lp).connect(swell).connect(g).connect(vol);
      slowly(ctx, swell.gain, cfg.swell.rate, cfg.swell.depth);
      slowly(ctx, lp.frequency, cfg.drift.rate, cfg.drift.depth * cfg.high);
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
      if (bed) bed.gain.setTargetAtTime(mix[l] * BED_VOICES[l]!.gain, t, 0.5);
      const one = ONE_OFFS[l];
      // four updates a second: the chance of one sound per update
      const slider = SLIDER[l];
      // a layer turned down to 0 makes no one-off sounds either
      if (one && !(slider && prefs.volumes[slider] <= 0) && Math.random() < (mix[l] * one.rate) / 4) one.play(ctx, volumes.get(l) ?? cityGain, t + Math.random() * 0.2);
    }
  }

  return {
    setMusic(on) {
      prefs.music = on;
      if (ctx) ramp(musicGain, musicTarget(), FADE);
      if (on) syncMusic();
    },
    setCity(on) {
      prefs.city = on;
      if (ctx) ramp(cityGain, on ? CITY_LEVEL : 0, FADE);
    },
    setVolume(key, v) {
      prefs.volumes[key] = clamp01(v);
      if (!ctx) return;
      const t = ctx.currentTime;
      if (key === 'music') {
        // while Music is off the level stays at 0; the new volume is used when it is switched on
        if (prefs.music) {
          musicGain.gain.cancelScheduledValues(t);
          musicGain.gain.setValueAtTime(musicGain.gain.value, t);
          musicGain.gain.setTargetAtTime(musicTarget(), t, VOLUME_EASE);
        }
        return;
      }
      for (const [l, k] of Object.entries(SLIDER) as [Layer, VolumeKey][]) {
        if (k === key) volumes.get(l)?.gain.setTargetAtTime(volumeGain(prefs.volumes[key]), t, VOLUME_EASE);
      }
    },
    setCiv(c) {
      civ = c;
      syncMusic();
    },
    update,
  };
}
