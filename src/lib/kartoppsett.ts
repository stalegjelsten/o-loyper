/**
 * Kartoppsett: layouten på et kart — rammer, tekst, hvite felt, logoer og
 * postbeskrivelsen — som en fil som kan brukes om igjen.
 *
 * Layouten i et arrangement står i kartets millimeter (se `Kartobjekt`), og de
 * gir ingen mening på et annet kart. I et oppsett står alt i millimeter på
 * *arket*, målt fra et av arkets hjørner eller kanter. Da passer det samme
 * oppsettet på alle kart, i alle målestokker — og en ramme forankret i
 * nedre høyre hjørne havner der også på et A3-ark.
 *
 * Formatet er vanlig JSON, med navn som er lette å forstå, slik at det kan
 * skrives for hånd eller av en språkmodell. Se `KI_INSTRUKS` for hele
 * beskrivelsen.
 */
import { lesToppfelt } from './toppfelt'
import { hvittUtenfor, nøkkelhull, objekterIVisningen, type Boks } from './layoutverktoy'
import { erInnfelt } from './innfelt'
import { NOTO } from './trykk/skrifter'
import type { EventData, Kartobjekt, KartobjektArt, Punkt } from './types'

export const OPPSETTFORMAT = 'o-loyper-kartoppsett'
export const OPPSETTVERSJON = 1

/** Punktet på arket et mål regnes fra. */
export type Anker =
  | 'øverst-venstre'
  | 'øverst'
  | 'øverst-høyre'
  | 'venstre'
  | 'midt'
  | 'høyre'
  | 'nederst-venstre'
  | 'nederst'
  | 'nederst-høyre'

export const ANKERE: Anker[] = [
  'øverst-venstre',
  'øverst',
  'øverst-høyre',
  'venstre',
  'midt',
  'høyre',
  'nederst-venstre',
  'nederst',
  'nederst-høyre',
]

/**
 * Et punkt på arket, i millimeter: x mot høyre og y nedover, regnet fra
 * ankeret. Et punkt forankret til høyre har dermed negativ x.
 */
export interface Oppsettpunkt {
  x: number
  y: number
  /** Går foran objektets anker. */
  anker?: Anker
}

export interface Oppsettobjekt {
  art: KartobjektArt
  /**
   * To motstående hjørner for tekst, ramme, ellipse og bilde; punktene i en
   * linje; hjørnene i et hvitt felt; øvre venstre hjørne av postbeskrivelsen.
   */
  punkter: Oppsettpunkt[]
  /** Ankeret for punktene som ikke har sitt eget. Standard er øverst til venstre. */
  anker?: Anker
  tekst?: string
  skrift?: { navn?: string; fet?: boolean; kursiv?: boolean; høyde?: number }
  farge?: string
  linje?: Kartobjekt['linje']
  /** Hvitt felt: dekk alt *utenfor* området, ikke innsida. */
  dekkUtenfor?: boolean
  /** Postbeskrivelsen: høyden på en rad (og bredden på en rute) i mm. Standard 6. */
  rute?: number
  kolonner?: number
  bilde?: { format: string; data: string }
  /** Bilde: kretsens godkjenningsmerke, som `Kartobjekt.godkjenningsmerke`. */
  godkjenningsmerke?: string
  /** Tekst: hvitt felt under teksten, så stort som teksten blir. */
  hvitBunn?: boolean
  /** Tekst: krymp skriften når teksten ellers ville gått ut av boksen, og sett den midt i høyden. */
  krymp?: boolean
  /** Punktene som følger bredden på feltet øverst til høyre, se `Kartobjekt.toppfelt`. */
  toppfelt?: number[]
  /** Tekst: plassen i boksen. Standard er til venstre. */
  juster?: 'midt' | 'slutt'
  /**
   * Kartvinduet objektet hører til (1 er det første), på et oppsett med
   * `vinduer`. Postbeskrivelsen og plassholdere som `$(CoursePart)` gjelder
   * løypa eller delen i det vinduet. Uten er objektet felles for arket.
   */
  vindu?: number
}

/**
 * Et kartvindu: en rettvinklet del av arket der en løype eller del står, gitt
 * ved to motstående hjørner.
 */
export interface Oppsettvindu {
  punkter: [Oppsettpunkt, Oppsettpunkt]
  /** Ankeret for hjørnene som ikke har sitt eget. Standard er øverst til venstre. */
  anker?: Anker
}

export interface Kartoppsett {
  format: typeof OPPSETTFORMAT
  versjon: number
  navn: string
  beskrivelse?: string
  /**
   * Arket oppsettet er laget for, i millimeter (bredden er den liggende
   * siden når arket ligger). Bare til forhåndsvisning og advarsel: forankringen
   * gjør at oppsettet også kan brukes på andre ark.
   */
  ark?: { bredde: number; høyde: number }
  /**
   * Kartvinduene, når oppsettet er for et helt ark med flere kart: to deler
   * ved et kartbytte, eller flere løyper med felles ramme og opplysninger.
   * Kartene klippes til vinduene, og layouten tegnes én gang over dem.
   */
  vinduer?: Oppsettvindu[]
  objekter: Oppsettobjekt[]
}

/** «A4 stående», «A3 liggende» eller «200 × 150 mm». */
export function arknavn(ark: { bredde: number; høyde: number }): string {
  const lang = Math.max(ark.bredde, ark.høyde)
  const kort = Math.min(ark.bredde, ark.høyde)
  const nær = (a: number, b: number) => Math.abs(a - b) <= 3
  const retning = ark.bredde > ark.høyde ? 'liggende' : 'stående'
  if (nær(lang, 297) && nær(kort, 210)) return `A4 ${retning}`
  if (nær(lang, 420) && nær(kort, 297)) return `A3 ${retning}`
  return `${Math.round(ark.bredde)} × ${Math.round(ark.høyde)} mm`
}

/** Arket i kartets millimeter, og hvor mange kartmillimeter én millimeter på arket er. */
export interface Arkramme {
  ark: Boks
  tilKartMm: number
}

const STANDARD_RUTE_MM = 6

const ARTER: KartobjektArt[] = ['whiteout', 'tekst', 'bilde', 'linje', 'ramme', 'ellipse', 'beskrivelse', 'flate']
/** Navn som er lettere å huske enn Purple Pens. */
const ALIAS: Record<string, KartobjektArt> = {
  hvitt: 'whiteout',
  'hvitt-felt': 'whiteout',
  postbeskrivelse: 'beskrivelse',
  logo: 'bilde',
}

// --- Lesing ----------------------------------------------------------------

/**
 * Leser et oppsett fra JSON. Godtar også en bar liste med objekter, slik en
 * språkmodell gjerne svarer. Kaster med en forklaring når noe er galt.
 */
export function lesKartoppsett(tekst: string, reservenavn = 'Uten navn'): Kartoppsett {
  let data: unknown
  try {
    data = JSON.parse(stripKodeblokk(tekst))
  } catch {
    throw new Error('Fila er ikke gyldig JSON.')
  }
  if (Array.isArray(data)) data = { objekter: data }
  if (!erObjekt(data)) throw new Error('Et kartoppsett skal være et JSON-objekt.')
  if (data.format !== undefined && (typeof data.format !== 'string' || data.format !== OPPSETTFORMAT)) {
    throw new Error(`Ukjent format «${String(data.format)}» — ventet «${OPPSETTFORMAT}».`)
  }
  if (typeof data.versjon === 'number' && data.versjon > OPPSETTVERSJON) {
    throw new Error('Oppsettet er laget av en nyere utgave av appen.')
  }
  if (!Array.isArray(data.objekter)) throw new Error('Oppsettet mangler «objekter».')
  const objekter = data.objekter.map((o, i) => lesObjekt(o, i + 1))
  const vinduer = data.vinduer === undefined ? undefined : lesVinduer(data.vinduer)
  for (const [i, o] of objekter.entries()) {
    if (o.vindu !== undefined && o.vindu > (vinduer?.length ?? 0)) {
      throw new Error(`Objekt ${i + 1}: vindu ${o.vindu} finnes ikke i «vinduer».`)
    }
  }
  return {
    format: OPPSETTFORMAT,
    versjon: OPPSETTVERSJON,
    navn: typeof data.navn === 'string' && data.navn.trim() ? data.navn.trim() : reservenavn,
    ...(typeof data.beskrivelse === 'string' && data.beskrivelse.trim()
      ? { beskrivelse: data.beskrivelse.trim() }
      : {}),
    ...(lesArk(data.ark) ?? {}),
    ...(vinduer?.length ? { vinduer } : {}),
    objekter,
  }
}

function lesVinduer(v: unknown): Oppsettvindu[] {
  if (!Array.isArray(v)) throw new Error('«vinduer» skal være en liste.')
  return v.map((w, i) => {
    const hvor = `Vindu ${i + 1}`
    if (!erObjekt(w) || !Array.isArray(w.punkter) || w.punkter.length !== 2) {
      throw new Error(`${hvor} skal ha «punkter» med to motstående hjørner.`)
    }
    const punkter = w.punkter.map((p, j) => {
      const hvorP = `${hvor}, punkt ${j + 1}`
      if (!erObjekt(p)) throw new Error(`${hvorP} er ikke et objekt med x og y.`)
      const anker = lesAnker(p.anker, hvorP)
      return { x: tall(p.x, `${hvorP}: x`), y: tall(p.y, `${hvorP}: y`), ...(anker ? { anker } : {}) }
    }) as [Oppsettpunkt, Oppsettpunkt]
    const anker = lesAnker(w.anker, hvor)
    return { punkter, ...(anker ? { anker } : {}) }
  })
}

function lesArk(v: unknown): { ark: { bredde: number; høyde: number } } | null {
  if (!erObjekt(v)) return null
  const bredde = tall(v.bredde, 'ark.bredde')
  const høyde = tall(v.høyde, 'ark.høyde')
  if (bredde <= 0 || høyde <= 0) throw new Error('Arket må ha positiv bredde og høyde.')
  return { ark: { bredde, høyde } }
}

/** Fjerner ```json … ``` rundt teksten, når den er limt inn fra en chat. */
function stripKodeblokk(tekst: string): string {
  const m = /^\s*```[a-z]*\s*\n([\s\S]*?)\n?```\s*$/i.exec(tekst)
  return m ? m[1]! : tekst
}

function erObjekt(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function lesAnker(v: unknown, hvor: string): Anker | undefined {
  if (v === undefined) return undefined
  if (typeof v === 'string' && (ANKERE as string[]).includes(v)) return v as Anker
  throw new Error(`${hvor}: ukjent anker «${String(v)}». Bruk ett av ${ANKERE.join(', ')}.`)
}

function tall(v: unknown, hvor: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${hvor} må være et tall.`)
  return v
}

function lesObjekt(o: unknown, nr: number): Oppsettobjekt {
  const hvor = `Objekt ${nr}`
  if (!erObjekt(o)) throw new Error(`${hvor} er ikke et objekt.`)
  const art = ALIAS[String(o.art)] ?? (o.art as KartobjektArt)
  if (!ARTER.includes(art)) {
    throw new Error(`${hvor}: ukjent art «${String(o.art)}». Bruk ${ARTER.join(', ')}.`)
  }
  if (!Array.isArray(o.punkter)) throw new Error(`${hvor} mangler «punkter».`)
  const punkter: Oppsettpunkt[] = o.punkter.map((p, i) => {
    const hvorP = `${hvor}, punkt ${i + 1}`
    if (!erObjekt(p)) throw new Error(`${hvorP} er ikke et objekt med x og y.`)
    const anker = lesAnker(p.anker, hvorP)
    return { x: tall(p.x, `${hvorP}: x`), y: tall(p.y, `${hvorP}: y`), ...(anker ? { anker } : {}) }
  })
  const trengs = art === 'beskrivelse' ? 1 : art === 'whiteout' || art === 'flate' ? 3 : 2
  if (punkter.length < trengs) {
    throw new Error(`${hvor} (${art}) trenger minst ${trengs} punkt${trengs > 1 ? 'er' : ''}.`)
  }
  const ut: Oppsettobjekt = { art, punkter }
  const anker = lesAnker(o.anker, hvor)
  if (anker) ut.anker = anker
  if (typeof o.tekst === 'string') ut.tekst = o.tekst
  if (art === 'tekst' && !ut.tekst) throw new Error(`${hvor}: tekst uten «tekst».`)
  if (erObjekt(o.skrift)) {
    const s = o.skrift
    ut.skrift = {
      ...(typeof s.navn === 'string' ? { navn: s.navn } : {}),
      ...(typeof s.fet === 'boolean' ? { fet: s.fet } : {}),
      ...(typeof s.kursiv === 'boolean' ? { kursiv: s.kursiv } : {}),
      ...(s.høyde !== undefined ? { høyde: tall(s.høyde, `${hvor}: skrift.høyde`) } : {}),
    }
  }
  if (typeof o.farge === 'string') ut.farge = o.farge
  if (erObjekt(o.linje)) {
    const l = o.linje
    const slag = l.slag === 'dashed' || l.slag === 'double' ? l.slag : 'single'
    ut.linje = {
      slag,
      bredde: l.bredde === undefined ? 0.35 : tall(l.bredde, `${hvor}: linje.bredde`),
      ...(l.strek !== undefined ? { strek: tall(l.strek, `${hvor}: linje.strek`) } : {}),
      ...(l.mellomrom !== undefined ? { mellomrom: tall(l.mellomrom, `${hvor}: linje.mellomrom`) } : {}),
    }
  }
  if (o.dekkUtenfor === true) ut.dekkUtenfor = true
  const toppfelt = lesToppfelt(o.toppfelt, ut.punkter.length)
  if (toppfelt) ut.toppfelt = toppfelt
  if (art === 'tekst' && o.hvitBunn === true) ut.hvitBunn = true
  if (art === 'tekst' && o.krymp === true) ut.krymp = true
  if (art === 'tekst' && (o.juster === 'midt' || o.juster === 'slutt')) ut.juster = o.juster
  if (o.rute !== undefined) {
    ut.rute = tall(o.rute, `${hvor}: rute`)
    if (ut.rute <= 0) throw new Error(`${hvor}: rute må være større enn null.`)
  }
  if (o.kolonner !== undefined) ut.kolonner = Math.max(1, Math.round(tall(o.kolonner, `${hvor}: kolonner`)))
  if (erObjekt(o.bilde) && typeof o.bilde.data === 'string') {
    ut.bilde = { format: typeof o.bilde.format === 'string' ? o.bilde.format : 'jpeg', data: o.bilde.data }
  }
  if (art === 'bilde' && typeof o.godkjenningsmerke === 'string' && o.godkjenningsmerke) {
    ut.godkjenningsmerke = o.godkjenningsmerke
  }
  if (art === 'bilde' && !ut.bilde) throw new Error(`${hvor}: bilde uten «bilde.data».`)
  if (o.vindu !== undefined) {
    const v = tall(o.vindu, `${hvor}: vindu`)
    if (!Number.isInteger(v) || v < 1) throw new Error(`${hvor}: vindu må være 1 eller mer.`)
    ut.vindu = v
  }
  return ut
}

export function skrivKartoppsett(oppsett: Kartoppsett): string {
  return `${JSON.stringify(oppsett, null, 2)}\n`
}

// --- Fra arket til kartet ------------------------------------------------------

/** Ankerets plass på arket, i millimeter fra øvre venstre hjørne. */
function ankerpunkt(anker: Anker, bredde: number, høyde: number): { x: number; y: number } {
  const [rad, kol] = anker.includes('-')
    ? (anker.split('-') as [string, string])
    : anker === 'øverst' || anker === 'nederst'
      ? [anker, 'midt']
      : ['midt', anker]
  return {
    x: kol === 'venstre' ? 0 : kol === 'høyre' ? bredde : bredde / 2,
    y: rad === 'øverst' ? 0 : rad === 'nederst' ? høyde : høyde / 2,
  }
}

/** Arkets størrelse i millimeter på papiret. */
export function arkstørrelse({ ark, tilKartMm }: Arkramme): { bredde: number; høyde: number } {
  return { bredde: (ark.maxX - ark.minX) / tilKartMm, høyde: (ark.maxY - ark.minY) / tilKartMm }
}

/** Et punkt på arket, i millimeter fra øvre venstre hjørne med y nedover. */
export function påArket(p: Oppsettpunkt, standard: Anker | undefined, ramme: Arkramme): { x: number; y: number } {
  const { bredde, høyde } = arkstørrelse(ramme)
  const a = ankerpunkt(p.anker ?? standard ?? 'øverst-venstre', bredde, høyde)
  return { x: a.x + p.x, y: a.y + p.y }
}

function tilKart(p: Oppsettpunkt, standard: Anker | undefined, ramme: Arkramme): Punkt {
  const q = påArket(p, standard, ramme)
  return { x: ramme.ark.minX + q.x * ramme.tilKartMm, y: ramme.ark.maxY - q.y * ramme.tilKartMm }
}

/**
 * Objektene i oppsettet, plassert på arket i kartet. `ytterkant` gir hvor
 * langt et hvitt felt som dekker alt utenfor et område skal gå.
 */
export function tilKartobjekter(
  oppsett: Kartoppsett,
  ramme: Arkramme,
  ytterkant?: (ring: Punkt[]) => Boks,
): Omit<Kartobjekt, 'id'>[] {
  return oppsett.objekter.map((o) => {
    const punkter = o.punkter.map((p) => tilKart(p, o.anker, ramme))
    const ut: Omit<Kartobjekt, 'id'> = { art: o.art, punkter }
    if (o.art === 'beskrivelse') {
      const rute = (o.rute ?? STANDARD_RUTE_MM) * ramme.tilKartMm
      ut.punkter = [punkter[0]!, { x: punkter[0]!.x + rute, y: punkter[0]!.y }]
      if (o.kolonner && o.kolonner > 1) ut.kolonner = o.kolonner
      return ut
    }
    if (o.art === 'whiteout' && o.dekkUtenfor) {
      const ytre = ytterkant?.(punkter) ?? utvid(ramme.ark, 100 * ramme.tilKartMm)
      ut.punkter = hvittUtenfor(punkter, ytre)
    }
    if (o.tekst !== undefined) ut.tekst = o.tekst
    if (o.skrift) ut.skrift = { navn: 'Arial', fet: false, kursiv: false, ...o.skrift }
    if (o.farge) ut.farge = o.farge
    else if (o.art === 'tekst' || o.art === 'flate' || o.art === 'linje' || o.art === 'ramme' || o.art === 'ellipse') {
      ut.farge = 'purple'
    }
    if (o.linje) ut.linje = o.linje
    else if (o.art === 'linje' || o.art === 'ramme' || o.art === 'ellipse') {
      ut.linje = { slag: 'single', bredde: 0.35 }
    }
    if (o.bilde) ut.bilde = o.bilde
    if (o.godkjenningsmerke) ut.godkjenningsmerke = o.godkjenningsmerke
    if (o.toppfelt) ut.toppfelt = o.toppfelt
    if (o.art === 'tekst' && o.hvitBunn) ut.hvitBunn = true
    if (o.art === 'tekst' && o.krymp) ut.krymp = true
    if (o.art === 'tekst' && o.juster) ut.juster = o.juster
    return ut
  })
}

/** Et ark med kartvinduer, i millimeter fra arkets nedre venstre hjørne med y oppover. */
export interface Vindusark {
  bredde: number
  høyde: number
  /** Kartvinduene. */
  vinduer: Boks[]
  /** Layouten som er felles for arket. */
  felles: Omit<Kartobjekt, 'id'>[]
  /** Layouten i hvert vindu, i samme rekkefølge som vinduene. */
  perVindu: Omit<Kartobjekt, 'id'>[][]
}

/**
 * Oppsettet lagt på et ark av størrelsen `ark`, når det har kartvinduer:
 * vinduene og layouten i millimeter på arket, med y oppover som i PDF-en.
 */
export function vindusark(oppsett: Kartoppsett, ark: { bredde: number; høyde: number }): Vindusark {
  const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: ark.bredde, maxY: ark.høyde }, tilKartMm: 1 }
  const vinduer = (oppsett.vinduer ?? []).map((v) => {
    const [a, b] = v.punkter.map((p) => tilKart(p, v.anker, ramme))
    return { minX: Math.min(a!.x, b!.x), minY: Math.min(a!.y, b!.y), maxX: Math.max(a!.x, b!.x), maxY: Math.max(a!.y, b!.y) }
  })
  const objekter = tilKartobjekter(oppsett, ramme)
  const perVindu: Omit<Kartobjekt, 'id'>[][] = vinduer.map(() => [])
  const felles: Omit<Kartobjekt, 'id'>[] = []
  oppsett.objekter.forEach((o, i) => {
    const nr = o.vindu
    if (nr !== undefined && perVindu[nr - 1]) perVindu[nr - 1]!.push(objekter[i]!)
    else felles.push(objekter[i]!)
  })
  return { bredde: ark.bredde, høyde: ark.høyde, vinduer, felles, perVindu }
}

function utvid(b: Boks, d: number): Boks {
  return { minX: b.minX - d, minY: b.minY - d, maxX: b.maxX + d, maxY: b.maxY + d }
}

// --- Fra kartet til arket ------------------------------------------------------

const rund = (v: number) => Math.round(v * 10) / 10

/**
 * Det nærmeste ankeret til et punkt på arket: punkter i høyre tredjedel
 * forankres til høyre, og så videre. Slik følger en logo i hjørnet med
 * hjørnet når oppsettet brukes på et ark av en annen størrelse.
 */
function nærmesteAnker(x: number, y: number, bredde: number, høyde: number): Anker {
  const kol = x < bredde / 3 ? 'venstre' : x > (bredde * 2) / 3 ? 'høyre' : 'midt'
  const rad = y < høyde / 3 ? 'øverst' : y > (høyde * 2) / 3 ? 'nederst' : 'midt'
  if (rad === 'midt') return kol
  if (kol === 'midt') return rad
  return `${rad}-${kol}` as Anker
}

/**
 * Lager et oppsett av layouten slik den står på arket. Hvert punkt
 * forankres i den delen av arket det står i.
 */
export function fraKartobjekter(
  objekter: Kartobjekt[],
  ramme: Arkramme,
  navn: string,
  beskrivelse?: string,
): Kartoppsett {
  const { bredde, høyde } = arkstørrelse(ramme)
  const tilArk = (p: Punkt): Oppsettpunkt => {
    const x = (p.x - ramme.ark.minX) / ramme.tilKartMm
    const y = (ramme.ark.maxY - p.y) / ramme.tilKartMm
    const anker = nærmesteAnker(x, y, bredde, høyde)
    const a = ankerpunkt(anker, bredde, høyde)
    return { x: rund(x - a.x), y: rund(y - a.y), anker }
  }
  // En korridor følger terrenget i ett kart, og er ikke en del av arket, og et
  // innfelt kart viser et sted i det.
  // Tekst langs linje følger som regel noe i kartet, og har ingen plass i
  // arkmalformatet.
  const ut: Oppsettobjekt[] = objekter
    .filter((o) => o.art !== 'korridor' && o.art !== 'filterområde' && o.art !== 'linjetekst' && !erInnfelt(o))
    .map((o) => {
    const obj: Oppsettobjekt = { art: o.art, punkter: [] }
    if (o.art === 'beskrivelse') {
      const [a, b] = o.punkter as [Punkt, Punkt]
      obj.punkter = [tilArk(a)]
      obj.rute = rund(Math.hypot(b.x - a.x, b.y - a.y) / ramme.tilKartMm)
      if (o.kolonner && o.kolonner > 1) obj.kolonner = o.kolonner
      return forenkleAnker(obj)
    }
    const hull = o.art === 'whiteout' ? nøkkelhull(o.punkter) : null
    obj.punkter = (hull ? hull.indre : o.punkter).map(tilArk)
    if (hull) obj.dekkUtenfor = true
    if (o.tekst !== undefined && o.art !== 'bilde') obj.tekst = o.tekst
    if (o.art === 'bilde' && o.tekst) obj.tekst = o.tekst
    if (o.skrift) obj.skrift = { ...o.skrift }
    if (o.farge) obj.farge = o.farge
    if (o.linje) obj.linje = { ...o.linje }
    if (o.bilde) obj.bilde = o.bilde
    if (o.godkjenningsmerke) obj.godkjenningsmerke = o.godkjenningsmerke
    if (o.toppfelt) obj.toppfelt = o.toppfelt
    if (o.art === 'tekst' && o.hvitBunn) obj.hvitBunn = true
    if (o.art === 'tekst' && o.krymp) obj.krymp = true
    if (o.art === 'tekst' && (o.juster === 'midt' || o.juster === 'slutt')) obj.juster = o.juster
    return forenkleAnker(obj)
  })
  return {
    format: OPPSETTFORMAT,
    versjon: OPPSETTVERSJON,
    navn,
    ...(beskrivelse ? { beskrivelse } : {}),
    ark: { bredde: rund(bredde), høyde: rund(høyde) },
    objekter: ut,
  }
}

/** Har alle punktene samme anker, flyttes det opp på objektet. */
function forenkleAnker(o: Oppsettobjekt): Oppsettobjekt {
  const første = o.punkter[0]?.anker
  if (!første || !o.punkter.every((p) => p.anker === første)) return o
  return {
    ...o,
    ...(første === 'øverst-venstre' ? {} : { anker: første }),
    punkter: o.punkter.map(({ x, y }) => ({ x, y })),
  }
}

// --- Fra en annen løypefil ----------------------------------------------------

/**
 * Layouten i et annet arrangement (en .ppen), som et oppsett. Arket er
 * utskriftsområdet løypa — eller «alle poster» — har i fila; har den ikke
 * noe, regnes det fra ytterkanten av layouten selv.
 */
export function oppsettFraArrangement(
  event: EventData,
  løypeId: string | null,
  navn: string,
): Kartoppsett {
  const objekter = objekterIVisningen(event.objekter, løypeId)
  if (objekter.length === 0) throw new Error('Fila har ingen layout å hente.')
  const løype = løypeId ? event.courses.find((c) => c.id === løypeId) : undefined
  const utskrift = løype?.utskrift ?? event.utskrift
  const målestokk = utskrift?.målestokk ?? event.printScale ?? event.mapScale
  const tilKartMm = målestokk / event.mapScale
  const ark =
    utskrift?.område ??
    (() => {
      const alle = objekter.flatMap((o) => o.punkter)
      return {
        minX: Math.min(...alle.map((p) => p.x)),
        minY: Math.min(...alle.map((p) => p.y)),
        maxX: Math.max(...alle.map((p) => p.x)),
        maxY: Math.max(...alle.map((p) => p.y)),
      }
    })()
  return fraKartobjekter(objekter, { ark, tilKartMm }, navn)
}

// --- Instruks til en språkmodell --------------------------------------------

export const KI_INSTRUKS = `Lag et kartoppsett (layout for et orienteringskart) som JSON i dette formatet:

{
  "format": "${OPPSETTFORMAT}",
  "versjon": ${OPPSETTVERSJON},
  "navn": "Kort navn",
  "beskrivelse": "Hva oppsettet er til",
  "ark": {"bredde": 210, "høyde": 297},
  "objekter": [ ... ]
}

Alle mål er millimeter på det utskrevne arket. x går mot høyre og y nedover,
regnet fra et anker på arket. Ankeret er ett av: øverst-venstre (standard),
øverst, øverst-høyre, venstre, midt, høyre, nederst-venstre, nederst,
nederst-høyre. Punkter forankret til høyre får negativ x, punkter forankret
nederst negativ y. Ankeret kan settes på objektet ("anker") eller på hvert
punkt ("punkter": [{"x": 5, "y": 5, "anker": "øverst-venstre"}]). Bruk anker
per punkt når et objekt skal strekke seg over hele arket, f.eks. en ramme fra
øverst-venstre til nederst-høyre.

Objektarter ("art"):
- "tekst": punkter = to motstående hjørner av tekstboksen. "tekst" er teksten
  (\\n for ny linje). "skrift": {"høyde": sifferhøyde i mm, "fet": true}. Uten
  høyde fyller teksten boksen. Plassholdere: $(EventTitle) arrangement,
  $(EventDate) løpsdatoen, $(CourseName) løypenavn, $(CourseLength) lengde i km, $(CutLength)
  lengden med kuttingen i løypa, $(CourseClimb) stigning, $(PrintScale) målestokk, $(ClassList) klasser, $(MapInfo)
  kartnavn, år, ekvidistanse og karteier på én linje, $(MapBlock) det samme
  med målestokken over flere linjer, eller hver for seg
  $(MapName), $(MapPublished), $(MapRevised), $(MapContourInterval) og
  $(MapOwner), og $(MapCredits) konstruksjon, synfaring, rentegning og
  revisjon (én linje per slag). "hvitBunn": true legger et hvitt felt under teksten, så
  stort som teksten blir — tomt blir ingenting. "krymp": true krymper skriften
  når teksten ellers ville gått ut av boksen, og setter den midt i høyden.
  "juster": "midt" eller "slutt" (til høyre) flytter teksten i boksen.
  "skrift" kan ha "navn": "${NOTO}", som følger med appen;
  ellers brukes Helvetica. $(MapScale) er målestokk og ekvidistanse kort,
  $(MapFooter) kartopplysningene til en smal stripe nederst.
- "flate": en fylt flate i "farge"; punktene er hjørnene, i rekkefølge. Den
  ligger over hvite felt og under tekst og bilder.
- "ramme": to motstående hjørner. "linje": {"bredde": strekbredde i mm,
  "slag": "single" eller "dashed", "strek": 2, "mellomrom": 0.5}.
- "ellipse": to motstående hjørner av boksen rundt, "linje" som for ramme.
- "linje": punktene i linja, i rekkefølge.
- "whiteout": hvitt felt som dekker kartet; punktene er hjørnene i flata.
  Med "dekkUtenfor": true dekkes alt utenfor flata i stedet.
- "beskrivelse": postbeskrivelsen (IOF-tabell, 8 ruter bred). Ett punkt:
  øvre venstre hjørne. "rute": høyden på en rad i mm (standard 6).
- "bilde": to hjørner, og "bilde": {"format": "jpeg", "data": "<base64>"}.

Farge ("farge"): "purple" (løypefarge, standard), "black", eller CMYK som
"c,m,y,k" med verdier 0–1, f.eks. "1,0.5,0,0" for blått. Hvitt er "0,0,0,0".

"ark" er arket oppsettet er tenkt for (valgfritt). A4 er 210 × 297 mm stående,
297 × 210 liggende; A3 er 297 × 420 stående, 420 × 297 liggende. Hold viktige ting minst 5 mm fra kanten.

Flere kart på ett ark (kartbytte, eller flere løyper med felles ramme): legg
til "vinduer": [{"punkter": [hjørne, motstående hjørne]}, ...], forankret
som andre punkter. Hver løype eller del står i sitt vindu, og kartet klippes
til det. Objekter med "vindu": 1 (2, …) hører til det vinduet: en
postbeskrivelse der viser den løypa eller delen, og $(CourseName) og
$(CoursePart) (f.eks. «Del 1 av 2») gjelder den. Objekter uten "vindu" står
én gang på arket. Hvite felt trengs ikke utenfor vinduene; arket er hvitt der.
Svar bare med JSON-en.`
