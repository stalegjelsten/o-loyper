/**
 * Hindrene i et kart, og korteste lovlige vei mellom to punkter i det.
 *
 * Kartfila leses én gang til flate lister (`Hinderkart`): murer, vann, hager,
 * bygninger, og veiene, bruene og tunnelene som går gjennom dem
 * (passerbarhet.ts). Hvert strekk får så sitt eget vindu av ruter, der det som
 * hindrer, tegnes inn i samme rekkefølge som på kartet, og veien søkes i det
 * (rutesok.ts).
 *
 * Kartet er tegnet i ett plan, og det er det øverste: ei bru over vann åpnes av
 * brua eller veien som er tegnet over vannet. En undergang går under det som er
 * tegnet, som en forbindelse mellom de to munningene (`Undergang`), så murene og
 * veien over står, og man ikke kommer fra det ene nivået til det andre der de
 * krysser.
 */
import { erIsom2000 } from './kartgjenkjenning'
import { nyDekning, utenforKartet, type Kartdekning } from './kartdekning'
import { ocadRinger, type OcadKoordinat } from './kartsymboler'
import { passerbarhet, underlag, UNDERLAG, type Geometrislag, type Passerbarhet, type Underlag } from './passerbarhet'
import {
  finnVei,
  henger,
  midtAvRute,
  nyttRutenett,
  ruteVed,
  serRett,
  tegnFlate,
  tegnFlekk,
  tegnStrek,
  hoppMellom,
  veilengde,
  type Hopp,
  type Rutenett,
} from './rutesok'
import type { Boks, Punkt } from './types'

interface Hinderobjekt<Slag = Passerbarhet> {
  slag: Slag
  geometri: Geometrislag
  /** Plassen fargen har i fargetabellen: lavest ligger øverst på kartet. */
  orden: number
  /** Halve strekbredden, i kartets millimeter. */
  halv: number
  /** Ringene (eller linjene) i `x` og `y`: hvor de begynner, og hvor mange punkter. */
  ringer: [number, number][]
  boks: Boks
}

/** En undergang: banene gjennom den, side om side når den er bred. */
interface Undergang {
  baner: Punkt[][]
  boks: Boks
}

export interface Hinderkart {
  x: Float32Array
  y: Float32Array
  objekter: Hinderobjekt[]
  underganger: Undergang[]
  /** Hva man løper på, der kartet sier noe om det. Ellers er det hvit skog. */
  underlag: Hinderobjekt<Underlag>[]
  /** Utstrekningen av alt som er tegnet i kartet. */
  boks: Boks
  /** Hvor det er kart, og hvor det bare er papir. */
  dekning?: Kartdekning
}

/** Et objekt på vei inn i hinderkartet. */
export interface Råhinder<Slag = Passerbarhet> {
  slag: Slag
  geometri: Geometrislag
  orden: number
  halv: number
  ringer: Punkt[][]
}

/** Det løypa legger til: påtrykket som stenger, og det som åpner. I kartets millimeter. */
export interface Løypehindre {
  /** Forbudte områder, med hull som egne ringer. */
  flater: Punkt[][][]
  /** Grenser som ikke skal krysses. */
  grenser: Punkt[][]
  /** Kryssingspunkter, med retningen man går gjennom dem i, i grader fra øst. */
  kryssinger: { punkt: Punkt; vinkel: number }[]
  /** Kryssingsseksjoner. */
  seksjoner: Punkt[][]
}

export const INGEN_LØYPEHINDRE: Løypehindre = { flater: [], grenser: [], kryssinger: [], seksjoner: [] }

/** Sida i en rute. Mindre enn halve den smaleste passasjen normene tillater. */
export const RUTE_MM = 0.1
/** Flest ruter i et vindu; et større vindu får grovere ruter. */
const MAKS_RUTER = 6_000_000
/** Det samme når underlaget er med, siden flere slike vinduer huskes om gangen. */
const MAKS_LØPERUTER = 2_500_000
/** Minste halve bredde på en vei eller sti som går gjennom noe. */
const MINSTE_VEI = 0.1
/** Hvor langt gjennom et hinder et kryssingspunkt slipper en, til hver side. */
const KRYSSING_LENGDE = 1.5
const KRYSSING_HALV = 0.3
/** Et kryssingspunkt i kartet selv: åpningen er der symbolet står. */
const KARTKRYSSING = 0.4
/**
 * Så langt utenfor enden av strekene i en undergang munningen kan ligge. De
 * slutter gjerne midt i den tykke portalmuren, eller like innenfor den.
 */
const MUNNING_MM = 0.8
/** Så tykk kan muren i munningen være. */
const PORTAL_MM = 1.4
/** Avstanden mellom banene i en bred undergang. */
const BANEBREDDE = 0.5
/** Så langt fra posten kan plassen man står på, ligge når posten er tegnet på et hinder. */
const STANDPLASS_MM = 1.5

/** Boksen klippet til en annen. */
export const klippBoks = (q: Boks, til: Boks): Boks => ({
  minX: Math.max(q.minX, til.minX),
  minY: Math.max(q.minY, til.minY),
  maxX: Math.min(q.maxX, til.maxX),
  maxY: Math.min(q.maxY, til.maxY),
})

/** Om den ene boksen rommer den andre. */
export const rommer = (stor: Boks, liten: Boks) =>
  stor.minX <= liten.minX + 1e-6 && stor.minY <= liten.minY + 1e-6 && stor.maxX >= liten.maxX - 1e-6 && stor.maxY >= liten.maxY - 1e-6

export const boksRundt = (ringer: readonly (readonly Punkt[])[], luft: number): Boks => {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const r of ringer) {
    for (const p of r) {
      if (p.x < b.minX) b.minX = p.x
      if (p.y < b.minY) b.minY = p.y
      if (p.x > b.maxX) b.maxX = p.x
      if (p.y > b.maxY) b.maxY = p.y
    }
  }
  return { minX: b.minX - luft, minY: b.minY - luft, maxX: b.maxX + luft, maxY: b.maxY + luft }
}

const møtes = (a: Boks, b: Boks) => a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY

/** Pakker hindrene i flate lister, og finner bruene og undergangene (`medPassasjer`). */
export function byggHinderkart(
  rå: readonly Råhinder[],
  utstrekning?: Boks,
  grunn: readonly Råhinder<Underlag>[] = [],
): Hinderkart {
  const { hindre: alle, underganger } = medPassasjer(rå)
  let antall = 0
  for (const o of [...alle, ...grunn]) for (const r of o.ringer) antall += r.length
  const x = new Float32Array(antall)
  const y = new Float32Array(antall)
  const objekter: Hinderobjekt[] = []
  const boks = utstrekning ?? { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  let n = 0
  const pakk = <Slag>(o: Råhinder<Slag>): Hinderobjekt<Slag> | null => {
    const ringer: [number, number][] = []
    for (const r of o.ringer) {
      if (r.length === 0) continue
      ringer.push([n, r.length])
      for (const p of r) {
        x[n] = p.x
        y[n++] = p.y
      }
    }
    if (ringer.length === 0) return null
    return { slag: o.slag, geometri: o.geometri, orden: o.orden, halv: o.halv, ringer, boks: boksRundt(o.ringer, o.halv + RUTE_MM) }
  }
  for (const o of alle) {
    const pakket = pakk(o)
    if (!pakket) continue
    const b = pakket.boks
    objekter.push(pakket)
    if (!utstrekning) {
      boks.minX = Math.min(boks.minX, b.minX)
      boks.minY = Math.min(boks.minY, b.minY)
      boks.maxX = Math.max(boks.maxX, b.maxX)
      boks.maxY = Math.max(boks.maxY, b.maxY)
    }
  }
  const under = grunn.flatMap((o) => pakk(o) ?? [])
  // Det som ligger øverst på kartet, tegnes sist.
  under.sort((p, q) => q.orden - p.orden)
  return { x, y, objekter, underganger, underlag: under, boks }
}

/**
 * Største avstand mellom de to sidene av ei bru eller en undergang. Over ei
 * bredere bru er veien tegnet, og den åpner vannet selv; to bruer ved siden av
 * hverandre skal ikke bli til én med vannet mellom dem.
 */
const STØRSTE_BREDDE = { bru: 1.2, tunnel: 5, åpning: 5 }
/** Det samme for lengden: på ei lang bru er veien alltid tegnet. */
const LENGSTE_GANGBRU = 8
/** En brustrek kortere enn dette, uten maken, er ei gangbru tegnet med én strek. */
const KORT_BRU = 3

/**
 * Bruer og underganger er tegnet med en strek på hver side, og passasjen er
 * mellom dem. Over ei bru blir strekene som hører sammen, én flate, en vei, og
 * sidene er murer, siden man ikke hopper av. En undergang blir til banene
 * mellom strekene. En undergang eller ei kort bru tegnet med én strek er
 * passasjen selv.
 */
function medPassasjer(rå: readonly Råhinder[]): { hindre: Råhinder[]; underganger: Undergang[] } {
  const ut: Råhinder[] = []
  const underganger: Undergang[] = []
  const undergang = (baner: Punkt[][]) => underganger.push({ baner, boks: boksRundt(baner, PORTAL_MM) })
  for (const slag of ['bru', 'tunnel', 'åpning'] as const) {
    const linjer = rå.filter((o) => o.slag === slag && o.geometri === 2 && (o.ringer[0]?.length ?? 0) > 1)
    const kand: { i: number; j: number; d: number }[] = []
    const mål = linjer.map((o) => {
      const r = o.ringer[0]!
      const a = r[0]!
      const b = r[r.length - 1]!
      const l = Math.hypot(b.x - a.x, b.y - a.y)
      return { a, b, l, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, ux: l ? (b.x - a.x) / l : 1, uy: l ? (b.y - a.y) / l : 0 }
    })
    // Bare linjer i nærheten av hverandre: sortert langs x.
    const rekke = mål.map((_, i) => i).sort((i, j) => mål[i]!.mx - mål[j]!.mx)
    rekke.forEach((i, plass) => {
      const p = mål[i]!
      for (let k = plass + 1; k < rekke.length; k++) {
        const j = rekke[k]!
        const q = mål[j]!
        if (q.mx - p.mx > STØRSTE_BREDDE[slag] + Math.max(p.l, q.l)) break
        const dx = q.mx - p.mx
        const dy = q.my - p.my
        const langs = Math.abs(dx * p.ux + dy * p.uy)
        const tvers = Math.abs(dx * p.uy - dy * p.ux)
        const lengst = Math.max(p.l, q.l)
        const kortest = Math.min(p.l, q.l)
        if (Math.abs(p.ux * q.uy - p.uy * q.ux) > 0.35) continue
        if (kortest < lengst * 0.5 || langs > lengst * 0.5) continue
        if (slag === 'bru' && lengst > LENGSTE_GANGBRU) continue
        if (tvers < 0.15 || tvers > STØRSTE_BREDDE[slag]) continue
        kand.push({ i, j, d: tvers + langs })
      }
    })
    kand.sort((a, b) => a.d - b.d)
    const brukt = new Set<number>()
    for (const { i, j } of kand) {
      if (brukt.has(i) || brukt.has(j)) continue
      brukt.add(i)
      brukt.add(j)
      const r = linjer[i]!.ringer[0]!
      const s = linjer[j]!.ringer[0]!
      const sammeVei = mål[i]!.ux * mål[j]!.ux + mål[i]!.uy * mål[j]!.uy > 0
      if (slag === 'tunnel') {
        undergang(banerMellom(r, sammeVei ? s : [...s].reverse()))
        continue
      }
      const flate = [...r, ...(sammeVei ? [...s].reverse() : s)]
      ut.push({ slag, geometri: 3, orden: -1, halv: 0, ringer: [flate] })
      if (slag === 'bru') {
        for (const o of [linjer[i]!, linjer[j]!]) ut.push({ ...o, slag: 'mur' })
      }
    }
    linjer.forEach((o, i) => {
      if (brukt.has(i)) return
      if (slag === 'tunnel') undergang([forenklet(o.ringer[0]!)])
      else if (slag === 'bru' && mål[i]!.l >= KORT_BRU) ut.push({ ...o, slag: 'mur' })
      else ut.push({ ...o, orden: -1, halv: Math.max(o.halv, 0.2) })
    })
  }
  for (const o of rå) {
    if ((o.slag === 'bru' || o.slag === 'tunnel' || o.slag === 'åpning') && o.geometri === 2) continue
    ut.push(o)
  }
  return { hindre: ut, underganger }
}

/** Banene mellom de to sidene av en undergang, som går samme vei. */
function banerMellom(r: readonly Punkt[], s: readonly Punkt[]): Punkt[][] {
  const n = r.length === 2 && s.length === 2 ? 1 : 16
  const langs = (p: readonly Punkt[]) => {
    const lengder = [0]
    for (let i = 1; i < p.length; i++) lengder.push(lengder[i - 1]! + Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y))
    const hele = lengder[lengder.length - 1]!
    return Array.from({ length: n + 1 }, (_, k) => {
      const mål = (hele * k) / n
      let i = 1
      while (i < p.length - 1 && lengder[i]! < mål) i++
      const stykke = lengder[i]! - lengder[i - 1]!
      const t = stykke > 0 ? Math.min(1, (mål - lengder[i - 1]!) / stykke) : 0
      const [a, b] = [p[i - 1]!, p[i]!]
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    })
  }
  const a = langs(r)
  const b = langs(s)
  const bredde = Math.hypot(a[0]!.x - b[0]!.x, a[0]!.y - b[0]!.y)
  const antall = Math.max(1, Math.min(9, Math.round(bredde / BANEBREDDE)))
  return Array.from({ length: antall }, (_, k) => {
    const t = (k + 0.5) / antall
    return forenklet(a.map((p, i) => ({ x: p.x + (b[i]!.x - p.x) * t, y: p.y + (b[i]!.y - p.y) * t })))
  })
}

/** Banen uten punktene som ligger på linje. */
function forenklet(bane: readonly Punkt[]): Punkt[] {
  const ut: Punkt[] = [bane[0]!]
  for (let i = 1; i < bane.length - 1; i++) {
    const a = ut[ut.length - 1]!
    const p = bane[i]!
    const b = bane[i + 1]!
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l > 0 && Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / l > 0.03) ut.push(p)
  }
  ut.push(bane[bane.length - 1]!)
  return ut
}

// --- Lesing av kartfila -----------------------------------------------------

interface OcadSymbolfelt {
  symNum: number
  type: number
  status?: number
  description?: string
  lineColor?: number
  lineWidth?: number
  fillOn?: boolean
  fillColor?: number
  hatchMode?: number
  hatchColor?: number
  doubleLine?: { dblFlags: number; dblFillColor: number; dblWidth: number; dblLeftColor: number; dblLeftWidth: number }
}

interface OcadFelt {
  colors: ({ renderOrder: number } | undefined)[]
  symbols: OcadSymbolfelt[]
  objects: {
    sym: number
    objType: number
    coordinates: OcadKoordinat[]
    objIndex?: { status?: number }
  }[]
}

/** Leser hindrene i en kartfil fra OCAD eller OpenOrienteering Mapper. */
export async function lesHinderkart(buffer: ArrayBuffer): Promise<Hinderkart> {
  const { erOmap, lesOmapFil } = await import('./omapLes')
  if (erOmap(buffer)) return hinderkartFraOmap(lesOmapFil(buffer))
  const { lesOcadFil } = await import('./ocadLes')
  return hinderkartFraOcad((await lesOcadFil(buffer)) as unknown as OcadFelt)
}

export function hinderkartFraOcad(ocad: OcadFelt): Hinderkart {
  const gammel = erIsom2000(ocad.symbols)
  const orden = (nr: number | undefined) => ocad.colors[nr ?? -1]?.renderOrder ?? 0
  const symboler = new Map<number, Omit<Råhinder, 'ringer'>>()
  const grunnsymboler = new Map<number, Omit<Råhinder<Underlag>, 'ringer'>>()
  for (const s of ocad.symbols) {
    const geometri = s.type === 7 ? 3 : s.type
    if (geometri !== 1 && geometri !== 2 && geometri !== 3) continue
    // Symboler som er slått av i kartet, synes ikke for løperen heller.
    if ((s.status ?? 0) & 2) continue
    const nummer = Math.floor(s.symNum / 1000)
    const slag = passerbarhet(nummer, s.description, geometri, gammel)
    const grunn = underlag(nummer, s.description, geometri, gammel)
    if (!slag && !grunn) continue
    const d = s.doubleLine
    const dobbel = d && d.dblWidth > 0
    const farge =
      geometri === 3
        ? s.fillOn
          ? s.fillColor
          : s.hatchColor
        : dobbel && d.dblFlags & 1
          ? d.dblFillColor
          : s.lineWidth
            ? s.lineColor
            : dobbel
              ? d.dblLeftColor
              : s.lineColor
    const bredde = Math.max(s.lineWidth ?? 0, dobbel ? d.dblWidth + (d.dblLeftWidth || 0) : 0) / 100
    if (slag) symboler.set(s.symNum, { slag, geometri, orden: orden(farge), halv: halvBredde(slag, geometri, bredde) })
    if (grunn) grunnsymboler.set(s.symNum, { slag: grunn, geometri, orden: orden(farge), halv: grunnbredde(geometri, bredde) })
  }
  const rå: Råhinder[] = []
  const grunn: Råhinder<Underlag>[] = []
  const boks = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  const synlige = ocad.objects.filter((o) => (o.objIndex?.status ?? 1) === 1 && o.coordinates)
  for (const o of synlige) {
    for (const c of o.coordinates) {
      const px = c[0] / 100
      const py = c[1] / 100
      if (px < boks.minX) boks.minX = px
      if (py < boks.minY) boks.minY = py
      if (px > boks.maxX) boks.maxX = px
      if (py > boks.maxY) boks.maxY = py
    }
    const s = symboler.get(o.sym)
    const g = grunnsymboler.get(o.sym)
    if (!s && !g) continue
    const ringer = ocadRinger(o.coordinates)
    if (s) rå.push({ ...s, ringer })
    if (g) grunn.push({ ...g, ringer })
  }
  const dekning = nyDekning(boks)
  for (const o of synlige) {
    if (!erTerreng(Math.floor(o.sym / 1000)) || o.objType > 3) continue
    const ring = o.coordinates.map((c) => ({ x: c[0] / 100, y: c[1] / 100 }))
    if (o.objType === 3) dekning.flate(ring.slice(0, førsteRing(o.coordinates)))
    else dekning.linje(ring)
  }
  return { ...byggHinderkart(rå, boks, grunn), dekning: dekning.ferdig() }
}

/** Symbolene som er terreng, ikke nordlinjer, løypetrykk, tekst og ramme. */
const erTerreng = (nummer: number) => nummer >= 100 && nummer < 600

/** Hvor mange punkter den ytre ringen har: til det første hullet. */
function førsteRing(punkter: readonly OcadKoordinat[]): number {
  const i = punkter.findIndex((c, k) => k > 0 && (c.yFlags ?? 0) & 0x02)
  return i < 0 ? punkter.length : i
}

function halvBredde(slag: Passerbarhet, geometri: Geometrislag, bredde: number): number {
  if (geometri === 1) return slag === 'bygning' ? 0.25 : KARTKRYSSING
  if (geometri === 3) return 0
  return Math.max(bredde / 2, slag === 'vei' ? MINSTE_VEI : 0.05)
}

/** En sti er smal på kartet. Den må være bred nok til at søket kan følge den. */
const grunnbredde = (geometri: Geometrislag, bredde: number) => (geometri === 3 ? 0 : Math.max(bredde / 2, 0.16))

type OmapKart = import('./omapLes').OmapKart
type OmapSymbol = import('./omapLes').OmapSymbol

export async function hinderkartFraOmap(kart: OmapKart): Promise<Hinderkart> {
  const [{ omapPolylinjer }, { OMAP_HULL }] = await Promise.all([import('./trykk/omapTegner'), import('./omapLes')])
  const synlige = [...kart.symboler.values()].filter((s) => !s.skjult)
  const nummer = (s: OmapSymbol) => Number(/^\d+/.exec(s.kode.trim())?.[0] ?? 0)
  /** Delene av et symbol, med de kombinerte løst opp. */
  const deler = (s: OmapSymbol, dybde = 0): OmapSymbol[] =>
    s.type !== 16 || dybde > 3
      ? [s]
      : s.deler.flatMap((d) => {
          const del = 'privat' in d ? d.privat : kart.symboler.get(d.symbolId)
          return del ? deler(del, dybde + 1) : []
        })
  const slagFor = (s: OmapSymbol): Geometrislag | null => {
    const d = deler(s)
    return d.some((q) => q.type === 4) ? 3 : d.some((q) => q.type === 2) ? 2 : d.some((q) => q.type === 1) ? 1 : null
  }
  const gammel = erIsom2000(
    synlige.flatMap((s) => {
      const type = slagFor(s)
      return type ? [{ symNum: nummer(s) * 1000, type, description: s.navn }] : []
    }),
  )
  const symboler = new Map<number, Omit<Råhinder, 'ringer'>>()
  const grunnsymboler = new Map<number, Omit<Råhinder<Underlag>, 'ringer'>>()
  for (const s of synlige) {
    const geometri = slagFor(s)
    if (!geometri) continue
    const slag = passerbarhet(nummer(s), s.navn, geometri, gammel)
    const under = underlag(nummer(s), s.navn, geometri, gammel)
    if (!slag && !under) continue
    const d = deler(s)
    const flate = d.find((q) => q.type === 4)
    // Den bredeste streken er selve veien; kantene er smalere og ligger over.
    const bredest = d.reduce<{ bredde: number; farge: number }>(
      (b, q) => (q.type === 2 && q.bredde > b.bredde ? { bredde: q.bredde, farge: q.farge } : b),
      { bredde: 0, farge: -1 },
    )
    const farge = flate?.type === 4 ? flate.farge : bredest.farge
    const orden = Math.max(0, farge)
    if (slag) symboler.set(s.id, { slag, geometri, orden, halv: halvBredde(slag, geometri, bredest.bredde) })
    if (under) grunnsymboler.set(s.id, { slag: under, geometri, orden, halv: grunnbredde(geometri, bredest.bredde) })
  }
  const rå: Råhinder[] = []
  const grunn: Råhinder<Underlag>[] = []
  const boks = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const o of kart.objekter) {
    for (const p of o.punkter) {
      if (p.x < boks.minX) boks.minX = p.x
      if (p.y < boks.minY) boks.minY = p.y
      if (p.x > boks.maxX) boks.maxX = p.x
      if (p.y > boks.maxY) boks.maxY = p.y
    }
    const s = symboler.get(o.symbol)
    const g = grunnsymboler.get(o.symbol)
    const geometri = (s ?? g)?.geometri
    if (!geometri || o.punkter.length === 0) continue
    const ringer =
      geometri === 1
        ? [[{ x: o.punkter[0]!.x, y: o.punkter[0]!.y }]]
        : omapPolylinjer(o.punkter, geometri === 3, 0.05).map((l) => l.x.map((x, i) => ({ x, y: l.y[i]! })))
    if (ringer.length === 0) continue
    if (s) rå.push({ ...s, ringer })
    if (g) grunn.push({ ...g, ringer })
  }
  const dekning = nyDekning(boks)
  for (const o of kart.objekter) {
    const s = kart.symboler.get(o.symbol)
    if (!s || s.skjult || o.type === 4 || !erTerreng(nummer(s))) continue
    const hull = o.punkter.findIndex((_, i) => i > 0 && (o.punkter[i - 1]!.flagg & OMAP_HULL) !== 0)
    if (slagFor(s) === 3) dekning.flate(hull < 0 ? o.punkter : o.punkter.slice(0, hull))
    else dekning.linje(o.punkter)
  }
  return { ...byggHinderkart(rå, boks, grunn), dekning: dekning.ferdig() }
}

// --- Vinduet rundt et strekk ------------------------------------------------

/**
 * Hindrene innenfor boksen, tegnet inn i ruter slik de ligger på kartet: vannet
 * og hagene nederst, veiene over dem i den rekkefølgen fargene har, og murene
 * øverst. Så kommer påtrykket i løypa, og til slutt undergangene, som går under
 * alt: et forbudt område tegnet over veien stenger dem bare når det dekker en
 * munning.
 */
export function lagHindernett(
  kart: Hinderkart,
  boks: Boks,
  løype: Løypehindre,
  rute = RUTE_MM,
  /** Lar også det blanke papiret utenfor kartet være åpent. */
  medPapiret = false,
): Rutenett {
  const nett = nyttRutenett(boks, rute)
  /** Bygningene og murene for seg: en sti åpner ikke dem. */
  const harde: Rutenett = { ...nett, stengt: new Uint8Array(nett.stengt.length) }
  const { x, y } = kart
  const her = kart.objekter.filter((o) => møtes(o.boks, boks))
  const strek = (n: Rutenett, o: Hinderobjekt, verdi: 0 | 1) => {
    for (const [fra, antall] of o.ringer) tegnStrek(n, x, y, fra, antall, o.halv, verdi)
  }

  for (const o of her) if (o.slag === 'kant') strek(nett, o, 1)
  const lag = her
    .filter((o) => o.slag === 'flate' || o.slag === 'vei' || o.slag === 'bru' || (o.slag === 'bygning' && o.geometri === 3))
    .sort((a, b) => b.orden - a.orden)
  for (const o of lag) {
    if (o.slag === 'flate') tegnFlate(nett, x, y, o.ringer, 1, true)
    else if (o.slag === 'bygning') tegnFlate(harde, x, y, o.ringer, 1, true)
    else if (o.geometri === 3) {
      tegnFlate(nett, x, y, o.ringer, 0, false)
      if (o.slag === 'vei') tegnFlate(harde, x, y, o.ringer, 0, false)
    } else strek(nett, o, 0)
  }
  for (const o of her) {
    if (o.slag === 'mur') strek(harde, o, 1)
    else if (o.slag === 'bygning' && o.geometri === 1) {
      tegnFlekk(harde, { x: x[o.ringer[0]![0]]!, y: y[o.ringer[0]![0]]! }, o.halv, 1)
    }
  }
  const { stengt } = nett
  for (let i = 0; i < stengt.length; i++) if (harde.stengt[i]) stengt[i] = 1
  if (kart.dekning && !medPapiret) stengPapiret(nett, kart.dekning)

  for (const o of her) {
    if (o.slag === 'åpning') {
      if (o.geometri === 3) tegnFlate(nett, x, y, o.ringer, 0, false)
      else strek(nett, o, 0)
    } else if (o.slag === 'kryssing') {
      tegnFlekk(nett, { x: x[o.ringer[0]![0]]!, y: y[o.ringer[0]![0]]! }, o.halv, 0)
    }
  }

  const xy = (r: readonly Punkt[]) => [r.map((p) => p.x), r.map((p) => p.y)] as const
  for (const ringer of løype.flater) {
    const alle = ringer.flat()
    const deler: [number, number][] = []
    let n = 0
    for (const r of ringer) {
      deler.push([n, r.length])
      n += r.length
    }
    const [fx, fy] = xy(alle)
    tegnFlate(nett, fx, fy, deler, 1, true)
  }
  for (const g of løype.grenser) {
    const [gx, gy] = xy(g)
    tegnStrek(nett, gx, gy, 0, g.length, 0.1, 1)
  }
  for (const k of løype.kryssinger) {
    const v = (k.vinkel * Math.PI) / 180
    const [dx, dy] = [Math.cos(v) * KRYSSING_LENGDE, Math.sin(v) * KRYSSING_LENGDE]
    const { x: px, y: py } = k.punkt
    tegnStrek(nett, [px - dx, px, px + dx], [py - dy, py, py + dy], 0, 3, KRYSSING_HALV, 0)
  }
  for (const s of løype.seksjoner) {
    const [sx, sy] = xy(s)
    tegnStrek(nett, sx, sy, 0, s.length, KRYSSING_LENGDE, 0)
  }
  leggUnderganger(nett, kart, boks)
  return nett
}

/** Rutene i et vindu, med hvor langt en meter er i hver av dem (`UNDERLAG`). */
export interface Løpenett extends Rutenett {
  kost: Float32Array
}

/** Vinduet av hindre, med underlaget tegnet inn slik det ligger på kartet. */
export function medUnderlag(nett: Rutenett, kart: Hinderkart, boks: Boks): Løpenett {
  const kost = new Float32Array(nett.stengt.length).fill(UNDERLAG.hvitt)
  const { x, y } = kart
  const lag = { ...nett, stengt: kost }
  for (const o of kart.underlag) {
    if (!møtes(o.boks, boks)) continue
    const verdi = UNDERLAG[o.slag]
    if (o.geometri === 3) tegnFlate(lag, x, y, o.ringer, verdi, false)
    else for (const [fra, antall] of o.ringer) tegnStrek(lag, x, y, fra, antall, o.halv, verdi)
  }
  // Bruene og passasjene kartet ikke sier mer om, er det dekke på.
  for (const o of kart.objekter) {
    if ((o.slag !== 'bru' && o.slag !== 'åpning') || !møtes(o.boks, boks)) continue
    if (o.geometri === 3) tegnFlate(lag, x, y, o.ringer, UNDERLAG.hardt, false)
  }
  return { ...nett, kost }
}

function leggUnderganger(nett: Rutenett, kart: Hinderkart, boks: Boks): void {
  const hopp = new Map<number, Hopp[]>()
  const legg = (fra: number, h: Hopp) => {
    const her = hopp.get(fra)
    if (her) her.push(h)
    else hopp.set(fra, [h])
  }
  for (const u of kart.underganger) {
    if (!møtes(u.boks, boks)) continue
    for (const bane of u.baner) {
      const a = munning(nett, bane[0]!, bane[1]!)
      const b = munning(nett, bane[bane.length - 1]!, bane[bane.length - 2]!)
      if (a === null || b === null || (a < 0 && b < 0) || a === b) continue
      const via = bane.slice(1, -1)
      const hele = [a < 0 ? bane[0]! : midtAvRute(nett, a), ...via, b < 0 ? bane[bane.length - 1]! : midtAvRute(nett, b)]
      let lengde = 0
      for (let i = 1; i < hele.length; i++) lengde += Math.hypot(hele[i]!.x - hele[i - 1]!.x, hele[i]!.y - hele[i - 1]!.y)
      lengde /= nett.rute
      if (a >= 0) legg(a, { til: b, lengde, via })
      if (b >= 0) legg(b, { til: a, lengde, via: [...via].reverse() })
    }
  }
  if (hopp.size > 0) nett.hopp = hopp
}

/**
 * Ruta i munningen av en undergang: den første åpne utenfor portalmuren, eller
 * der streken slutter når det ikke er noen mur. -1 når den er utenfor vinduet,
 * og `null` når munningen er stengt.
 */
function munning(nett: Rutenett, ende: Punkt, innenfor: Punkt): number | null {
  const l = Math.hypot(ende.x - innenfor.x, ende.y - innenfor.y) || 1
  const [ux, uy] = [(ende.x - innenfor.x) / l, (ende.y - innenfor.y) / l]
  let valgt: number | null = null
  for (let t = 0; t <= PORTAL_MM; t += nett.rute / 2) {
    const i = ruteVed(nett, { x: ende.x + ux * t, y: ende.y + uy * t })
    if (i < 0) return valgt ?? -1
    if (!nett.stengt[i]) valgt ??= i
    else if (t <= MUNNING_MM) valgt = null
    else if (valgt !== null) break
  }
  return valgt
}

/** Stenger rutene som ligger på blankt papir utenfor kartet. */
function stengPapiret(nett: Rutenett, d: Kartdekning): void {
  const perRute = d.rute / nett.rute
  for (let y = 0; y < nett.høyde; y++) {
    const ky = nett.y0 + y * nett.rute
    for (let x = 0; x < nett.bredde; ) {
      const kx = nett.x0 + x * nett.rute
      // Til enden av den grove ruta om gangen.
      const inn = (kx - d.x0) / d.rute
      const til = Math.min(nett.bredde, x + Math.max(1, Math.ceil((Math.floor(inn) + 1 - inn) * perRute)))
      if (utenforKartet(d, kx, ky)) nett.stengt.fill(1, y * nett.bredde + x, y * nett.bredde + til)
      x = til
    }
  }
}

/**
 * Ruta man står i ved posten. Er posten tegnet midt på en mur eller en vegg,
 * er det den nærmeste åpne ruta, og helst på den sida postbeskrivelsen sier
 * (`side`, en retning i kartet). `innenfor` er hvor langt unna den kan ligge.
 */
export function standplass(nett: Rutenett, p: Punkt, side?: Punkt, innenfor = STANDPLASS_MM): number {
  const her = ruteVed(nett, p)
  if (her < 0) return -1
  if (!nett.stengt[her]) return her
  const r = Math.ceil(innenfor / nett.rute)
  const cx = her % nett.bredde
  const cy = (her - cx) / nett.bredde
  let best = -1
  let minst = Infinity
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx
      const y = cy + dy
      if (x < 0 || y < 0 || x >= nett.bredde || y >= nett.høyde) continue
      const i = y * nett.bredde + x
      if (nett.stengt[i]) continue
      const d = Math.hypot(dx, dy)
      if (d > r) continue
      // På feil side teller avstanden dobbelt og litt til, så riktig side vinner når den finnes.
      const feil = side && dx * side.x + dy * side.y <= 0 ? d + r : 0
      if (d + feil < minst) {
        minst = d + feil
        best = i
      }
    }
  }
  return best
}

export interface Lovligvei {
  /** Knekkpunktene mellom postene, i kartets millimeter. Tom når det går rett fram. */
  punkter: Punkt[]
  /** Lengden fra post til post. */
  mm: number
}

export interface Veiende {
  punkt: Punkt
  /** Sida av detaljen posten står på, som en retning i kartet (y oppover). */
  side?: Punkt
}

/**
 * Hvor langt vinduet kan vokse når det søkes mellom punktene, og om det blanke
 * papiret er åpent. Utenfor det som er tegnet, er det ikke noe kart å løpe på: et
 * gjerde som går helt ut til kanten, kan ikke rundes der. Står en av postene
 * utenfor det som er tegnet, er ikke kanten av kartet noe å holde seg innenfor.
 */
export function nettgrenser(kart: Hinderkart, punkter: readonly Punkt[]): { ytterst: Boks; medPapiret: boolean } {
  const b = boksRundt([punkter], RUTE_MM)
  return {
    ytterst: {
      minX: Math.min(kart.boks.minX, b.minX),
      minY: Math.min(kart.boks.minY, b.minY),
      maxX: Math.max(kart.boks.maxX, b.maxX),
      maxY: Math.max(kart.boks.maxY, b.maxY),
    },
    medPapiret: Boolean(kart.dekning && punkter.some((p) => utenforKartet(kart.dekning!, p.x, p.y))),
  }
}

/** Boksen rundt alle veier fra `a` til `b` som er høyst `lengst`: ellipsen med postene som brennpunkter. */
export function ellipseboks(a: Punkt, b: Punkt, lengst: number): Boks {
  const luft = Math.hypot(b.x - a.x, b.y - a.y)
  const l = Math.max(lengst, luft)
  const halvStor = l / 2
  const halvLiten = Math.sqrt(Math.max(0, l * l - luft * luft)) / 2
  const cos = luft > 0 ? (b.x - a.x) / luft : 1
  const sin = luft > 0 ? (b.y - a.y) / luft : 0
  const ex = Math.hypot(halvStor * cos, halvLiten * sin)
  const ey = Math.hypot(halvStor * sin, halvLiten * cos)
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  return { minX: mx - ex, minY: my - ey, maxX: mx + ex, maxY: my + ey }
}

/** En vei gjennom rutene som knekkpunktene mellom postene, og lengden fra post til post. */
export function veipunkter(nett: Rutenett, vei: readonly number[], a: Punkt, b: Punkt): Lovligvei {
  const punkter = vei.flatMap((i, k) => [
    ...(k > 0 ? (hoppMellom(nett, vei[k - 1]!, i)?.via ?? []) : []),
    midtAvRute(nett, i),
  ])
  // Enden av veien er midt i en rute; lengden måles til posten selv. Står posten
  // på et hinder, er plassen ved siden av den et punkt på veien.
  const inne = punkter.slice(1, -1)
  if (Math.hypot(punkter[0]!.x - a.x, punkter[0]!.y - a.y) > 0.15) inne.unshift(punkter[0]!)
  const sist = punkter[punkter.length - 1]!
  if (Math.hypot(sist.x - b.x, sist.y - b.y) > 0.15) inne.push(sist)
  const alle = [a, ...inne, b]
  let mm = 0
  for (let i = 1; i < alle.length; i++) mm += Math.hypot(alle[i]!.x - alle[i - 1]!.x, alle[i]!.y - alle[i - 1]!.y)
  return { punkter: inne, mm }
}

/** Ruta et vindu får: den vanlige, eller grovere når vinduet er stort. */
const ruteFor = (boks: Boks, maks = MAKS_RUTER) =>
  Math.max(RUTE_MM, Math.sqrt(((boks.maxX - boks.minX) * (boks.maxY - boks.minY)) / maks))

/**
 * Henter vinduene av ruter med underlag, og husker de `antall` siste: mens en
 * post dras, er det de samme vinduene om og om igjen, og å tegne kartet inn i
 * dem er det meste av arbeidet. Et vindu som huskes, er litt større enn det må
 * være, så posten kan flyttes.
 */
export function henterNett(antall = 0) {
  const husket: { kart: Hinderkart; boks: Boks; hindre: string; medPapiret: boolean; nett: Løpenett }[] = []
  return (kart: Hinderkart, boks: Boks, løype: Løypehindre, medPapiret: boolean): Løpenett => {
    const lag = (b: Boks) => medUnderlag(lagHindernett(kart, b, løype, ruteFor(b, MAKS_LØPERUTER), medPapiret), kart, b)
    if (antall === 0) return lag(boks)
    const hindre = JSON.stringify(løype)
    const i = husket.findIndex(
      (h) =>
        h.kart === kart &&
        h.hindre === hindre &&
        h.medPapiret === medPapiret &&
        // Et mye større vindu enn det trengs, har grovere ruter.
        h.nett.rute <= ruteFor(boks, MAKS_LØPERUTER) + 1e-9 &&
        rommer(h.boks, boks),
    )
    if (i >= 0) {
      const [h] = husket.splice(i, 1)
      husket.unshift(h!)
      return h!.nett
    }
    const luft = 4
    const rom = { minX: boks.minX - luft, minY: boks.minY - luft, maxX: boks.maxX + luft, maxY: boks.maxY + luft }
    const nett = lag(rom)
    husket.unshift({ kart, boks: rom, hindre, medPapiret, nett })
    husket.length = Math.min(husket.length, antall)
    return nett
  }
}

/** Henter ett vindu, brukt én gang. */
export type Netthenter = ReturnType<typeof henterNett>

/**
 * Korteste lovlige vei mellom to punkter, eller `null` når det ikke finnes
 * noen. Vinduet vokser til det rommer alle veier som kunne vært kortere enn den
 * som er funnet, så svaret ikke avhenger av hvor stort det var å begynne med.
 */
export function finnLovligVei(kart: Hinderkart, fra: Veiende, til: Veiende, løype: Løypehindre = INGEN_LØYPEHINDRE): Lovligvei | null {
  const a = fra.punkt
  const b = til.punkt
  const luft = Math.hypot(b.x - a.x, b.y - a.y)
  if (luft < 0.01) return { punkter: [], mm: 0 }
  const { ytterst, medPapiret } = nettgrenser(kart, [a, b])
  const klipp = (q: Boks): Boks => klippBoks(q, ytterst)
  const rundt = (margin: number): Boks => klipp(boksRundt([[a, b]], margin))
  let margin = Math.max(6, luft * 0.3)
  let boks = rundt(margin)
  for (let forsøk = 0; ; forsøk++) {
    const nett = lagHindernett(kart, boks, løype, ruteFor(boks), medPapiret)
    const s = standplass(nett, a, fra.side)
    const t = standplass(nett, b, til.side)
    const heltUte = rommer(boks, ytterst)
    if (s < 0 || t < 0) return null
    if (serRett(nett, s, t)) return { punkter: [], mm: luft }
    const svar = henger(nett, s, t)
    if (svar === 'innestengt') return null
    if (svar === 'kant') {
      if (heltUte || forsøk > 7) return null
      margin *= 2.5
      boks = rundt(margin)
      continue
    }
    const vei = finnVei(nett, s, t)
    if (!vei) return null
    const { punkter: inne, mm } = veipunkter(nett, vei, a, b)
    // Alle veier som er kortere, ligger inni ellipsen.
    const ellipse = klipp(ellipseboks(a, b, Math.max(mm, veilengde(nett, vei) * nett.rute)))
    if (rommer(boks, ellipse) || forsøk > 7) {
      return { punkter: inne.map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 })), mm }
    }
    boks = klipp({
      minX: Math.min(boks.minX, ellipse.minX),
      minY: Math.min(boks.minY, ellipse.minY),
      maxX: Math.max(boks.maxX, ellipse.maxX),
      maxY: Math.max(boks.maxY, ellipse.maxY),
    })
  }
}
