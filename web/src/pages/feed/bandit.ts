// A8: Thompson sampling pe variantele unei reclame (A, B, C ale aceluiași job).
//
// Fiecare variantă e o „monedă” cu o șansă necunoscută de a ține omul. Ce știm despre șansa ei e o distribuție Beta:
//   succese = afișări privite cel puțin 3 s + 1,5 × voturi de festival + 1 × voturi de acasă
//   eșecuri = afișări privite sub 3 s
//   Beta(1 + succese, 1 + eșecuri)
// Feed-ul trage câte un număr din fiecare Beta și pune prima varianta cu numărul cel mai mare (Thompson sampling):
// cea care pare mai bună e arătată mai des, dar și celelalte își primesc șansa.
// Clasamentul repetă tragerea de 20.000 de ori: procentul în care o variantă iese prima = P(e cea mai bună).

export interface ArmStats {
  views: number
  hooked_views: number
  votes_festival: number
  votes_home: number
}

export const VOT_FESTIVAL = 1.5
export const VOT_ACASA = 1

export function posterior(s: ArmStats): { a: number; b: number } {
  const hooked = Math.min(s.hooked_views, s.views)
  return {
    a: 1 + hooked + VOT_FESTIVAL * s.votes_festival + VOT_ACASA * s.votes_home,
    b: 1 + Math.max(0, s.views - hooked),
  }
}

/** Media Beta-ului: cât de des ține varianta omul, după datele de până acum. */
export function rataEstimata(s: ArmStats): number {
  const { a, b } = posterior(s)
  return a / (a + b)
}

type Rng = () => number

/** Generator determinist (mulberry32): aceleași date dau același procent, deci numărul nu pâlpâie la refresh. */
export function seeded(seed: number): Rng {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function normal(rng: Rng): number {
  // Box-Muller
  const u = rng() || 1e-12
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng())
}

/** Gamma(k, 1) pentru k ≥ 1 (Marsaglia și Tsang, 2000). Aici k e mereu ≥ 1, din prior. */
function gamma(k: number, rng: Rng): number {
  const d = k - 1 / 3
  const c = 1 / Math.sqrt(9 * d)
  for (;;) {
    let x: number
    let v: number
    do {
      x = normal(rng)
      v = 1 + c * x
    } while (v <= 0)
    v = v * v * v
    const u = rng()
    if (u < 1 - 0.0331 * x ** 4) return d * v
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v
  }
}

export function sampleBeta(a: number, b: number, rng: Rng = Math.random): number {
  const x = gamma(a, rng)
  return x / (x + gamma(b, rng))
}

/** Ordinea în care feed-ul pune variantele: o singură tragere Thompson, sortată descrescător. */
export function thompsonOrder(arms: ArmStats[], rng: Rng = Math.random): number[] {
  const draws = arms.map((s) => {
    const { a, b } = posterior(s)
    return sampleBeta(a, b, rng)
  })
  return draws.map((_, i) => i).sort((i, j) => draws[j] - draws[i])
}

/** P(varianta i e cea mai bună), din `draws` trageri. Suma e 1. */
export function probBest(arms: ArmStats[], draws = 20000): number[] {
  if (arms.length === 0) return []
  if (arms.length === 1) return [1]
  const seed = arms.reduce(
    (h, s) => Math.imul(h ^ (s.views * 31 + s.hooked_views * 17 + s.votes_festival * 7 + s.votes_home), 0x9e3779b1),
    arms.length,
  )
  const rng = seeded(seed)
  const post = arms.map(posterior)
  const wins = new Array(arms.length).fill(0)
  for (let n = 0; n < draws; n++) {
    let best = 0
    let bestX = -1
    for (let i = 0; i < post.length; i++) {
      const x = sampleBeta(post[i].a, post[i].b, rng)
      if (x > bestX) {
        bestX = x
        best = i
      }
    }
    wins[best]++
  }
  return wins.map((w) => w / draws)
}
