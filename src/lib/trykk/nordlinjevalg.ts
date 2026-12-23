/**
 * Nordlinjene i utskriften: fargen, hvor tett de står, og klipp.
 *
 * Forstørres kartet (1:15 000 til 1:7 500), blir det langt mellom
 * nordlinjene på arket, og kartet er vanskeligere å lese. Utskriften kan
 * derfor legge inn linjer mellom kartets egne (`tetthet`: 2 gir én linje
 * midt mellom hvert par, 3 to, og så videre), og trykke dem svarte eller
 * blå (`farge`). Alt gjelder bare utskriften, ikke kartfila.
 *
 * Kartets egne linjer står som karttegneren tegnet dem, med kuttene ved
 * tekst og detaljer; en ny farge legges på symbolet (`OcadSymbol` i
 * ocadTegner.ts). Linjene utskriften legger til, er hele, og
 * `klipp` tar dem bort der de går over noe som skal leses: strøk i kartets
 * millimeter, dratt i forhåndsvisningen (verktøyet «Klipp i nordlinjene»).
 * Et kart fra OpenOrienteering Mapper får nye linjer overalt når fargen
 * endres, og da gjelder klippene alle.
 *
 * Valgene er en del av trykket (`Trykkvalg.nordlinjer`), så de huskes,
 * deles og lagres med utskriftsinnstillingene.
 */
import type { Punkt } from '../types'
import { nordlinjerIFelter, type Nordlinjefelt, type Nordlinjegitter } from '../nordlinjer'
import type { Farge } from './tegneliste'
import type { Kartnorm } from '../kartnorm'

export type Nordlinjefarge = 'svart' | 'blå'

/** Et klipp: et strøk med bredde, i kartets millimeter. */
export interface Nordlinjeklipp {
  punkter: Punkt[]
  /** Bredden på strøket, i kartets millimeter. */
  bredde: number
}

export interface Nordlinjevalg {
  /** Fargen linjene trykkes i; uten står de i kartets farge. */
  farge?: Nordlinjefarge
  /** Hvor mange ganger så tett som i kartet (2–4); uten står de som i kartet. */
  tetthet?: number
  klipp?: Nordlinjeklipp[]
  /**
   * Nordlinjene skal peke mot magnetisk nord på løpsdagen: kartet dreies på
   * arket, og linjene tegnes på nytt, se lib/misvisning.ts. Gjelder bare når
   * rettingen er minst `MINSTE_RETTING_GRADER`.
   */
  misvisning?: true
  /**
   * Med misvisningen: tekst som står vannrett i kartet, dreies med kartet og
   * står på skrå. Uten dreies den tilbake og står vannrett på arket.
   */
  tekstMedKartet?: true
}

export const NORDLINJEFARGER: { farge: Nordlinjefarge | undefined; navn: string }[] = [
  { farge: undefined, navn: 'Som i kartet' },
  { farge: 'svart', navn: 'Svart' },
  { farge: 'blå', navn: 'Blå' },
]

export const TETTHETER = [1, 2, 3, 4] as const
export const MAKS_TETTHET = 4

/** CMYK (0–1) for fargene, slik normen oppgir dem. */
const CMYK: Record<Nordlinjefarge, Farge['cmyk']> = {
  svart: [0, 0, 0, 1],
  blå: [1, 0, 0, 0],
}

/** Fargenummeret linjene får når kartet ikke har fargen. */
export const NORDLINJEFARGE = 2_000_000

/** Det lengste et klipp kan ha av punkter, og hvor mange klipp som tas vare på. */
const MAKS_PUNKTER = 500
const MAKS_KLIPP = 2000

const endelig = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Valgene uten det som ikke gjør noe, eller `undefined` når ingenting er endret. */
export function rensNordlinjevalg(v: unknown): Nordlinjevalg | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const x = v as Record<string, unknown>
  const farge = x.farge === 'svart' || x.farge === 'blå' ? x.farge : undefined
  const tetthet =
    endelig(x.tetthet) && Math.round(x.tetthet) >= 2 ? Math.min(MAKS_TETTHET, Math.round(x.tetthet)) : undefined
  const klipp = Array.isArray(x.klipp)
    ? x.klipp
        .flatMap((k): Nordlinjeklipp[] => {
          if (!k || typeof k !== 'object') return []
          const { punkter, bredde } = k as Record<string, unknown>
          if (!endelig(bredde) || bredde <= 0 || !Array.isArray(punkter)) return []
          const p = punkter
            .filter((q): q is Punkt => Boolean(q) && endelig((q as Punkt).x) && endelig((q as Punkt).y))
            .slice(0, MAKS_PUNKTER)
            .map((q) => ({ x: Math.round(q.x * 1000) / 1000, y: Math.round(q.y * 1000) / 1000 }))
          return p.length > 0 ? [{ punkter: p, bredde: Math.round(bredde * 1000) / 1000 }] : []
        })
        .slice(-MAKS_KLIPP)
    : []
  const ut: Nordlinjevalg = {
    ...(x.misvisning === true ? { misvisning: true as const } : {}),
    ...(x.tekstMedKartet === true ? { tekstMedKartet: true as const } : {}),
    ...(farge ? { farge } : {}),
    ...(tetthet ? { tetthet } : {}),
    ...(klipp.length > 0 ? { klipp } : {}),
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

/** Om valgene endrer noe på arket (klipp alene gjør det ikke, uten linjer å klippe). */
export function endrerNordlinjene(v: Nordlinjevalg | undefined): boolean {
  return Boolean(v?.farge || (v?.tetthet ?? 1) > 1)
}

/** Rutenettet med `tetthet` ganger så mange linjer: kartets egne står der de står. */
export function tettereGitter(g: Nordlinjegitter, tetthet: number): Nordlinjegitter {
  if (!(tetthet > 1)) return g
  const avstand = g.avstand / tetthet
  return { ...g, avstand, fase: ((g.fase % avstand) + avstand) % avstand }
}

/**
 * Rutenettet dreid `vinkel` radianer mot klokka om origo. Linjene står like
 * langt fra hverandre, og fasen følger med, siden normalen dreies like mye.
 * Hvor kartets egne linjer gikk, blir `kartflate`: rektangler rundt stykkene
 * deres, forlenget `ut` (kartets millimeter) i endene, og de ytterste én
 * avstand ut til siden — som `kartPåLinja` i lib/nordlinjer.ts. Uten
 * kartlinjer (et rutenett lest av en skravur) er hele kartet kart.
 */
export function dreidGitter(g: Nordlinjegitter, vinkel: number, ut = 0): Nordlinjegitter {
  const c = Math.cos(vinkel)
  const s = Math.sin(vinkel)
  const { kartlinjer, kartflate: _, ...uten } = g
  const dreid = { ...uten, retning: { x: c * g.retning.x - s * g.retning.y, y: s * g.retning.x + c * g.retning.y } }
  const linjer = kartlinjer?.linjer ?? []
  if (linjer.length === 0) return dreid
  const u = g.retning
  const n = { x: u.y, y: -u.x }
  const a = kartlinjer!.avstand
  const første = linjer[0]!.c
  const siste = linjer[linjer.length - 1]!.c
  const kartflate: Punkt[][] = []
  for (const l of linjer) {
    const fra = l.c - (l.c === første ? a : a / 2)
    const til = l.c + (l.c === siste ? a : a / 2)
    for (const [t0, t1] of l.stykker) {
      const p = (cc: number, t: number): Punkt => ({ x: cc * n.x + t * u.x, y: cc * n.y + t * u.y })
      kartflate.push([p(fra, t0 - ut), p(til, t0 - ut), p(til, t1 + ut), p(fra, t1 + ut)])
    }
  }
  return { ...dreid, kartflate }
}

/**
 * Stykket av `p`–`q` (som [fra, til], 0–1 langs det) som ligger inne i en
 * konveks ring, eller `null`.
 */
function iKonveks(p: Punkt, q: Punkt, ring: readonly Punkt[]): [number, number] | null {
  let areal = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    areal += a.x * b.y - b.x * a.y
  }
  const retning = areal >= 0 ? 1 : -1
  let fra = 0
  let til = 1
  const d = { x: q.x - p.x, y: q.y - p.y }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!
    const b = ring[(i + 1) % ring.length]!
    // Normalen inn i ringen.
    const nx = -(b.y - a.y) * retning
    const ny = (b.x - a.x) * retning
    const verdi = (p.x - a.x) * nx + (p.y - a.y) * ny
    const endring = d.x * nx + d.y * ny
    if (Math.abs(endring) < 1e-12) {
      if (verdi < 0) return null
      continue
    }
    const t = -verdi / endring
    if (endring > 0) fra = Math.max(fra, t)
    else til = Math.min(til, t)
    if (fra >= til) return null
  }
  return [fra, til]
}

/** Stykkene klippet til det som ligger i minst én av de konvekse ringene. */
export function iKartflata(stykker: readonly [Punkt, Punkt][], flate: readonly (readonly Punkt[])[]): [Punkt, Punkt][] {
  const ut: [Punkt, Punkt][] = []
  for (const [p, q] of stykker) {
    const deler = flate
      .map((r) => iKonveks(p, q, r))
      .filter((x): x is [number, number] => x !== null)
      .sort((x, y) => x[0] - y[0])
    const forent: [number, number][] = []
    for (const [a, b] of deler) {
      const sist = forent[forent.length - 1]
      if (sist && a <= sist[1] + 1e-9) sist[1] = Math.max(sist[1], b)
      else forent.push([a, b])
    }
    for (const [a, b] of forent) {
      if (b - a < 1e-9) continue
      ut.push([
        { x: p.x + (q.x - p.x) * a, y: p.y + (q.y - p.y) * a },
        { x: p.x + (q.x - p.x) * b, y: p.y + (q.y - p.y) * b },
      ])
    }
  }
  return ut
}

/**
 * Fargen i kartets fargetabell som ligner mest på den som er valgt, eller
 * `null` når ingen er nær nok. Av like gode vinner den første i tabellen,
 * som ligger øverst på arket.
 */
export function kartfargeFor(farger: readonly Farge[], ønsket: Nordlinjefarge): Farge | null {
  const mål = CMYK[ønsket]
  let beste: Farge | null = null
  let avvik = 0.15
  for (const f of [...farger].sort((a, b) => a.orden - b.orden)) {
    if (f.kilde !== undefined) continue
    const d = f.cmyk.reduce((s, v, i) => s + Math.abs(v - mål[i]!), 0)
    if (d < avvik - 1e-9) {
      beste = f
      avvik = d
    }
  }
  return beste
}

/**
 * Fargen nordlinjene skal trykkes i: et nummer i fargetabellen, og en ny
 * farge i tabellen når kartet ikke har den. Den nye legges der kartets
 * nordlinjer ligger (`orden` til fargen de har i dag).
 */
export function nordlinjefarge(
  farger: readonly Farge[],
  ønsket: Nordlinjefarge,
  nå: number,
): { nummer: number; ny?: Farge } {
  const f = kartfargeFor(farger, ønsket)
  if (f) return { nummer: f.nummer }
  const under = farger.find((x) => x.nummer === nå)
  return {
    nummer: NORDLINJEFARGE,
    ny: {
      nummer: NORDLINJEFARGE,
      navn: ønsket === 'svart' ? 'Nordlinjer, svart' : 'Nordlinjer, blå',
      cmyk: [...CMYK[ønsket]] as Farge['cmyk'],
      orden: under ? under.orden : Math.max(0, ...farger.map((x) => x.orden)),
    },
  }
}

/** CSS-fargen for en av fargene, til skjermen. */
export function nordlinjeCss(ønsket: Nordlinjefarge): string {
  return ønsket === 'svart' ? 'rgb(0, 0, 0)' : 'rgb(0, 160, 223)'
}

/** Et strøk som flate: en kapsel rundt hvert stykke, og en sirkel for et enkelt punkt. */
function klippefelt(k: Nordlinjeklipp): Nordlinjefelt[] {
  const r = k.bredde / 2
  const N = 8
  const kapsel = (a: Punkt, b: Punkt): Punkt[] => {
    const v = Math.atan2(b.y - a.y, b.x - a.x)
    const ring: Punkt[] = []
    // Halvsirkelen rundt b, så den rundt a.
    for (let i = 0; i <= N; i++) {
      const t = v - Math.PI / 2 + (Math.PI * i) / N
      ring.push({ x: b.x + r * Math.cos(t), y: b.y + r * Math.sin(t) })
    }
    for (let i = 0; i <= N; i++) {
      const t = v + Math.PI / 2 + (Math.PI * i) / N
      ring.push({ x: a.x + r * Math.cos(t), y: a.y + r * Math.sin(t) })
    }
    return ring
  }
  const p = k.punkter
  if (p.length === 1) return [{ ringer: [kapsel(p[0]!, p[0]!)], kanter: [] }]
  const ut: Nordlinjefelt[] = []
  for (let i = 1; i < p.length; i++) {
    const ring = kapsel(p[i - 1]!, p[i]!)
    ut.push({ ringer: [ring], kanter: [] })
  }
  return ut
}

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/**
 * Nordlinjene utskriften tegner selv, innenfor `boks` og utenom klippene:
 * linjene i det tettere rutenettet, uten kartets egne (de står i kartet
 * fra før), eller alle med `alle`.
 */
export function nordlinjestykker(
  g: Nordlinjegitter,
  tetthet: number,
  boks: Boks,
  klipp: readonly Nordlinjeklipp[],
  alle = false,
): [Punkt, Punkt][] {
  if (!(boks.maxX > boks.minX && boks.maxY > boks.minY)) return []
  if (!alle && !(tetthet > 1)) return []
  const tett = tettereGitter(g, tetthet)
  const ramme: Punkt[] = [
    { x: boks.minX, y: boks.minY },
    { x: boks.maxX, y: boks.minY },
    { x: boks.maxX, y: boks.maxY },
    { x: boks.minX, y: boks.maxY },
  ]
  const iBoksen = nordlinjerIFelter([{ ringer: [ramme], kanter: [ramme] }], klipp.flatMap(klippefelt), tett)
  const stykker = g.kartflate ? iKartflata(iBoksen, g.kartflate) : iBoksen
  if (alle) return stykker
  const n = { x: g.retning.y, y: -g.retning.x }
  return stykker.filter(([p]) => {
    const k = (p.x * n.x + p.y * n.y - g.fase) / g.avstand
    return Math.abs(k - Math.round(k)) > 1e-6
  })
}

/** Klippene uten det ene som ligger nærmest `p`, innenfor `r` (kartets millimeter). */
export function utenKlippVed(klipp: readonly Nordlinjeklipp[], p: Punkt, r: number): Nordlinjeklipp[] {
  let beste = -1
  let nærmest = Infinity
  klipp.forEach((k, i) => {
    const d = avstandTilStrøk(p, k.punkter) - k.bredde / 2
    if (d < nærmest) {
      nærmest = d
      beste = i
    }
  })
  return beste >= 0 && nærmest <= r ? klipp.filter((_, i) => i !== beste) : [...klipp]
}

function avstandTilStrøk(p: Punkt, punkter: readonly Punkt[]): number {
  if (punkter.length === 1) return Math.hypot(p.x - punkter[0]!.x, p.y - punkter[0]!.y)
  let min = Infinity
  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]!
    const b = punkter[i]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = dx * dx + dy * dy
    const t = l === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l))
    min = Math.min(min, Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy))
  }
  return min
}

// --- Normen ----------------------------------------------------------------------

/**
 * Avstanden mellom nordlinjene i terrenget etter normen, i meter: 20 mm ved
 * 1:15 000 i ISOM 2017-2 (30 mm når kartet forstørres til 1:10 000), og
 * 30 mm ved 1:4 000 i ISSprOM 2019-2. Et forstørret kart har samme avstand i
 * terrenget, så den blir større på arket.
 */
export const NORMAVSTAND_M: Record<Kartnorm, number> = { isom: 300, issprom: 120 }
export const NORMNAVN: Record<Kartnorm, string> = { isom: 'ISOM 2017-2', issprom: 'ISSprOM 2019-2' }

/** Hvor mye avstanden kan avvike fra normen og likevel regnes som lik. */
const SLINGRING = 0.05

export interface Nordlinjeavstand {
  /** I terrenget, i meter. */
  meter: number
  /** På arket, i millimeter. */
  påArket: number
  /** Mot normen: lik, tettere eller glissere. */
  motNormen: 'lik' | 'tettere' | 'glissere'
}

/**
 * Avstanden nordlinjene får med `tetthet`, når kartets egne står
 * `avstandKartMm` fra hverandre (kartets millimeter).
 */
export function nordlinjeavstand(
  avstandKartMm: number,
  tetthet: number,
  p: { kartmålestokk: number; utskriftsmålestokk: number; norm: Kartnorm },
): Nordlinjeavstand {
  const kartMm = avstandKartMm / Math.max(1, tetthet)
  const meter = (kartMm * p.kartmålestokk) / 1000
  const forhold = meter / NORMAVSTAND_M[p.norm]
  return {
    meter,
    påArket: (kartMm * p.kartmålestokk) / p.utskriftsmålestokk,
    motNormen: Math.abs(forhold - 1) <= SLINGRING ? 'lik' : forhold < 1 ? 'tettere' : 'glissere',
  }
}

/** Tettheten som treffer normen, når kartets egne står for glissent; ellers null. */
export function tetthetEtterNormen(
  avstandKartMm: number,
  p: { kartmålestokk: number; utskriftsmålestokk: number; norm: Kartnorm },
): number | null {
  for (const t of TETTHETER) if (nordlinjeavstand(avstandKartMm, t, p).motNormen === 'lik') return t
  return null
}
