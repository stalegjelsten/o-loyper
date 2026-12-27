/**
 * Fordeler gaflingene i en løype på løperne i løperlista (`lib/loperliste.ts`).
 *
 * I en stafett går laget foran: de på laget løper hver sine greiner, så de til
 * sammen har løpt alle. Ellers brukes hver gafling like mange ganger, og de som
 * deles ut, er så ulike som mulig: med 8 løpere og 64 gaflinger er det ikke de
 * første i lista, som har nesten alt felles, men åtte der ingen to er svært
 * like (`gaflingslikhet.ts`). Likheten teller dobbelt mellom dem som løper den
 * samme etappen, og mellom løpere fra samme klubb.
 */
import { likhetMed } from './gaflingslikhet'
import { lagene, lagnøkkel, type Listeløper } from './loperliste'

export interface Fordelingsvalg {
  /** `mangler`: bare de som ikke har en gafling løypa har. `alle`: på nytt for alle. */
  hvem: 'mangler' | 'alle'
  /** Greiner som bare løpes på én etappe (`StafettOppsett.etappeGreiner`). */
  etappeGreiner?: Record<string, number>
}

/** Vektene holder målene fra hverandre: ett til i det øverste veier mer enn alt under. */
const LIKHET_PÅ_LAGET = 1e10
const BRUK = 1e9
/** Det samme som den foran eller bak i lista, for den som ikke løper stafett. */
const SOM_NABOEN = 1e8
/** Så mange forslag til den første på laget prøves: valget kan stenge for et bedre siste. */
const FORSØK = 24
/** Så mange ganger hver får bytte, når alle har fått, til noe som er mindre likt de andres. */
const RUNDER = 8
/**
 * Så mange utgangspunkt prøves for dem som løper alene, og så mye regning det
 * får koste: et stort løp har så mange løpere at det første er godt nok.
 */
const UTGANGSPUNKT = 300
const REGNING = 3e6

/** Gaflingene som kan løpes på etappen, som i `stafettFordeling` i lib/gafling.ts. */
function påEtappen(koder: readonly string[], etappe: number | undefined, låste: Record<string, number>): number[] {
  const alle = koder.map((_, i) => i)
  const greiner = Object.entries(låste)
  if (!etappe || greiner.length === 0) return alle
  const krevde = greiner.filter(([, e]) => e === etappe).map(([b]) => b)
  const forbudte = greiner.filter(([, e]) => e !== etappe).map(([b]) => b)
  const med = alle.filter(
    (i) =>
      (krevde.length === 0 || krevde.some((b) => koder[i]!.includes(b))) &&
      !forbudte.some((b) => koder[i]!.includes(b)),
  )
  return med.length > 0 ? med : alle
}

/** Bruken av hver gafling og likheten med dem som er delt ut, for alle eller en gruppe av løperne. */
class Tavle {
  readonly brukt: Float64Array
  readonly likhet: Float64Array
  readonly #plass: ReadonlyMap<string, number>
  readonly #rad: (kode: string) => Float64Array

  constructor(plass: ReadonlyMap<string, number>, rad: (kode: string) => Float64Array) {
    this.#plass = plass
    this.#rad = rad
    this.brukt = new Float64Array(plass.size)
    this.likhet = new Float64Array(plass.size)
  }

  /** Legger til (`n` = 1) eller tar bort (`n` = −1) en løper med gaflingen. */
  tell(kode: string, n: 1 | -1): void {
    const i = this.#plass.get(kode)
    if (i !== undefined) this.brukt[i]! += n
    const rad = this.#rad(kode)
    for (let m = 0; m < rad.length; m++) this.likhet[m]! += n * rad[m]!
  }
}

/**
 * Løperne med en gafling hver, i den rekkefølgen de sto. `koder` er gaflingene
 * som skal brukes, i variantorden; `kjente` alle løypa har, så den som har fått
 * en av de andre for hånd, beholder den.
 */
export function fordelPåLøperne(
  løpere: readonly Listeløper[],
  koder: readonly string[],
  valg: Fordelingsvalg = { hvem: 'mangler' },
  kjente: ReadonlySet<string> = new Set(koder),
): Listeløper[] {
  if (koder.length === 0) return [...løpere]
  const plass = new Map(koder.map((k, i) => [k, i]))
  const rad = likhetMed(koder)
  const nyTavle = () => new Tavle(plass, rad)
  const alle = nyTavle()
  const grupper = new Map<string, Tavle>()
  const gruppe = (navn: string) => {
    if (!grupper.has(navn)) grupper.set(navn, nyTavle())
    return grupper.get(navn)!
  }

  const mulige = new Map<number | undefined, number[]>()
  const muligeFor = (etappe: number | undefined) => {
    if (!mulige.has(etappe)) mulige.set(etappe, påEtappen(koder, etappe, valg.etappeGreiner ?? {}))
    return mulige.get(etappe)!
  }

  const beholder = (l: Listeløper) => valg.hvem === 'mangler' && Boolean(l.gafling && kjente.has(l.gafling))
  /** Gaflingen hver har til nå. */
  const har = new Map<string, string>()
  const stafettlag = lagene(løpere).filter((lag) => lag.some((l) => l.etappe))
  const iStafett = new Set(stafettlag.flat().map((l) => l.id))
  /** Dem løperen møter mest: de på samme etappe, eller klubben til den som løper alene. */
  const nærmest = (l: Listeløper): Tavle | null => {
    if (iStafett.has(l.id)) return l.etappe ? gruppe(`e:${l.etappe}`) : null
    const klubb = lagnøkkel(l)
    return klubb === null ? null : gruppe(klubb)
  }
  const gi = (l: Listeløper, kode: string) => {
    har.set(l.id, kode)
    alle.tell(kode, 1)
    nærmest(l)?.tell(kode, 1)
  }
  const ta = (l: Listeløper) => {
    const kode = har.get(l.id)
    if (kode === undefined) return
    har.delete(l.id)
    alle.tell(kode, -1)
    nærmest(l)?.tell(kode, -1)
  }
  for (const l of løpere) if (beholder(l)) gi(l, l.gafling!)

  // --- Stafettlagene, ett lag om gangen ---------------------------------------
  const prisPåLaget = (l: Listeløper, laget: Tavle, m: number): number => {
    const etappe = nærmest(l)
    return (
      laget.likhet[m]! * LIKHET_PÅ_LAGET +
      (alle.brukt[m]! + (etappe?.brukt[m] ?? 0)) * BRUK +
      alle.likhet[m]! +
      (etappe?.likhet[m] ?? 0)
    )
  }
  const fordelLaget = (lag: readonly Listeløper[]) => {
    const skalHa = lag.filter((l) => !beholder(l))
    if (skalHa.length === 0) return
    const før = skalHa.map((l) => har.get(l.id))
    for (const l of skalHa) ta(l)
    const nyttLag = () => {
      const t = nyTavle()
      for (const l of lag) if (beholder(l)) t.tell(l.gafling!, 1)
      return t
    }
    const første = skalHa[0]!
    const tomt = nyttLag()
    const forslag = muligeFor(første.etappe)
      .map((m) => ({ m, pris: prisPåLaget(første, tomt, m) }))
      .sort((a, b) => a.pris - b.pris || a.m - b.m)
      .slice(0, skalHa.length > 1 ? FORSØK : 1)
    /** Laget med den første satt, eller med alle: prisen, og hva hver får. */
    const prøv = (fast: readonly number[]) => {
      const t = nyttLag()
      const valgt: number[] = []
      let sum = 0
      skalHa.forEach((l, i) => {
        let best = fast[i] ?? -1
        if (best < 0) {
          let lavest = Infinity
          for (const m of muligeFor(l.etappe)) {
            const pris = prisPåLaget(l, t, m)
            if (pris < lavest) {
              best = m
              lavest = pris
            }
          }
        }
        sum += prisPåLaget(l, t, best)
        valgt.push(best)
        t.tell(koder[best]!, 1)
      })
      return { sum, valgt }
    }
    let best = før.every((k) => k !== undefined) ? prøv(før.map((k) => plass.get(k!)!)) : null
    for (const { m } of forslag) {
      const forsøk = prøv([m])
      if (!best || forsøk.sum < best.sum) best = forsøk
    }
    skalHa.forEach((l, i) => gi(l, koder[best!.valgt[i]!]!))
  }

  // --- De som løper alene ------------------------------------------------------
  const alene = løpere.filter((l) => !iStafett.has(l.id))
  const fordelLøperen = (l: Listeløper, i: number) => {
    if (beholder(l)) return
    const før = har.get(l.id)
    ta(l)
    const klubb = nærmest(l)
    const naboer = [alene[i - 1], alene[i + 1]].map((n) => (n ? har.get(n.id) : undefined))
    const pris = (m: number) =>
      alle.brukt[m]! * BRUK +
      (naboer.includes(koder[m]!) ? SOM_NABOEN : 0) +
      alle.likhet[m]! +
      (klubb?.likhet[m] ?? 0)
    // Den hen har, står når ingen er bedre.
    let best = før === undefined ? muligeFor(undefined)[0]! : plass.get(før)!
    let lavest = pris(best)
    for (const m of muligeFor(undefined)) {
      const p = pris(m)
      if (p < lavest) {
        best = m
        lavest = p
      }
    }
    gi(l, koder[best]!)
  }

  /**
   * Lar hver bytte til ingen gjør det: den første fikk sin uten å vite hva de
   * andre ville få.
   */
  const tilRo = (runde: () => void, høyst: number) => {
    let før = ''
    for (let r = 0; r <= høyst; r++) {
      runde()
      const nå = løpere.map((l) => har.get(l.id)).join()
      if (nå === før) return
      før = nå
    }
  }
  const stort = stafettlag.length * koder.length > 20_000
  tilRo(() => stafettlag.forEach(fordelLaget), stort ? 1 : RUNDER)
  tilRo(() => alene.forEach(fordelLøperen), RUNDER)

  // Et bytte om gangen kan låse seg der bare flere samtidig ville hjulpet, så
  // flere utgangspunkt prøves. De er de samme hver gang, så svaret er det også.
  const skalHa = alene.filter((l) => !beholder(l))
  const samletPris = () =>
    skalHa.reduce((sum, l) => {
      const kode = har.get(l.id)!
      const m = plass.get(kode)!
      ta(l)
      const i = alene.indexOf(l)
      const nabo = [alene[i - 1], alene[i + 1]].some((n) => n && har.get(n.id) === kode)
      const pris = alle.brukt[m]! * BRUK + (nabo ? SOM_NABOEN : 0) + alle.likhet[m]! + (nærmest(l)?.likhet[m] ?? 0)
      gi(l, kode)
      return sum + pris
    }, 0)
  const forsøk = Math.min(UTGANGSPUNKT, Math.floor(REGNING / (skalHa.length * koder.length * RUNDER)))
  if (skalHa.length > 2 && forsøk > 1) {
    let best = { pris: samletPris(), koder: skalHa.map((l) => har.get(l.id)!) }
    const tilfeldig = tallrekke()
    for (let f = 1; f < forsøk; f++) {
      for (const l of skalHa) {
        ta(l)
        gi(l, koder[Math.floor(tilfeldig() * koder.length)]!)
      }
      tilRo(() => alene.forEach(fordelLøperen), RUNDER)
      const pris = samletPris()
      if (pris < best.pris) best = { pris, koder: skalHa.map((l) => har.get(l.id)!) }
    }
    skalHa.forEach((l) => ta(l))
    skalHa.forEach((l, i) => gi(l, best.koder[i]!))
  }
  return løpere.map((l) => (beholder(l) ? l : { ...l, gafling: har.get(l.id)! }))
}

/** `antall` av gaflingene, så ulike hverandre som mulig, i variantorden. */
export function spredteGaflinger(koder: readonly string[], antall: number): string[] {
  if (antall >= koder.length) return [...koder]
  const rader = Array.from({ length: Math.max(0, antall) }, (_, i) => ({ id: String(i), navn: '' }))
  const med = new Set(fordelPåLøperne(rader, koder).map((l) => l.gafling!))
  return koder.filter((k) => med.has(k))
}

/** Tall mellom 0 og 1 som ser tilfeldige ut, men er de samme hver gang (mulberry32). */
function tallrekke(): () => number {
  let a = 0x6d2b79f5
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
