/**
 * Regnestykkene bak «Sammenlign» og «To og to» i avspillingen: hvor lenge og
 * hvor langt hver løper løp på strekkene, hvor tiden gikk, og hvilke vegvalg
 * som lønte seg.
 *
 * Bare regning, uten DOM. Tidene er i sekunder og lengdene i meter; tiden i et
 * `Løp` er sekunder fra det første punktet i sporet (`Løp.nullpunkt`, ms).
 *
 * Fra kartarkivet utenfor appen (`comparecalc.js` der). Forskjellen er at det
 * beste på strekket, nivået og styrken her regnes av alle løperne i utvalget,
 * ikke bare dem som sammenlignes.
 */
import {
  type Avspillingsspor,
  løypaTil,
  løypestrekk,
  mmPerMeter,
  posisjonVedTid,
  strekkpar,
  strekktid,
  type Vegvalg,
  vegvalg,
} from './avspilling'

/** Farten jevnes over så mange sekunder hver vei. */
const JEVN_S = 5
/** Referansen på et strekk er snittet av så mange av de beste … */
const TOPP = 3
/** … men med færre løpere enn dette teller bare den beste, ellers ville en bom løftet den. */
const TOPP_FRA = 4
/** Et mindre tidstap enn dette (s) er støy. */
const TAP_MINST_S = 5
/** Så mange strekk må til før midtverdien sier noe om nivået. */
const NIVÅ_STREKK = 3

const midtverdi = (tall: readonly number[]): number => {
  const s = [...tall].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const sum = (tall: readonly number[]) => tall.reduce((a, b) => a + b, 0)
const snitt = (tall: readonly number[]) => sum(tall) / tall.length

// --- Ett løp ------------------------------------------------------------------

/** Et spor som lister: stedet i meter, tiden i sekunder, meter løpt og fart i m/s. */
export interface Løp {
  id: string
  /** Tiden (ms) `t` regnes fra: det første punktet i sporet. */
  nullpunkt: number
  x: number[]
  y: number[]
  t: number[]
  d: number[]
  v: number[]
}

/** Når løperen gikk ut på et strekk, og var framme (s i løpet). */
export interface Runde {
  t0: number
  t1: number
}

/** Sporet som `Løp`, eller `null` når det er for kort. `mmPerM` er kartets millimeter per meter. */
export function lagLøp(spor: Pick<Avspillingsspor, 'id' | 'punkter'>, mmPerM: number): Løp | null {
  const løp: Løp = { id: spor.id, nullpunkt: spor.punkter[0]?.t ?? 0, x: [], y: [], t: [], d: [], v: [] }
  const { x, y, t, d, v } = løp
  for (const p of spor.punkter) {
    const nå = (p.t - løp.nullpunkt) / 1000
    if (t.length > 0 && nå <= t[t.length - 1]) continue
    const [px, py] = [p.x / mmPerM, p.y / mmPerM]
    d.push(t.length ? d[d.length - 1] + Math.hypot(px - x[x.length - 1], py - y[y.length - 1]) : 0)
    x.push(px)
    y.push(py)
    t.push(nå)
  }
  const n = t.length
  if (n < 2) return null
  for (let i = 0, a = 0, b = 0; i < n; i++) {
    while (t[i] - t[a] > JEVN_S) a++
    while (b < n - 1 && t[b + 1] - t[i] <= JEVN_S) b++
    // Glisne punkter: minst ett på hver side.
    const lo = Math.min(a, Math.max(0, i - 1))
    const hi = Math.max(b, Math.min(n - 1, i + 1))
    v.push((d[hi] - d[lo]) / (t[hi] - t[lo]))
  }
  return løp
}

/** Siste plass i `liste` der verdien er høyst `v` (0 før den første). */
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

/** Verdien i `felt` der `langs` er `v`, klemt til endene. */
function ved(langs: readonly number[], felt: readonly number[], v: number): number {
  const i = plassVed(langs, v)
  if (i >= langs.length - 1 || v <= langs[i]) return felt[i]
  const steg = langs[i + 1] - langs[i]
  return steg > 0 ? felt[i] + ((felt[i + 1] - felt[i]) * (v - langs[i])) / steg : felt[i]
}

/** Meter løpt ved tiden `t`. */
export const løptVed = (løp: Løp, t: number): number => ved(løp.t, løp.d, t)

/** Når løperen var kommet andelen `f` (0–1) av veien hen løp på strekket. Nøyaktig i begge endene. */
export function tidVed(løp: Løp, r: Runde, f: number): number {
  if (f <= 0) return r.t0
  if (f >= 1) return r.t1
  const a = løptVed(løp, r.t0)
  const b = løptVed(løp, r.t1)
  if (!(b > a)) return r.t0 + (r.t1 - r.t0) * f
  return Math.min(r.t1, Math.max(r.t0, ved(løp.d, løp.t, a + (b - a) * f)))
}

/** Stedet i kartets millimeter ved tiden `t` (s i løpet). */
export const stedVed = (spor: Pick<Avspillingsspor, 'punkter'>, løp: Løp, t: number): { x: number; y: number } =>
  posisjonVedTid(spor.punkter, løp.nullpunkt + t * 1000)

// --- Strekkene ----------------------------------------------------------------

/** Én løper på ett strekk. */
export interface Celle extends Runde {
  tid: number
  /** Sekunder bak den beste, plassen, og hvor mange som løp strekket. */
  bak: number
  plass: number
  av: number
  /** Meter løpt, og hvor mye lenger enn rett linje (0,2 er 20 %). */
  lengde: number
  omvei: number
  /** m/s. */
  fart: number
  /** Anslått tidstap (s): tiden ut over det løperen vanligvis bruker. `null` når nivået ikke er kjent. */
  tap: number | null
}

/** Et vegvalg med hvor det gikk, og hva det kostet mot det beste. */
export interface Vei extends Vegvalg {
  /** Hvor langt til høyre (+) eller venstre (−) for rett linje, som andel av den. */
  side: number
  /** Sekunder dette valget kostet mot det beste, når det er tatt hensyn til hvor sterke løperne er. */
  kostet: number | null
}

export interface Sammenligningsstrekk {
  i: number
  /** «31 → 32». */
  navn: string
  /** Rett linje mellom postene, meter. */
  rett: number
  /** Beste tid, og løperen som har den. */
  beste: number | null
  raskest: string | null
  celler: Map<string, Celle>
  /** Vegvalgene, A først (den raskeste løperen). Tom når alle løp samme vei. */
  veier: Vei[]
  /** Navnet på vegvalget som var best når løperne regnes like sterke, og om det skiller seg ut fra støyen. */
  best: string | null
  tydelig: boolean
}

export interface Deltaker {
  spor: Avspillingsspor
  løp: Løp
  /** Hvor mye tregere enn referansen løperen vanligvis er (1,1 er 10 %), eller `null`. */
  nivå: number | null
  /**
   * Hvor fort løperen er på sitt beste, mot de beste på sitt (1 er de tre
   * sterkeste), eller `null`. Bommer teller ikke.
   */
  styrke: number | null
}

export interface Sammenligning {
  løype: string
  navn: string
  deltakere: Map<string, Deltaker>
  strekk: Sammenligningsstrekk[]
}

/**
 * Styrken til hver løper: den beste halvparten av strekkene, mot snittet av de
 * tre beste på hvert. En bom havner i den andre halvparten og teller ikke.
 */
function styrkene(ider: readonly string[], strekk: readonly { tider: Map<string, number> }[]): Map<string, number> {
  const trengs = Math.max(NIVÅ_STREKK, Math.ceil(strekk.length / 2))
  const ref = strekk.map(({ tider }) => {
    const s = [...tider.values()].sort((a, b) => a - b)
    return s.length >= TOPP ? snitt(s.slice(0, TOPP)) : null
  })
  const best = new Map<string, number>()
  for (const id of ider) {
    const forhold = strekk.flatMap(({ tider }, i) => {
      const t = tider.get(id)
      return t !== undefined && ref[i] ? [t / ref[i]!] : []
    })
    if (forhold.length >= trengs) best.set(id, snitt(forhold.sort((a, b) => a - b).slice(0, trengs)))
  }
  if (best.size < TOPP) return new Map()
  const topp = snitt([...best.values()].sort((a, b) => a - b).slice(0, TOPP))
  return new Map([...best].map(([id, b]) => [id, b / topp]))
}

/**
 * Vegvalgene på et strekk med hvor de gikk og hva de kostet. Tidene deles på
 * styrken (eller nivået) til hver løper, så et vegvalg ikke blir best bare
 * fordi den raskeste tok det.
 */
function veiene(
  grupper: readonly Vegvalg[],
  fra: { x: number; y: number },
  til: { x: number; y: number },
  deltakere: ReadonlyMap<string, Deltaker>,
  celler: ReadonlyMap<string, Celle>,
): { veier: Vei[]; best: string | null; tydelig: boolean } {
  const dx = til.x - fra.x
  const dy = til.y - fra.y
  const l2 = dx * dx + dy * dy
  const side = (id: string) => {
    const løp = deltakere.get(id)!.løp
    const c = celler.get(id)!
    let s = 0
    const N = 40
    for (let k = 0; k <= N; k++) {
      const t = tidVed(løp, c, k / N)
      s += ((ved(løp.t, løp.x, t) - fra.x) * dy - (ved(løp.t, løp.y, t) - fra.y) * dx) / l2
    }
    return s / (N + 1)
  }
  const alle = grupper.flatMap((g) => g.ider)
  // Styrken sier mest, men bare når alle på strekket har en.
  const medStyrke = alle.every((id) => deltakere.get(id)!.styrke !== null)
  const mål = (id: string) => (medStyrke ? deltakere.get(id)!.styrke : deltakere.get(id)!.nivå)
  const rettferdig = grupper.map((g) => {
    const t = g.ider.flatMap((id) => (mål(id) ? [celler.get(id)!.tid / mål(id)!] : []))
    return t.length ? midtverdi(t) : null
  })
  const kjent = grupper.length > 1 && rettferdig.every((t) => t !== null)
  const lavest = kjent ? Math.min(...(rettferdig as number[])) : 0
  const veier = grupper.map((g, n) => ({
    ...g,
    side: l2 > 0 ? snitt(g.ider.map(side)) : 0,
    kostet: kjent ? rettferdig[n]! - lavest : null,
  }))
  if (!kjent) return { veier, best: null, tydelig: false }
  const nest = Math.min(...veier.map((v) => v.kostet!).filter((k) => k > 0), Infinity)
  return {
    veier,
    best: veier.find((v) => v.kostet === 0)!.navn,
    tydelig: Number.isFinite(nest) && nest >= Math.max(5, 0.04 * lavest),
  }
}

/** Hvor vegvalget gikk, i ord. */
export const veinavn = (side: number): string =>
  Math.abs(side) < 0.04 ? 'rett på' : side < 0 ? 'til venstre' : 'til høyre'

/**
 * Hele sammenligningen i løypa `løype` (`løypaTil`): alle strekkene, med alle
 * løperne som løp dem, også fra andre løyper med det samme strekket. `null`
 * når ingen av sporene kjenner løypa. `postplass` er postene i kartets millimeter.
 */
export function sammenlign(
  spor: readonly Avspillingsspor[],
  løype: string,
  postplass?: ReadonlyMap<string, { x: number; y: number }>,
): Sammenligning | null {
  // En løype med de samme postene som en annen står sammen med den i `løypestrekk`.
  const liste = løypestrekk(spor)
  const poster = (id: string) =>
    spor.find((s) => s.passeringer && s.poster && løypaTil(s.passeringer) === id)?.poster?.join('|')
  const løypa =
    liste.find((l) => l.løype === løype) ??
    (poster(løype) ? liste.find((l) => poster(l.løype) === poster(løype)) : undefined)
  const skala = mmPerMeter(spor)
  if (!løypa || !skala) return null
  const deltakere = new Map<string, Deltaker>()
  for (const s of spor) {
    const løp = s.passeringer ? lagLøp(s, skala) : null
    if (løp) deltakere.set(s.id, { spor: s, løp, nivå: null, styrke: null })
  }
  const kjent = spor.find((s) => s.passeringer && løypaTil(s.passeringer) === løype)!
  const koder = ['Start', ...kjent.passeringer!.koder]

  const rå = løypa.strekk.map(({ i }) => {
    const par = strekkpar(spor, { løype, i })
    const runder = new Map<string, Runde>()
    for (const [id, { spor: s, løp }] of deltakere) {
      const tider = strekktid(s, { løype, i }, par)
      // Uten punkter på strekket kan ikke veien sammenlignes.
      if (!tider || tider[0] >= s.punkter[s.punkter.length - 1].t || tider[1] <= løp.nullpunkt) continue
      runder.set(id, { t0: (tider[0] - løp.nullpunkt) / 1000, t1: (tider[1] - løp.nullpunkt) / 1000 })
    }
    const tider = new Map([...runder].map(([id, r]) => [id, r.t1 - r.t0]))
    return { i, par, runder, tider }
  })

  // Nivået: hvor mye tregere enn referansen løperen vanligvis er. Det et strekk
  // tok ut over det, er et anslag på tidstapet.
  const ref = rå.map(({ tider }) => {
    const s = [...tider.values()].sort((a, b) => a - b)
    return s.length === 0 ? null : s.length >= TOPP_FRA ? snitt(s.slice(0, TOPP)) : s[0]
  })
  const styrke = styrkene([...deltakere.keys()], rå)
  for (const [id, d] of deltakere) {
    const forhold = rå.flatMap(({ tider }, n) => (tider.size > 1 && tider.has(id) ? [tider.get(id)! / ref[n]!] : []))
    d.nivå = forhold.length >= NIVÅ_STREKK ? midtverdi(forhold) : null
    d.styrke = styrke.get(id) ?? null
  }

  const strekk = rå.map(({ i, par, runder, tider }, n): Sammenligningsstrekk => {
    const første = [...runder][0]
    const endepunkt = (k: 0 | 1) => {
      const post = par && postplass?.get(par[k])
      if (post) return { x: post.x / skala, y: post.y / skala }
      if (!første) return { x: 0, y: 0 }
      const { løp } = deltakere.get(første[0])!
      const t = k ? første[1].t1 : første[1].t0
      return { x: ved(løp.t, løp.x, t), y: ved(løp.t, løp.y, t) }
    }
    const [fra, til] = [endepunkt(0), endepunkt(1)]
    const rett = Math.hypot(til.x - fra.x, til.y - fra.y)
    const sortert = [...tider].sort((a, b) => a[1] - b[1])
    const beste = sortert[0]?.[1] ?? null
    const celler = new Map<string, Celle>()
    for (const [id, r] of runder) {
      const { løp, nivå } = deltakere.get(id)!
      const tid = tider.get(id)!
      const lengde = løptVed(løp, r.t1) - løptVed(løp, r.t0)
      const tap = nivå !== null && tider.size > 1 ? tid - ref[n]! * nivå : null
      celler.set(id, {
        ...r,
        tid,
        bak: tid - beste!,
        plass: 1 + sortert.filter(([, t]) => t < tid).length,
        av: tider.size,
        lengde,
        omvei: rett > 0 ? lengde / rett - 1 : 0,
        fart: lengde / tid,
        tap: tap === null ? null : tap >= TAP_MINST_S ? tap : 0,
      })
    }
    const kuttede = [...runder].map(([id, r]) => {
      const d = deltakere.get(id)!
      const [a, b] = [d.løp.nullpunkt + r.t0 * 1000, d.løp.nullpunkt + r.t1 * 1000]
      const inni = d.spor.punkter.filter((p) => p.t > a && p.t < b)
      const ende = (t: number) => ({ ...posisjonVedTid(d.spor.punkter, t), t })
      return { ...d.spor, punkter: [ende(a), ...inni, ende(b)] }
    })
    const grupper = kuttede.length > 1 ? vegvalg(kuttede) : []
    return {
      i,
      navn: `${koder[i]} → ${koder[i + 1]}`,
      rett,
      beste,
      raskest: sortert[0]?.[0] ?? null,
      celler,
      ...(grupper.length > 1
        ? veiene(grupper, fra, til, deltakere, celler)
        : { veier: [], best: null, tydelig: false }),
    }
  })
  return { løype: løypa.løype, navn: løypa.navn, deltakere, strekk }
}

// --- Hele løpet ----------------------------------------------------------------

export interface Sum {
  tid: number
  /** Bak den raskeste av dem som sammenlignes. */
  bak: number
  lengde: number
  omvei: number
  fart: number
  tap: number | null
}

/** Summene over strekkene alle i `ider` har løpt, og de beste strekktidene lagt sammen. */
export function summer(
  s: Sammenligning,
  ider: readonly string[],
): { felles: number[]; sum: Map<string, Sum>; ideal: number } {
  const strekk = s.strekk.filter((st) => ider.length > 0 && ider.every((id) => st.celler.has(id)))
  const rett = sum(strekk.map((st) => st.rett))
  const rader = new Map(
    ider.map((id): [string, Sum] => {
      const celler = strekk.map((st) => st.celler.get(id)!)
      const tid = sum(celler.map((c) => c.tid))
      const lengde = sum(celler.map((c) => c.lengde))
      return [
        id,
        {
          tid,
          bak: 0,
          lengde,
          omvei: rett > 0 ? lengde / rett - 1 : 0,
          fart: tid > 0 ? lengde / tid : 0,
          tap: s.deltakere.get(id)?.nivå ? sum(celler.map((c) => c.tap ?? 0)) : null,
        },
      ]
    }),
  )
  const først = Math.min(...[...rader.values()].map((r) => r.tid))
  for (const r of rader.values()) r.bak = r.tid - først
  return { felles: strekk.map((st) => st.i), sum: rader, ideal: sum(strekk.map((st) => st.beste ?? 0)) }
}

// --- Langs løypa ---------------------------------------------------------------

export interface Kurver {
  /** 0–1 langs løypa: hvert strekk er like langt som rett linje mellom postene. */
  x: number[]
  /** Postene på den samme skalaen. */
  poster: number[]
  /** Hvor på hvilket strekk hvert steg er. */
  sted: { i: number; f: number }[]
  /** Sekunder bak, og farten (m/s), for hver løper. */
  bak: Map<string, number[]>
  fart: Map<string, number[]>
}

/**
 * Tiden bak og farten langs strekkene i `liste` (som alle i `ider` har løpt).
 * Ved hvert steg er alle kommet like langt på strekket, som andel av veien de
 * selv løp, så tiden bak er nøyaktig ved postene også når de løp ulike veier.
 * `mot` er løperen de måles mot, eller `null`: den beste på hvert strekk.
 */
export function kurver(
  s: Sammenligning,
  ider: readonly string[],
  liste: readonly number[],
  mot: string | null,
  steg = 400,
): Kurver {
  const strekk = liste.map((i) => s.strekk.find((st) => st.i === i)!)
  const vekt = strekk.map((st) => Math.max(30, st.rett))
  const alt = sum(vekt)
  const ut: Kurver = { x: [], poster: [0], sted: [], bak: new Map(), fart: new Map() }
  let gjort = 0
  vekt.forEach((v, n) => {
    const m = Math.max(12, Math.round((steg * v) / alt))
    for (let j = n ? 1 : 0; j <= m; j++) {
      ut.x.push((gjort + (v * j) / m) / alt)
      ut.sted.push({ i: n, f: j / m })
    }
    gjort += v
    ut.poster.push(gjort / alt)
  })
  /** Tiden løperen har brukt fram til steget, av strekkene i lista. */
  const brukt = (hvem: (st: Sammenligningsstrekk) => string) => {
    const før = [0]
    for (const st of strekk) før.push(før[før.length - 1] + st.celler.get(hvem(st))!.tid)
    return ut.sted.map(({ i, f }) => {
      const id = hvem(strekk[i])
      const c = strekk[i].celler.get(id)!
      return før[i] + tidVed(s.deltakere.get(id)!.løp, c, f) - c.t0
    })
  }
  const grunnlag = brukt((st) => mot ?? st.raskest!)
  // Jo lengre løpet er, jo bredere snitt: ellers er farten bare støy.
  const halv = Math.max(JEVN_S, sum(strekk.map((st) => st.beste ?? 0)) / 60)
  for (const id of ider) {
    const { løp } = s.deltakere.get(id)!
    ut.bak.set(id, brukt(() => id).map((t, j) => t - grunnlag[j]))
    ut.fart.set(
      id,
      ut.sted.map(({ i, f }) => {
        const c = strekk[i].celler.get(id)!
        const t = tidVed(løp, c, f)
        const a = Math.max(c.t0, t - halv)
        const b = Math.min(c.t1, t + halv)
        return b > a ? (løptVed(løp, b) - løptVed(løp, a)) / (b - a) : 0
      }),
    )
  }
  for (const steget of ut.sted) steget.i = strekk[steget.i].i
  return ut
}

/** Delen av strekket der løperen tapte mest på den raskeste: andeler av strekket og tider i løpet. */
export interface Glipp {
  tap: number
  f0: number
  f1: number
  t0: number
  t1: number
}

export function glippen(s: Sammenligning, st: Sammenligningsstrekk, id: string): Glipp | null {
  const c = st.celler.get(id)
  const w = st.raskest
  if (!c || !w || w === id) return null
  const [løp, best] = [s.deltakere.get(id)!.løp, s.deltakere.get(w)!.løp]
  const cw = st.celler.get(w)!
  const N = 50
  let lav = 0
  let fra = 0
  let ut: { tap: number; f0: number; f1: number } | null = null
  for (let j = 0; j <= N; j++) {
    const g = tidVed(løp, c, j / N) - c.t0 - (tidVed(best, cw, j / N) - cw.t0)
    if (g < lav) {
      lav = g
      fra = j
    }
    if (!ut || g - lav > ut.tap) ut = { tap: g - lav, f0: fra / N, f1: j / N }
  }
  if (!ut || !(ut.tap > 0)) return null
  return { ...ut, t0: tidVed(løp, c, ut.f0), t1: tidVed(løp, c, ut.f1) }
}

/** Noe som avgjorde: en løper som tapte tid, eller et vegvalg som skilte seg ut. */
export type Funn =
  | { slag: 'tap'; strekk: number; id: string; sek: number }
  | { slag: 'vei'; strekk: number; best: string; dårligst: string; sek: number }

/** Det som betydde mest for løperne i `ider`, det største først: høyst ett av hvert slag per strekk. */
export function funnene(s: Sammenligning, ider: readonly string[], maks = 5): Funn[] {
  const ut: Funn[] = []
  for (const st of s.strekk) {
    let verst: { id: string; sek: number } | null = null
    for (const id of ider) {
      const c = st.celler.get(id)
      if (!c || c.av < 2) continue
      const sek = c.tap ?? c.bak
      if (sek >= Math.max(10, 0.1 * st.beste!) && (!verst || sek > verst.sek)) verst = { id, sek }
    }
    if (verst) ut.push({ slag: 'tap', strekk: st.i, ...verst })
    if (!st.tydelig) continue
    // Bare vegvalgene løperne som sammenlignes, tok.
    const deres = st.veier.filter((v) => v.ider.some((id) => ider.includes(id)))
    if (deres.length === 0) continue
    const v = deres.reduce((a, b) => (b.kostet! > a.kostet! ? b : a))
    // Et valg bare én tok, og tapte på, er alt sagt som tidstapet.
    const alene = v.ider.length === 1 && v.ider[0] === verst?.id
    if (v.kostet! > 0 && !alene) {
      ut.push({ slag: 'vei', strekk: st.i, best: st.best!, dårligst: v.navn, sek: v.kostet! })
    }
  }
  return ut.sort((a, b) => b.sek - a.sek).slice(0, maks)
}
