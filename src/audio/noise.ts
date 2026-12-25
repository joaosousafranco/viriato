/**
 * Noise to fill the loop of a bed. White noise through a filter sounds like static; pink and brown noise
 * fall off towards the high end, as wind and water do. Pure: the random source is passed in, so it is tested.
 * Each fill ends up the same loudness (`level` is the RMS), whatever its colour, so the beds are set by gain alone.
 */
export type Fill = (out: Float32Array, rand: () => number, level: number) => void;

/** How many samples at each end are blended so the loop has no jump. */
const seamOf = (n: number): number => Math.min(Math.floor(n / 8), 2400);

/**
 * Makes a Fill from a raw generator. The raw sound is made `seam` samples longer than the buffer; that extra tail
 * continues the sound past the end, and is faded into the first `seam` samples, so the last sample runs on into the
 * first as any two neighbours do. Then it is scaled to the wanted loudness.
 */
function looped(raw: (buf: Float32Array, rand: () => number) => void): Fill {
  return (out, rand, level) => {
    const n = out.length;
    const seam = seamOf(n);
    const ext = new Float32Array(n + seam);
    raw(ext, rand);
    for (let i = 0; i < n; i++) out[i] = ext[i];
    for (let i = 0; i < seam; i++) {
      const w = i / seam;
      out[i] = ext[n + i] * (1 - w) + ext[i] * w;
    }
    let sum = 0;
    for (let i = 0; i < n; i++) sum += out[i] * out[i];
    const k = sum > 0 ? level / Math.sqrt(sum / n) : 0;
    for (let i = 0; i < n; i++) out[i] = Math.max(-1, Math.min(1, out[i] * k));
  };
}

export const fillWhite: Fill = looped((out, rand) => {
  for (let i = 0; i < out.length; i++) out[i] = rand() * 2 - 1;
});

/** Paul Kellet's pink-noise filter: about -3 dB per octave. */
export const fillPink: Fill = looped((out, rand) => {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < out.length; i++) {
    const w = rand() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
  }
});

/** A leaky random walk: about -6 dB per octave, a soft rumble. The leak keeps it from drifting off. */
export const fillBrown: Fill = looped((out, rand) => {
  let last = 0;
  for (let i = 0; i < out.length; i++) {
    last = (last + 0.02 * (rand() * 2 - 1)) / 1.02;
    out[i] = last;
  }
});
