/**
 * «To og to» i avspillingen: to løpere mot hverandre på et strekk. De pares
 * etter hvor de var, ikke etter hvor langt de var kommet, så forskjellen kan
 * vises der den oppsto, og skilles i vei og fart.
 *
 * Fra kartarkivet utenfor appen (`duel`, `flow`, `rungs` og `atEqual` i
 * `comparecalc.js` der). Positive tall er tid A vant på B.
 */
import { løptVed, tidVed, type Løp, type Runde } from './sporsammenligning'

/** Nærmere enn dette (meter) løper de to samme vei. */
const SAMMEN_M = 25
/** Et stykke der de aldri er lenger fra hverandre enn dette, er ikke en annen vei. */
const FRA_HVERANDRE_M = 35
/** Et kortere stykke enn dette regnes med det før. */
const KORT_M = 40
/** Et langt stykke samme vei deles i biter på omtrent denne lengden. */
const BIT_M = 200
/** En mindre forskjell enn dette (s) på et stykke er støy. */
export const LIKT_S = 3
/** En mindre svingning i ledelsen enn dette (s) endrer ikke hvem som er raskest. */
const SVING_S = 2
/** Det som vinnes akkurat her, måles over så mange sekunder hver vei. */
const VINDU_S = 6

const snitt = (tall: readonly number[]) => tall.reduce((a, b) => a + b, 0) / tall.length

function plassVed(liste: readonly number[], v: number): number {
  let lo = 0
  let hi = liste.length - 1
  if (v >= liste[hi]) return hi
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (liste[m] <= v) lo = m
    else hi = m
  }
  return lo
}
function ved(langs: readonly number[], felt: readonly number[], v: number): number {
  const i = plassVed(langs, v)
  if (i >= langs.length - 1 || v <= langs[i]) return felt[i]
  const steg = langs[i + 1] - langs[i]
  return steg > 0 ? felt[i] + ((felt[i + 1] - felt[i]) * (v - langs[i])) / steg : felt[i]
}

/** Én løpers del av et stykke. */
export interface Duelldel extends Runde {
  tid: number
  lengde: number
}

/** Et stykke av strekket: samme vei, eller hver sin (`ulik`). */
export interface Duellstykke {
  a: Duelldel
  b: Duelldel
  ulik: boolean
  /** Sekunder A vant der. */
  vunnet: number
  /** Hvor på strekket det er, 0–1. */
  p0: number
  p1: number
}

export interface Duell {
  stykker: Duellstykke[]
  /** Når hver av dem kom til stedet `p` (0–1), og hvor langt foran A var. */
  ved: (p: number) => { ta: number; tb: number; ledelse: number }
}

/** Steder omtrent 6 meter fra hverandre langs veien på strekket. */
function jevntLangs(løp: Løp, r: Runde): { alt: number; n: number; sted: [number, number][] } {
  const fra = løptVed(løp, r.t0)
  const alt = løptVed(løp, r.t1) - fra
  const n = Math.min(300, Math.max(12, Math.round(alt / 6)))
  return {
    alt,
    n,
    sted: Array.from({ length: n + 1 }, (_, i) => {
      const d = fra + (alt * i) / n
      return [ved(løp.d, løp.x, d), ved(løp.d, løp.y, d)]
    }),
  }
}

/** Deler forskjellen mellom to løpere på lengden av veien og farten. De to er til sammen hele forskjellen. */
export function årsaker(a: Pick<Duelldel, 'tid' | 'lengde'>, b: Pick<Duelldel, 'tid' | 'lengde'>): { vei: number; fart: number } {
  if (!(a.lengde > 0 && b.lengde > 0)) return { vei: 0, fart: b.tid - a.tid }
  const pa = a.tid / a.lengde
  const pb = b.tid / b.lengde
  return { vei: ((b.lengde - a.lengde) * (pa + pb)) / 2, fart: ((pb - pa) * (a.lengde + b.lengde)) / 2 }
}

export function duell(ra: Løp, la: Runde, rb: Løp, lb: Runde): Duell {
  const A = jevntLangs(ra, la)
  const B = jevntLangs(rb, lb)
  // Paringen med minst avstand i alt, aldri bakover (dynamic time warping).
  const w = B.n + 1
  const kost = new Float64Array((A.n + 1) * w)
  const avstand = (i: number, j: number) => Math.hypot(A.sted[i][0] - B.sted[j][0], A.sted[i][1] - B.sted[j][1])
  for (let i = 0; i <= A.n; i++) {
    for (let j = 0; j <= B.n; j++) {
      const før =
        i && j
          ? Math.min(kost[(i - 1) * w + j - 1], kost[(i - 1) * w + j], kost[i * w + j - 1])
          : i
            ? kost[(i - 1) * w + j]
            : j
              ? kost[i * w + j - 1]
              : 0
      kost[i * w + j] = før + avstand(i, j)
    }
  }
  const par: [number, number, number][] = []
  for (let i = A.n, j = B.n; ; ) {
    par.push([i, j, avstand(i, j)])
    if (!i && !j) break
    const begge = i && j ? kost[(i - 1) * w + j - 1] : Infinity
    const opp = i ? kost[(i - 1) * w + j] : Infinity
    const venstre = j ? kost[i * w + j - 1] : Infinity
    if (begge <= opp && begge <= venstre) {
      i--
      j--
    } else if (opp <= venstre) i--
    else j--
  }
  par.reverse()

  // Stykkene der de er sammen og hver for seg, som det første og siste paret i hvert.
  interface Del {
    fra: number
    til: number
    ulik: boolean
  }
  const stegA = A.alt / A.n
  const stegB = B.alt / B.n
  const langt = (s: Del) => Math.max((par[s.til][0] - par[s.fra][0]) * stegA, (par[s.til][1] - par[s.fra][1]) * stegB)
  const slå = (liste: Del[]): Del[] =>
    liste.reduce<Del[]>((ut, s) => {
      const siste = ut[ut.length - 1]
      if (siste && siste.ulik === s.ulik) siste.til = s.til
      else ut.push({ ...s })
      return ut
    }, [])
  let deler = slå(par.slice(1).map((q, i) => ({ fra: i, til: i + 1, ulik: q[2] > SAMMEN_M })))
  const videst = (s: Del) => Math.max(...par.slice(s.fra, s.til + 1).map((q) => q[2]))
  deler = slå(deler.map((s) => (s.ulik && videst(s) < FRA_HVERANDRE_M ? { ...s, ulik: false } : s)))
  // To veier som bare krysser hverandre, hører til det som er ved siden av.
  const flere = deler.length > 1
  deler = slå(deler.map((s) => (flere && !s.ulik && langt(s) < KORT_M ? { ...s, ulik: true } : s)))

  // De skilte lag der avstanden begynte å vokse, ikke der den ble stor.
  for (let i = 1; i < deler.length; i++) {
    const [p, q] = [deler[i - 1], deler[i]]
    const vei = p.ulik ? 1 : -1
    const slutt = p.ulik ? q.til : p.fra
    let k = q.fra
    while (k !== slutt && par[k][2] > 8 && par[k + vei][2] <= par[k][2]) k += vei
    p.til = q.fra = k
  }
  deler = slå(deler.filter((s) => s.til > s.fra))

  // Steder som er de samme for begge, som meter løpt. Paringen er ujevn fra
  // punkt til punkt, så bare noen av dem brukes, midt i det som passer.
  const like: [number, number][] = [[0, 0]]
  const leggTil = (a: number, b: number) => {
    const l = like[like.length - 1]
    if (a > l[0] && b > l[1] && a < A.alt && b < B.alt) like.push([a, b])
  }
  const sted = (k: number, s: Del): [number, number] => {
    const [i, j] = par[k]
    if (k === s.fra || k === s.til) return [i * stegA, j * stegB]
    const nær = par.slice(s.fra, s.til + 1)
    const js = nær.filter((q) => q[0] === i).map((q) => q[1])
    const is = nær.filter((q) => q[1] === j).map((q) => q[0])
    return js.length > 1 ? [i * stegA, snitt(js) * stegB] : [snitt(is) * stegA, j * stegB]
  }
  const kutt: [number, number][] = [[0, 0]]
  const slag: boolean[] = []
  for (const s of deler) {
    const biter = s.ulik ? 1 : Math.max(1, Math.round(langt(s) / BIT_M))
    const fine = s.ulik ? 1 : biter * Math.max(1, Math.round(langt(s) / biter / 30))
    for (let q = 1; q <= fine; q++) {
      const k = Math.round(s.fra + ((s.til - s.fra) * q) / fine)
      const her: [number, number] = k === par.length - 1 ? [A.alt, B.alt] : sted(k, s)
      leggTil(...her)
      if (q % (fine / biter) === 0) {
        kutt.push(her)
        slag.push(s.ulik)
      }
    }
  }
  like.push([A.alt, B.alt])

  const når = (løp: Løp, r: Runde, alt: number, d: number) => tidVed(løp, r, alt > 0 ? d / alt : 1)
  const andel = ([a, b]: [number, number]) => ((A.alt ? a / A.alt : 0) + (B.alt ? b / B.alt : 0)) / 2
  const stykke = (c0: [number, number], c1: [number, number], ulik: boolean) => {
    const en = (løp: Løp, r: Runde, alt: number, d0: number, d1: number): Duelldel => {
      const t0 = når(løp, r, alt, d0)
      const t1 = når(løp, r, alt, d1)
      return { t0, t1, tid: t1 - t0, lengde: d1 - d0 }
    }
    const a = en(ra, la, A.alt, c0[0], c1[0])
    const b = en(rb, lb, B.alt, c0[1], c1[1])
    return { a, b, ulik, vunnet: b.tid - a.tid, p0: andel(c0), p1: andel(c1), c0, c1 }
  }
  const hvem = (s: { vunnet: number }) => (Math.abs(s.vunnet) < LIKT_S ? 0 : Math.sign(s.vunnet))
  const stykker: ReturnType<typeof stykke>[] = []
  slag.forEach((ulik, i) => {
    const s = stykke(kutt[i], kutt[i + 1], ulik)
    const siste = stykker[stykker.length - 1]
    if (siste && !siste.ulik && !ulik && hvem(siste) === hvem(s)) {
      stykker[stykker.length - 1] = stykke(siste.c0, s.c1, false)
    } else stykker.push(s)
  })

  const merker = like.map(andel)
  return {
    stykker: stykker.map(({ c0: _0, c1: _1, ...s }) => s),
    ved(p) {
      const i = plassVed(merker, p)
      const n = Math.min(i + 1, merker.length - 1)
      const f = merker[n] > merker[i] ? Math.min(1, Math.max(0, (p - merker[i]) / (merker[n] - merker[i]))) : 0
      const d = ([0, 1] as const).map((q) => like[i][q] + (like[n][q] - like[i][q]) * f)
      const ta = når(ra, la, A.alt, d[0])
      const tb = når(rb, lb, B.alt, d[1])
      return { ta, tb, ledelse: tb - lb.t0 - (ta - la.t0) }
    },
  }
}

/**
 * Hvem som vinner tid på hvert sted: 1 når ledelsen til A vokser, −1 når den
 * krymper. Det er alltid en av dem, og byttes bare når ledelsen snur med minst
 * `minst` sekunder, så støyen i GPS-en ikke får fargen til å blafre.
 */
export function raskest(ledelse: readonly number[], minst = SVING_S): number[] {
  const ut = new Array<number>(ledelse.length).fill(0)
  let vei = 0
  let fra = 0
  let topp = 0
  let bunn = 0
  ledelse.forEach((g, i) => {
    if (g > ledelse[topp]) topp = i
    if (g < ledelse[bunn]) bunn = i
    const snur = vei <= 0 && g - ledelse[bunn] >= minst ? 1 : vei >= 0 && ledelse[topp] - g >= minst ? -1 : 0
    if (!snur) return
    const der = snur > 0 ? bunn : topp
    if (vei) {
      ut.fill(vei, fra, der)
      fra = der
    }
    vei = snur
    topp = bunn = i
  })
  return ut.fill(vei || Math.sign((ledelse[ledelse.length - 1] ?? 0) - (ledelse[0] ?? 0)), fra)
}

/** Duellen fra sted til sted, omtrent ett sekund mellom. */
export interface Duellflyt {
  p: number[]
  ta: number[]
  tb: number[]
  ledelse: number[]
  /** Sekunder A vinner per sekund akkurat der. */
  takt: number[]
  /** Hvem som er raskest der (`raskest`). */
  hvem: number[]
}

export function duellflyt(d: Duell, la: Runde, lb: Runde): Duellflyt {
  const tid = Math.max(la.t1 - la.t0, lb.t1 - lb.t0)
  const n = Math.min(1500, Math.max(20, Math.round(tid)))
  const p: number[] = []
  const ta: number[] = []
  const tb: number[] = []
  const ledelse: number[] = []
  for (let i = 0; i <= n; i++) {
    const q = d.ved(i / n)
    p.push(i / n)
    ta.push(q.ta)
    tb.push(q.tb)
    ledelse.push(q.ledelse)
  }
  const w = Math.max(1, Math.round((VINDU_S * n) / tid))
  const takt = p.map((_, i) => {
    const a = Math.max(0, i - w)
    const b = Math.min(n, i + w)
    const brukt = (ta[b] - ta[a] + tb[b] - tb[a]) / 2
    return brukt > 0 ? (ledelse[b] - ledelse[a]) / brukt : 0
  })
  return { p, ta, tb, ledelse, takt, hvem: raskest(ledelse) }
}

/** En strek mellom der de to var like lenge etter at de skilte lag. */
export interface Duellstrek {
  ta: number
  tb: number
  /** Hvor langt foran A var, regnet fra der de skilte lag. */
  ledelse: number
  takt: number
  hvem: number
}

/**
 * Strekene på stykkene der de to løp hver sin vei, `hvert` sekund. Hvert
 * stykke begynner på nytt der de skilte lag, så ledelsen de hadde da, ikke
 * trekker strekene ut av det.
 */
export function duellstreker(stykker: readonly Duellstykke[], f: Duellflyt, hvert: number): Duellstrek[][] {
  const n = f.p.length - 1
  const sted = (ta: number, tb: number) => Math.min(ved(f.ta, f.p, ta), ved(f.tb, f.p, tb))
  return stykker.flatMap((s) => {
    if (!s.ulik) return []
    const før = ved(f.p, f.ledelse, sted(s.a.t0, s.b.t0))
    const ut: Duellstrek[] = []
    // Bare til den første er gjennom stykket.
    const tid = Math.min(s.a.t1 - s.a.t0, s.b.t1 - s.b.t0)
    for (let t = hvert; t < tid; t += hvert) {
      const [ta, tb] = [s.a.t0 + t, s.b.t0 + t]
      const p = sted(ta, tb)
      ut.push({
        ta,
        tb,
        ledelse: ved(f.p, f.ledelse, p) - før,
        takt: ved(f.p, f.takt, p),
        hvem: f.hvem[Math.round(p * n)],
      })
    }
    return [ut]
  })
}

/**
 * Strekket slik det ville vært om de to var like sterke. `sa` og `sb` er
 * styrkene (`Deltaker.styrke`), og begge tidene regnes om til en løper midt
 * mellom dem. Positivt er best for A.
 */
export function vedLikStyrke(
  stykker: readonly Duellstykke[],
  sa: number,
  sb: number,
): { valget: number; resten: number; tydelig: boolean } {
  const midt = Math.sqrt(sa * sb)
  const rettferdig = (liste: readonly Duellstykke[]) =>
    liste.reduce((s, q) => s + (q.b.tid * midt) / sb - (q.a.tid * midt) / sa, 0)
  const alt = rettferdig(stykker)
  const valget = rettferdig(stykker.filter((q) => q.ulik))
  const tid = Math.min(
    (stykker.reduce((s, q) => s + q.a.tid, 0) * midt) / sa,
    (stykker.reduce((s, q) => s + q.b.tid, 0) * midt) / sb,
  )
  return { valget, resten: alt - valget, tydelig: Math.abs(valget) >= Math.max(5, 0.04 * tid) }
}
