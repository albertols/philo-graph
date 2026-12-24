// Deterministic PRNG (mulberry32) plus small helpers. No dependency on Math.random anywhere in the spike.
export function mulberry32(seed) {
  let a = seed >>> 0
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeRng(seed) {
  const rand = mulberry32(seed)
  const int = (n) => Math.floor(rand() * n)
  const pick = (arr) => arr[int(arr.length)]
  const chance = (p) => rand() < p
  // index in [0, n) skewed towards 0; larger exponent means a heavier head
  const skewed = (n, exponent = 2) => Math.min(n - 1, Math.floor(n * Math.pow(rand(), exponent)))
  const shuffle = (arr) => {
    const a = arr.slice()
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(i + 1)
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  return { rand, int, pick, chance, skewed, shuffle }
}

// Sampler over ranks 0..n-1 with probability proportional to 1 / (rank + 1) ^ s
export function zipfSampler(n, s, rand) {
  const cdf = new Float64Array(n)
  let sum = 0
  for (let i = 0; i < n; i++) {
    sum += 1 / Math.pow(i + 1, s)
    cdf[i] = sum
  }
  return function sample() {
    const x = rand() * sum
    let lo = 0
    let hi = n - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cdf[mid] < x) lo = mid + 1
      else hi = mid
    }
    return lo
  }
}
