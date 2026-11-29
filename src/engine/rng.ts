/**
 * Reproducible / crypto-backed PRNG mirroring Python's random.Random / secrets.SystemRandom API.
 */
export class RNG {
  private state: number | null;
  private spareGauss: number | null = null;

  constructor(seed?: number | null) {
    if (seed !== undefined && seed !== null && Number.isFinite(seed)) {
      this.state = (Math.floor(seed) >>> 0) || 1;
    } else {
      this.state = null;
    }
  }

  /** Returns float in [0, 1) */
  random(): number {
    if (this.state === null) {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        return arr[0] / 4294967296;
      }
      return Math.random();
    }
    // Mulberry32
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [lo, hi] inclusive */
  randint(lo: number, hi: number): number {
    if (hi <= lo) return lo;
    return lo + Math.floor(this.random() * (hi - lo + 1));
  }

  /** Float in [lo, hi) */
  uniform(lo: number, hi: number): number {
    return lo + this.random() * (hi - lo);
  }

  /** Gaussian N(mu, sigma) via Box-Muller */
  gauss(mu: number, sigma: number): number {
    if (this.spareGauss !== null) {
      const val = this.spareGauss;
      this.spareGauss = null;
      return mu + val * sigma;
    }
    let u = 0;
    let v = 0;
    while (u <= 1e-12) u = this.random();
    v = this.random();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    const z0 = mag * Math.cos(2.0 * Math.PI * v);
    const z1 = mag * Math.sin(2.0 * Math.PI * v);
    this.spareGauss = z1;
    return mu + z0 * sigma;
  }

  choice<T>(seq: readonly T[]): T {
    return seq[this.randint(0, seq.length - 1)];
  }

  choices<T>(items: readonly T[], weights: readonly number[], k = 1): T[] {
    const out: T[] = [];
    for (let i = 0; i < k; i++) {
      out.push(this.weightedChoice(items, weights));
    }
    return out;
  }

  weightedChoice<T>(items: readonly T[], weights: readonly number[]): T {
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      if (weights[i] > 0) total += weights[i];
    }
    if (total <= 0) {
      return items[this.randint(0, items.length - 1)];
    }
    const r = this.uniform(0, total);
    let acc = 0;
    for (let i = 0; i < items.length; i++) {
      const w = weights[i] > 0 ? weights[i] : 0;
      acc += w;
      if (acc >= r) return items[i];
    }
    return items[items.length - 1];
  }

  sample<T>(seq: readonly T[], k: number): T[] {
    const copy = [...seq];
    this.shuffle(copy);
    return copy.slice(0, k);
  }

  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.randint(0, i);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
}
