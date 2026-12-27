/**
 * Tegner et OCAD-kart slik symbolene i fila beskriver det.
 *
 * Skjermkartet oversetter symbolene til MapLibre-lag, og det oversetter bort
 * det meste som gjør et orienteringskart lesbart på papir: taggene på en
 * skrent, prikkene i en vegetasjonsgrense, streker som går opp i lengden på
 * stien. Her leses symboldefinisjonen direkte — strekmønster, symboler langs
 * linja, dobbeltlinjer, skravur og mønster i flater — og resultatet legges i en
 * tegneliste i kart-millimeter.
 *
 * Alle mål i fila er hundredels millimeter, og vinkler er tidels grader mot
 * klokka. De regnes om ved inngangen, så resten av koden er i millimeter og
 * radianer.
 */
import { tekstvinkel } from './dreining'
import type { OcadKoordinat } from '../kartsymboler'
import type { Bane, Polylinje } from './bane'
import {
  FLYTT,
  HJØRNE,
  hovedretning,
  LINJE,
  LUKK,
  KURVE,
  UTEN_HØYRE,
  UTEN_VENSTRE,
  forskyv,
  innenfor,
  ocadBane,
  ocadPolylinjer,
  omriss,
  polylinje,
  punktVed,
  rutestøy,
  sirkel,
  utdrag,
} from './bane'
import { linjestreker, mønstermål, strekmønster } from './strekmonster'
import type { Farge, Fyll, Strek } from './tegneliste'
import { skalTegneSymbol, skjulerNordlinjer, type Kartfilter } from './kartfilter'
import { cmykTilCss, erNordlinje, finnNordlinjegitter, type Nordlinjegitter } from '../nordlinjer'
import type { Punkt } from '../types'
import { justertCmyk, type Fargejustering, type Kartfarge } from '../fargejustering'
import { iKopiene, medSymboljustering, overtrykksfarge, type Symboljustering } from './symboljustering'
import { nordlinjeCss, nordlinjefarge, type Nordlinjefarge } from './nordlinjevalg'
import { linjebredde, smalhetFor, tekstbredde, type Tekstrom } from './tekstbredde'
import {
  ENDE_BUTT,
  ENDE_RUND,
  HJØRNE_GJÆRET,
  HJØRNE_RUNDT,
  HJØRNE_SKÅRET,
  Samler,
  Tegneliste,
  klippTil,
} from './tegneliste'

// --- OCAD-fila slik ocad2geojson leser den ----------------------------------
//
// Bibliotekets egne typer dekker ikke feltene vi trenger, så de står her, løst
// og med bare det som brukes.

export interface OcadElement {
  /** 1 linje, 2 flate, 3 sirkel, 4 fylt prikk. */
  type: number
  flags: number
  color: number
  lineWidth: number
  diameter: number
  coords: OcadKoordinat[]
}

interface OcadDobbeltlinje {
  dblMode: number
  dblFlags: number
  dblFillColor: number
  dblLeftColor: number
  dblRightColor: number
  dblWidth: number
  dblLeftWidth: number
  dblRightWidth: number
  dblLength: number
  dblGap: number
}

export interface OcadSymbol {
  /** 1 punkt, 2 linje, 3 flate, 4 tekst. */
  type: number
  symNum: number
  number: string
  description: string
  status: number
  /** Bit 0: symbolet kan dreies («Rotatable»). Uten står det mot nord. */
  flags?: number
  elements?: OcadElement[]

  // Linje
  lineColor?: number
  lineWidth?: number
  lineStyle?: number
  distFromStart?: number
  distToEnd?: number
  mainLength?: number
  endLength?: number
  mainGap?: number
  secGap?: number
  endGap?: number
  minSym?: number
  nPrimSym?: number
  primSymDist?: number
  doubleLine?: OcadDobbeltlinje
  decrease?: {
    /** 0 av, 1 avtar mot slutten, 2 avtar mot begge ender. */
    decMode: number
    /** Størrelsen på det minste symbolet, i prosent. `decLast` i OCAD 9 og 10. */
    decSymbolSize?: number
    decLast?: number
    decSymbolDistance?: boolean
    decSymbolWidth?: boolean
  }
  frColor?: number
  frWidth?: number
  frStyle?: number
  primSymElements?: OcadElement[]
  secSymElements?: OcadElement[]
  cornerSymElements?: OcadElement[]
  startSymElements?: OcadElement[]
  endSymElements?: OcadElement[]
  /**
   * Appens eget, ikke fra fila: symbolene langs linja står vinkelrett på
   * hovedretningen (`hovedretning` i bane.ts), ikke på stykket de står på,
   * der linja svinger bort fra dem.
   * Satt av `taggerEtterHovedretning` i symboljusteringen.
   */
  etterHovedretning?: boolean

  // Flate
  borderSym?: number
  fillColor?: number
  hatchMode?: number
  hatchColor?: number
  hatchLineWidth?: number
  hatchDist?: number
  hatchAngle1?: number
  hatchAngle2?: number
  fillOn?: boolean
  borderOn?: boolean
  structMode?: number
  structDraw?: number
  structWidth?: number
  structHeight?: number
  structAngle?: number
  structIrregularVarX?: number
  structIrregularVarY?: number

  // Tekst
  fontName?: string
  fontColor?: number
  fontSize?: number
  weight?: number
  italic?: boolean
  alignment?: number
  lineSpace?: number
  /** Luft mellom bokstavene, i prosent av et mellomrom. */
  charSpace?: number
  /** Bredden på et mellomrom, i prosent av det vanlige (100). */
  wordSpace?: number
  /** Luft etter hvert avsnitt, i hundredels millimeter (kan være negativ). */
  paraSpace?: number
  /** Innrykk for første linje i avsnittet og for de andre, i hundredels millimeter. */
  indentFirst?: number
  indentOther?: number
  /** Tabulatorene, i hundredels millimeter fra venstre kant; de `nTabs` første gjelder. */
  nTabs?: number
  tabs?: number[]
}

export interface OcadObjekt {
  /** 1 punkt, 2 linje, 3 flate, 4–6 tekst, 7 rektangel. */
  objType: number
  sym: number
  ang: number
  col?: number
  lineWidth?: number
  text?: string
  /** Teksten med mellomrom, tabulatorer og linjeskift i endene (`rettTekster`). */
  helTekst?: string
  coordinates: OcadKoordinat[]
  objIndex?: { status?: number; _index?: number }
}

export interface OcadKart {
  objects: OcadObjekt[]
  symbols: OcadSymbol[]
  colors: ({ number: number; name: string; cmyk: number[]; renderOrder: number } | undefined)[]
  /**
   * Parameterstrengene, etter type. Fargetabellen er type 9, én streng per
   * farge i tabellens rekkefølge, så `renderOrder` peker rett inn i den.
   * ocad2geojson tar med seg bare navn og CMYK videre til `colors`; resten,
   * som overtrykket, må leses herfra.
   */
  parameterStrings?: { 9?: ({ o?: string } | undefined)[] }
}

export interface Karttegning {
  liste: Tegneliste
  farger: Farge[]
  /**
   * Det som finnes i kartet, men ikke ble tegnet riktig — én linje per sak.
   * Et trykt kart der noe mangler uten at noen har fått vite det, er verre enn
   * en feilmelding.
   */
  advarsler: string[]
  /** Utstrekningen av det som ble tegnet, i kart-millimeter. */
  utstrekning: { minX: number; minY: number; maxX: number; maxY: number }
}

interface Kontekst {
  liste: Tegneliste
  punktSamler: Samler
  symboler: Map<number, OcadSymbol>
  farger: Set<number>
  advarsler: Set<string>
  /** Se `tekstdreining` i valgene. */
  tekstdreining: number
  /** Se `symboldreining` i valgene. */
  symboldreining: number
  /** Andelen av linjebredden et linjesymbol tegnes med, se `strektynning.ts`. */
  strekandel: (s: OcadSymbol) => number
}

const elementBaneCache = new WeakMap<OcadElement, Bane>()
const symbolRadiusCache = new WeakMap<OcadElement[], number>()

function elementBane(e: OcadElement): Bane {
  let b = elementBaneCache.get(e)
  if (!b) {
    b = ocadBane(e.coords, e.type === 2)
    elementBaneCache.set(e, b)
  }
  return b
}

function cachedSymbolradius(elementer: OcadElement[]): number {
  let r = symbolRadiusCache.get(elementer)
  if (r === undefined) {
    r = symbolradius(elementer)
    symbolRadiusCache.set(elementer, r)
  }
  return r
}

/** Feltet `o` i fargestrengen: 1 er overtrykk, 0 eller ingenting er utsparing. */
const overtrykk = (streng: { o?: string } | undefined) => Number(streng?.o) === 1

const mm = (v: number | undefined) => (v ?? 0) / 100
const rad = (tidelsGrader: number | undefined) => (((tidelsGrader ?? 0) / 10) * Math.PI) / 180

/** Kartets fargetabell, i tabellens rekkefølge, med CMYK i prosent som i OCAD. */
export function kartfarger(kart: OcadKart): Kartfarge[] {
  const ut: Kartfarge[] = []
  for (const f of kart.colors) {
    if (!f) continue
    ut.push({
      nummer: f.number,
      navn: f.name,
      cmyk: [0, 1, 2, 3].map((i) => f.cmyk[i] ?? 0) as Kartfarge['cmyk'],
      orden: f.renderOrder,
    })
  }
  return ut.sort((a, b) => a.orden - b.orden)
}

/**
 * Fargene med brukerens justering lagt på, se lib/fargejustering.ts. Bare
 * sammensetningen endres; rekkefølgen og overtrykket er kartfilas. Gir samme
 * liste tilbake når ingenting er justert.
 */
export function medFargejustering(farger: Farge[], justering: Fargejustering | undefined): Farge[] {
  if (!justering || Object.keys(justering).length === 0) return farger
  return farger.map((f) => {
    const e = justering[String(f.kilde ?? f.nummer)]
    if (!e) return f
    const cmyk = justertCmyk(
      f.cmyk.map((v) => v * 100) as Farge['cmyk'],
      e,
    ).map((v) => v / 100) as Farge['cmyk']
    return { ...f, cmyk }
  })
}

/** Tegner hele kartet. `utsnitt` hopper over objekter som ligger helt utenfor. */
export function tegnOcad(
  kart: OcadKart,
  utsnitt?: { minX: number; minY: number; maxX: number; maxY: number },
  valg: {
    strekandel?: (s: OcadSymbol) => number
    fargejustering?: Fargejustering
    /**
     * Arbeidsområdet (`StoredEvent.kartkropp`), i kart-millimeter: kartet
     * utenfor tegnes ikke, og det som stikker ut over kanten, klippes bort.
     */
    kropp?: { minX: number; minY: number; maxX: number; maxY: number } | null
    /** Symbolgruppene som ikke tegnes, se kartfilter.ts. */
    filter?: Kartfilter
    /** Strekbredder, tagger og overtrykk på enkelte symboler, se symboljustering.ts. */
    symboler?: Symboljustering
    /** Fargen nordlinjene trykkes i, se nordlinjevalg.ts. */
    nordlinjefarge?: Nordlinjefarge
    /**
     * Kartets egne nordlinjer tegnes ikke, men rutenettet leses som ellers,
     * så utskriften kan tegne nye (misvisningen, se lib/misvisning.ts).
     */
    utenEgneNordlinjer?: boolean
    /**
     * Tekst som står vannrett i kartet, dreies så mye (radianer mot klokka),
     * så den står vannrett på et ark der kartet er dreid for misvisningen,
     * se `tekstvinkel` i dreining.ts.
     */
    tekstdreining?: number
    /**
     * Symboler som står mot nord — punktsymboler og flatemønstre som ikke
     * kan dreies («Rotatable» av), eller som kan, men ikke har fått noen
     * vinkel — dreies så mye (radianer mot klokka), så
     * de står mot nord på et ark der kartet er dreid for misvisningen.
     */
    symboldreining?: number
    /**
     * Merker formene med nøkkelen til objektet (`objIndex._index`), så ett
     * objekt kan byttes ut i kartredigereren uten at resten tegnes på nytt.
     */
    medObjekter?: boolean
  } = {},
): Karttegning {
  const farger: Farge[] = []
  const fargestrenger = kart.parameterStrings?.[9] ?? []
  for (const f of kart.colors) {
    if (!f) continue
    farger.push({
      nummer: f.number,
      navn: f.name,
      cmyk: [0, 1, 2, 3].map((i) => (f.cmyk[i] ?? 0) / 100) as Farge['cmyk'],
      orden: f.renderOrder,
      // Overtrykk i fargetabellen: fargen trykkes oppå det som er under,
      // framfor å spare det ut. Typisk for svart, så en sti over gult synes
      // som svart på gult og ikke får en hvit kant der platene ikke treffer.
      ...(overtrykk(fargestrenger[f.renderOrder]) ? { blandes: true } : {}),
    })
  }

  // Symbolene slik utskriften vil ha dem. Et symbol med overtrykk tegnes i
  // en kopi av fargen sin som blandes, rett over originalen.
  const justert = medSymboljustering(
    kart.symbols,
    valg.symboler,
    new Set(farger.filter((f) => f.blandes).map((f) => f.nummer)),
  )
  for (const f of [...farger]) {
    if (!justert.kopier.has(f.nummer)) continue
    farger.push({ ...f, nummer: overtrykksfarge(f.nummer), orden: f.orden - 0.25, blandes: true, kilde: f.nummer })
  }
  let symbolene = justert.symboler

  // Nordlinjene i en annen farge: symbolet tegnes i den, så kuttene
  // karttegneren har gjort, blir stående.
  let nordlinjegitter = skjulerNordlinjer(valg.filter) ? null : ocadNordlinjegitter(kart)
  if (valg.nordlinjefarge) {
    const nå =
      nordlinjegitter?.farge ??
      kart.symbols.find((s) => erNordlinje(s.number ?? '', s.description ?? ''))?.lineColor ??
      -1
    const { nummer, ny } = nordlinjefarge(farger, valg.nordlinjefarge, nå)
    if (ny) farger.push(ny)
    symbolene = symbolene.map((s) =>
      erNordlinje(s.number ?? '', s.description ?? '') ? iKopiene(s, () => nummer) : s,
    )
    if (nordlinjegitter) nordlinjegitter = { ...nordlinjegitter, farge: nummer, css: nordlinjeCss(valg.nordlinjefarge) }
  }

  const strekandelPerSym = new Map<number, number>()
  const råStrekandel = valg.strekandel
  if (råStrekandel) {
    for (const s of symbolene) {
      if (s.type === 2) strekandelPerSym.set(s.symNum, råStrekandel(s))
    }
  }
  const k: Kontekst = {
    liste: new Tegneliste(),
    punktSamler: new Samler(),
    symboler: new Map(symbolene.map((s) => [s.symNum, s])),
    farger: new Set(farger.map((f) => f.nummer)),
    advarsler: new Set(),
    strekandel: råStrekandel ? (s) => strekandelPerSym.get(s.symNum) ?? 1 : () => 1,
    tekstdreining: valg.tekstdreining ?? 0,
    symboldreining: valg.symboldreining ?? 0,
  }

  const skjulte = new Set<number>()
  if (valg.filter && valg.filter.skjul.length > 0) {
    for (const s of kart.symbols) {
      if (!skalTegneSymbol(s.number, s.description, valg.filter)) skjulte.add(s.symNum)
    }
  }
  // Kartets egne nordlinjer teller med i hvor kartet er, men tegnes ikke.
  const egneNordlinjer = new Set<number>()
  if (valg.utenEgneNordlinjer) {
    for (const s of kart.symbols) if (erNordlinje(s.number ?? '', s.description ?? '')) egneNordlinjer.add(s.symNum)
  }

  const kropp = valg.kropp ?? undefined
  const bokser = boksCache(kart)
  const u = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (let i = 0; i < kart.objects.length; i++) {
    const objekt = kart.objects[i]!
    if (skjulte.has(objekt.sym)) continue
    // Status 1 er et vanlig objekt. Resten er slettet eller skjult.
    if (objekt.objIndex?.status !== undefined && objekt.objIndex.status !== 1) continue
    const off = i * 4
    const minX = bokser[off]!
    if (!Number.isFinite(minX)) continue
    const minY = bokser[off + 1]!
    const maxX = bokser[off + 2]!
    const maxY = bokser[off + 3]!
    if (utenfor(utsnitt, minX, minY, maxX, maxY) || utenfor(kropp, minX, minY, maxX, maxY)) continue
    if (minX < u.minX) u.minX = minX
    if (minY < u.minY) u.minY = minY
    if (maxX > u.maxX) u.maxX = maxX
    if (maxY > u.maxY) u.maxY = maxY
    if (egneNordlinjer.has(objekt.sym)) continue
    if (valg.medObjekter) k.liste.objekt = objekt.objIndex?._index
    tegnObjekt(k, objekt)
    if (valg.medObjekter) {
      // Punktsymbolene samles ellers på tvers av objektene.
      tøm(k, k.punktSamler)
      k.punktSamler = new Samler()
    }
  }

  tøm(k, k.punktSamler)
  if (kropp) {
    klippTil(k.liste, kropp)
    u.minX = Math.max(u.minX, kropp.minX)
    u.minY = Math.max(u.minY, kropp.minY)
    u.maxX = Math.min(u.maxX, kropp.maxX)
    u.maxY = Math.min(u.maxY, kropp.maxY)
  }
  // Uten nordlinjer i kartet skal de heller ikke tegnes inn i hvite felt.
  k.liste.nordlinjegitter = nordlinjegitter
  return {
    liste: k.liste,
    farger: medFargejustering(farger, valg.fargejustering),
    advarsler: [...k.advarsler],
    utstrekning: u,
  }
}

const gitterLager = new WeakMap<OcadKart, Nordlinjegitter | null>()

/**
 * Nordlinjene i kartet som rutenett, målt på alle nordlinjene i fila (ikke
 * bare de i utsnittet), se lib/nordlinjer.ts.
 */
export function ocadNordlinjegitter(kart: OcadKart): Nordlinjegitter | null {
  if (gitterLager.has(kart)) return gitterLager.get(kart)!
  const symboler = new Map<number, OcadSymbol>()
  const flatesymboler = new Map<number, OcadSymbol>()
  for (const s of kart.symbols) {
    if (!erNordlinje(s.number ?? '', s.description ?? '')) continue
    if (s.type === 2) symboler.set(s.symNum, s)
    else if (s.type === 3 && (s.hatchMode ?? 0) > 0 && mm(s.hatchDist) > 0) flatesymboler.set(s.symNum, s)
  }
  let gitter: Nordlinjegitter | null = null
  if (symboler.size > 0) {
    const linjer: Punkt[][] = []
    // Symbolet med flest linjer bestemmer farge og tykkelse.
    const antall = new Map<number, number>()
    for (const o of kart.objects) {
      if (o.objType !== 2 || (o.objIndex?.status !== undefined && o.objIndex.status !== 1)) continue
      if (!symboler.has(o.sym)) continue
      linjer.push(o.coordinates.map((c) => ({ x: c[0]! / 100, y: c[1]! / 100 })))
      antall.set(o.sym, (antall.get(o.sym) ?? 0) + 1)
    }
    const flest = [...antall].sort((a, b) => b[1] - a[1])[0]
    const s = flest ? symboler.get(flest[0]) : undefined
    if (s) {
      const farge = kart.colors[s.lineColor ?? -1]
      gitter = finnNordlinjegitter(linjer, {
        bredde: s.lineWidth ? s.lineWidth / 100 : 0.18,
        farge: s.lineColor ?? 0,
        css: cmykTilCss((farge?.cmyk ?? [0, 0, 0, 100]).map((v) => v / 100)),
      })
    }
  }
  // Uten linjer kan nordlinjene være tegnet som skravur i en flate
  // (601.2 «nordlinjer, rastret»). Skravuren går fra origo, som i `skravur`.
  if (!gitter && flatesymboler.size > 0) {
    const o = kart.objects.find(
      (o) => o.objType === 3 && flatesymboler.has(o.sym) && (o.objIndex?.status === undefined || o.objIndex.status === 1),
    )
    const s = o ? flatesymboler.get(o.sym)! : undefined
    if (o && s) {
      const v = rad(s.hatchAngle1) + rad(o.ang)
      let retning = { x: Math.cos(v), y: Math.sin(v) }
      if (retning.y < 0 || (retning.y === 0 && retning.x < 0)) retning = { x: -retning.x, y: -retning.y }
      const farge = kart.colors[s.hatchColor ?? -1]
      gitter = {
        retning,
        avstand: mm(s.hatchDist),
        fase: 0,
        bredde: mm(s.hatchLineWidth) || 0.18,
        farge: s.hatchColor ?? 0,
        css: cmykTilCss((farge?.cmyk ?? [0, 0, 0, 100]).map((x) => x / 100)),
      }
    }
  }
  gitterLager.set(kart, gitter)
  return gitter
}

/** Om en objektboks ligger helt utenfor `boks`, med `UTENFOR_MARG` i slingringsmonn. */
function utenfor(
  boks: { minX: number; minY: number; maxX: number; maxY: number } | undefined,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): boolean {
  return (
    !!boks &&
    (maxX < boks.minX - UTENFOR_MARG ||
      minX > boks.maxX + UTENFOR_MARG ||
      maxY < boks.minY - UTENFOR_MARG ||
      minY > boks.maxY + UTENFOR_MARG)
  )
}

/**
 * Hvor langt utenfor utsnittet et objekt kan ligge og likevel tegnes. Boksen
 * måles på punktene, men symbolet stikker utenfor dem: en bred vei, et
 * punktsymbol, en tekst.
 */
const UTENFOR_MARG = 10

/**
 * Cacher omsluttende boks per objekt i en flat Float32Array per kart.
 * Ved gjentatte forhåndsvisninger eller flersiders PDF-eksport slipper vi å
 * gå gjennom hundretusener av koordinater for hver side.
 */
const boksLager = new WeakMap<OcadKart, Float32Array>()

function boksCache(kart: OcadKart): Float32Array {
  const eksisterende = boksLager.get(kart)
  if (eksisterende && eksisterende.length === kart.objects.length * 4) return eksisterende
  const ut = new Float32Array(kart.objects.length * 4)
  for (let i = 0; i < kart.objects.length; i++) {
    const coords = kart.objects[i]!.coordinates
    const off = i * 4
    if (coords.length === 0) {
      ut[off] = NaN
      continue
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const c of coords) {
      const x = c[0]!
      const y = c[1]!
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
    ut[off] = minX / 100
    ut[off + 1] = minY / 100
    ut[off + 2] = maxX / 100
    ut[off + 3] = maxY / 100
  }
  boksLager.set(kart, ut)
  return ut
}

function tegnObjekt(k: Kontekst, o: OcadObjekt): void {
  // Negative symbolnummer er objekter uten symbol: OCAD har tegnet dem med
  // en farge og en strekbredde som står på objektet selv.
  if (o.sym < 0) {
    if (o.col === undefined || !k.farger.has(o.col)) return
    if (o.objType === 2) {
      k.liste.strek(o.col, ocadBane(o.coordinates), mm(o.lineWidth), ENDE_BUTT, HJØRNE_SKÅRET)
    } else if (o.objType === 3) {
      k.liste.fyll(o.col, ocadBane(o.coordinates, true), true)
    }
    return
  }

  const s = k.symboler.get(o.sym)
  if (!s) {
    k.advarsler.add(`Objekter med symbol ${o.sym}, som ikke finnes i symboltabellen, er ikke tegnet`)
    return
  }
  // Bit 2 i status er «skjult»: løypeleggeren har slått symbolet av.
  if (s.status & 2) return

  switch (o.objType) {
    case 1:
      if (s.type !== 1) return
      {
        const c = o.coordinates[0]!
        tegnElementer(k, k.punktSamler, s.elements ?? [], c[0]! / 100, c[1]! / 100, rad(o.ang) + motNord(k, s, o))
      }
      return
    case 2:
      if (s.type !== 2) return
      tegnLinje(k, s, o.coordinates, false)
      return
    case 3:
      if (s.type !== 3) return
      tegnFlate(k, s, o)
      return
    case 4:
    case 5:
      if (s.type !== 4) return
      tegnTekst(k, s, o)
      return
    case 6:
      k.advarsler.add(`Tekst langs linje (symbol ${s.number}) er ikke tegnet`)
      return
    case 7:
      k.advarsler.add(`Rektangelobjekter (symbol ${s.number}) er ikke tegnet`)
      return
  }
}

/** Legger det samleren har fått, rett i tegnelista. */
function tøm(k: Kontekst, samler: Samler): void {
  for (const [farge, biter] of samler.perFarge()) {
    for (const b of biter) {
      if (b.t === 'strek') k.liste.strek(farge, b.bane, b.bredde, b.ende, b.hjørne)
      else k.liste.fyll(farge, b.bane, b.jevnOdde)
    }
  }
}

// --- Symbolelementer --------------------------------------------------------

/**
 * Siden symbolene langs en linje står på, i symbolets rom: fortegnet til
 * punktet lengst fra linja (positiv y er venstre), eller 0 når de står likt
 * på begge sider. Til `hovedretning`.
 */
function taggside(elementer: OcadElement[]): number {
  let lengst = 0
  for (const e of elementer) for (const c of e.coords) if (Math.abs(c[1]!) > Math.abs(lengst)) lengst = c[1]!
  return Math.sign(lengst)
}

/**
 * Tegner elementene i et symbol — et punktsymbol, eller et av symbolene langs
 * en linje eller i et flatemønster — på et sted og i en retning.
 *
 * Elementene er tegnet rundt origo med x-aksen som «framover». Langs en linje
 * er framover linjas retning, så en tagg tegnet nedover i symbolet peker til
 * høyre for linja.
 */
function tegnElementer(
  k: Kontekst,
  samler: Samler,
  elementer: OcadElement[],
  x: number,
  y: number,
  vinkel: number,
  /** Forminsking av symbolet, og om strekbredden skal følge med. */
  skala = 1,
  skalerBredde = false,
): void {
  // Skalaen ligger i dreiningen, så alle punktene i symbolet følger med.
  const cos = Math.cos(vinkel) * skala
  const sin = Math.sin(vinkel) * skala
  const mm = (v: number | undefined) => ((v ?? 0) / 100) * skala
  const strekbredde = (v: number | undefined) => ((v ?? 0) / 100) * (skalerBredde ? skala : 1)

  for (const e of elementer) {
    if (!k.farger.has(e.color)) continue
    if (e.type === 3 || e.type === 4) {
      const c = e.coords[0] ?? [0, 0]
      const cx = x + (c[0]! * cos - c[1]! * sin) / 100
      const cy = y + (c[0]! * sin + c[1]! * cos) / 100
      if (e.type === 4) {
        sirkel(cx, cy, mm(e.diameter) / 2, samler.fyll(e.color))
      } else {
        // Diameteren er ytterkanten av ringen; streken ligger innenfor den.
        const bredde = strekbredde(e.lineWidth)
        const r = mm(e.diameter) / 2 - bredde / 2
        if (r > 0 && bredde > 0) {
          sirkel(cx, cy, r, samler.strek(e.color, bredde, ENDE_BUTT, HJØRNE_GJÆRET))
        }
      }
      continue
    }

    const lokal = elementBane(e)
    const mål =
      e.type === 2
        ? samler.fyll(e.color)
        : // Flagget er stilen: 1 er runde ender og hjørner, 4 butte ender med
          // gjærede hjørner, og 0 butte ender med skårne.
          e.flags === 1
          ? samler.strek(e.color, strekbredde(e.lineWidth), ENDE_RUND, HJØRNE_RUNDT)
          : samler.strek(
              e.color,
              strekbredde(e.lineWidth),
              ENDE_BUTT,
              e.flags === 4 ? HJØRNE_GJÆRET : HJØRNE_SKÅRET,
            )
    if (e.type !== 2 && strekbredde(e.lineWidth) <= 0) continue
    flyttBane(lokal, x, y, cos, sin, mål)
  }
}

/** Dreier og flytter en bane, og legger den til en annen. */
function flyttBane(
  bane: Bane,
  x: number,
  y: number,
  cos: number,
  sin: number,
  ut: Bane,
): void {
  let i = 0
  while (i < bane.length) {
    const op = bane[i++]!
    ut.push(op)
    const par = op === KURVE ? 3 : op === LUKK ? 0 : 1
    for (let j = 0; j < par; j++) {
      const px = bane[i++]!
      const py = bane[i++]!
      ut.push(x + px * cos - py * sin, y + px * sin + py * cos)
    }
  }
}

/** Hvor langt fra origo elementene i et symbol rekker, i millimeter. */
function symbolradius(elementer: OcadElement[]): number {
  let r = 0
  for (const e of elementer) {
    const tillegg = mm(e.diameter) / 2 + mm(e.lineWidth) / 2
    if (e.coords.length === 0) r = Math.max(r, tillegg)
    for (const c of e.coords) r = Math.max(r, Math.hypot(c[0]!, c[1]!) / 100 + tillegg)
  }
  return r
}

// --- Linjer -----------------------------------------------------------------

/**
 * Avslutning og hjørner for OCADs linjestiler. Stil 2, 3 og 6 er spisse
 * ender; spissen lages for seg, og resten av streken er butt.
 */
function linjestil(stil: number | undefined): { ende: number; hjørne: number } {
  switch (stil) {
    case 1:
      return { ende: ENDE_RUND, hjørne: HJØRNE_RUNDT }
    case 3:
      return { ende: ENDE_BUTT, hjørne: HJØRNE_RUNDT }
    case 4:
    case 6:
      return { ende: ENDE_BUTT, hjørne: HJØRNE_GJÆRET }
    default:
      return { ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET }
  }
}

function tegnLinje(
  k: Kontekst,
  s: OcadSymbol,
  coords: OcadKoordinat[],
  lukket: boolean,
): void {
  const stil = linjestil(s.lineStyle)
  const bredde = mm(s.lineWidth) * k.strekandel(s)
  const harFarge = k.farger.has(s.lineColor ?? -1)

  // Rammelinja: en heltrukken strek under hovedlinja, oftest bredere og i en
  // farge lenger ned i tabellen.
  if (mm(s.frWidth) > 0 && k.farger.has(s.frColor ?? -1)) {
    const fr = linjestil(s.frStyle)
    k.liste.strek(s.frColor!, ocadBane(coords, lukket), mm(s.frWidth), fr.ende, fr.hjørne)
  }

  const mål = mønstermål(s)
  const dbl = s.doubleLine
  const harDobbel = !!dbl && dbl.dblMode > 0
  const hoved = s.primSymElements ?? []
  const sekundær = s.secSymElements ?? []
  const hjørne = s.cornerSymElements ?? []
  const start = s.startSymElements ?? []
  const slutt = s.endSymElements ?? []
  const spiss =
    (s.lineStyle === 2 || s.lineStyle === 3 || s.lineStyle === 6) &&
    (mm(s.distFromStart) > 0 || mm(s.distToEnd) > 0)

  // Symbolene langs linja kan avta i størrelse, mot slutten eller mot begge
  // ender, ned til en andel av full størrelse.
  const avta = s.decrease && s.decrease.decMode !== 0 ? s.decrease : null
  const minste = avta
    ? Math.min(1, Math.max(0, (avta.decSymbolSize ?? avta.decLast ?? 100) / 100))
    : 1
  /** Størrelsen på et symbol som står andelen t ut langs linja. */
  const symbolskala = (t: number): number => {
    if (!avta) return 1
    const utover = avta.decMode === 2 ? Math.abs(2 * t - 1) : t
    return 1 - (1 - minste) * Math.min(1, Math.max(0, utover))
  }
  if (avta?.decSymbolDistance) {
    k.advarsler.add(
      `Symbol ${s.number}: avstanden mellom symbolene langs linja skal avta mot enden, men er holdt jevn`,
    )
  }

  // Det aller meste av et kart er høydekurver: en hel strek uten noe langs
  // seg. De trenger ingen oppmåling, og går rett ut med kurvene i behold.
  const enkel =
    mål.hoved <= 0 &&
    !harDobbel &&
    !spiss &&
    hjørne.length + start.length + slutt.length === 0
  if (enkel) {
    if (bredde > 0 && harFarge) {
      k.liste.strek(s.lineColor!, ocadBane(coords, lukket), bredde, stil.ende, stil.hjørne)
    }
    return
  }

  const samler = new Samler()
  let altHelt = true
  const stiplet: Bane = []

  for (const p of ocadPolylinjer(coords, lukket)) {
    const total = p.s[p.s.length - 1]!
    if (total <= 0) continue

    if (harDobbel) tegnDobbeltlinje(k, dbl!, p)

    // Mønsteret legges ut for seg mellom hvert hjørne- og strekpunkt.
    const { helt, streker, seksjoner } = linjestreker(p, mål)
    for (const { fra, mønster: m } of seksjoner) {
      for (const pos of m.hovedsymboler) {
        // Flere symboler på samme sted står side om side langs linja.
        const antall = Math.max(1, s.nPrimSym ?? 1)
        const avstand = mm(s.primSymDist)
        for (let j = 0; j < antall; j++) {
          const lengde = fra + pos + (j - (antall - 1) / 2) * avstand
          const sted = punktVed(p, lengde)
          const vinkel = s.etterHovedretning ? hovedretning(p, lengde, taggside(hoved)) : sted.vinkel
          tegnElementer(
            k, samler, hoved, sted.x, sted.y, vinkel,
            symbolskala(lengde / total), !!avta?.decSymbolWidth,
          )
        }
      }
      if (sekundær.length > 0 && mål.sekundært > 0) {
        for (const pos of m.sekundærsymboler) {
          const sted = punktVed(p, fra + pos)
          const vinkel = s.etterHovedretning ? hovedretning(p, fra + pos, taggside(sekundær)) : sted.vinkel
          tegnElementer(k, samler, sekundær, sted.x, sted.y, vinkel)
        }
      }
    }

    if (bredde > 0 && harFarge) {
      if (spiss) {
        for (const [a, b] of streker) {
          const bit: Bane = []
          utdrag(p, a, b, bit)
          k.liste.fyll(
            s.lineColor!,
            spissBane(banepunkter(bit), bredde, a === 0 ? mm(s.distFromStart) : 0, b === total ? mm(s.distToEnd) : 0),
          )
        }
        altHelt = false
      } else if (!helt) {
        altHelt = false
        for (const [a, b] of streker) utdrag(p, a, b, stiplet)
      }
    }

    if (hjørne.length > 0) {
      for (let i = 1; i < p.x.length - 1; i++) {
        if (!(p.flagg[i]! & HJØRNE)) continue
        // Symbolet står i halveringslinja mellom retningene inn og ut.
        const inn = Math.atan2(p.y[i]! - p.y[i - 1]!, p.x[i]! - p.x[i - 1]!)
        const ut = Math.atan2(p.y[i + 1]! - p.y[i]!, p.x[i + 1]! - p.x[i]!)
        const vinkel = Math.atan2(Math.sin(inn) + Math.sin(ut), Math.cos(inn) + Math.cos(ut))
        tegnElementer(k, samler, hjørne, p.x[i]!, p.y[i]!, vinkel)
      }
    }
    if (start.length > 0) {
      const sted = punktVed(p, 0)
      tegnElementer(k, samler, start, sted.x, sted.y, sted.vinkel)
    }
    if (slutt.length > 0) {
      const sted = punktVed(p, total)
      tegnElementer(k, samler, slutt, sted.x, sted.y, sted.vinkel)
    }
  }

  if (bredde > 0 && harFarge && !spiss) {
    if (altHelt) {
      k.liste.strek(s.lineColor!, ocadBane(coords, lukket), bredde, stil.ende, stil.hjørne)
    } else {
      k.liste.strek(s.lineColor!, stiplet, bredde, stil.ende, stil.hjørne)
    }
  }
  tøm(k, samler)
}

/** Punktene i en bane av bare rette stykker, som en polylinje. */
function banepunkter(bane: Bane): Polylinje {
  const x: number[] = []
  const y: number[] = []
  for (let i = 0; i < bane.length; i += 3) {
    x.push(bane[i + 1]!)
    y.push(bane[i + 2]!)
  }
  return polylinje(x, y)
}

/**
 * En strek som smalner mot endene, som en fylt flate.
 *
 * En strek har én bredde i PDF, så spissen kan ikke tegnes som strek. Omrisset
 * bygges i stedet av de to sidene, med bredden regnet ut for hvert punkt.
 */
function spissBane(p: Polylinje, bredde: number, fraStart: number, fraSlutt: number): Bane {
  const total = p.s[p.s.length - 1]!
  // Punktene der spissen går over i full bredde, må være med — ellers
  // smalner streken av videre til neste punkt på linja.
  const lengder = new Set<number>(p.s)
  if (fraStart > 0 && fraStart < total) lengder.add(fraStart)
  if (fraSlutt > 0 && fraSlutt < total) lengder.add(total - fraSlutt)
  const sortert = [...lengder].sort((a, b) => a - b)

  const venstre: number[] = []
  const høyre: number[] = []
  for (const s of sortert) {
    const sted = punktVed(p, s)
    let halv = bredde / 2
    if (fraStart > 0 && s < fraStart) halv = Math.min(halv, (bredde / 2) * (s / fraStart))
    if (fraSlutt > 0 && total - s < fraSlutt) {
      halv = Math.min(halv, (bredde / 2) * ((total - s) / fraSlutt))
    }
    const nx = -Math.sin(sted.vinkel)
    const ny = Math.cos(sted.vinkel)
    venstre.push(sted.x + nx * halv, sted.y + ny * halv)
    høyre.push(sted.x - nx * halv, sted.y - ny * halv)
  }

  const ut: Bane = [FLYTT, venstre[0]!, venstre[1]!]
  for (let i = 2; i < venstre.length; i += 2) ut.push(LINJE, venstre[i]!, venstre[i + 1]!)
  for (let i = høyre.length - 2; i >= 0; i -= 2) ut.push(LINJE, høyre[i]!, høyre[i + 1]!)
  ut.push(LUKK)
  return ut
}

/**
 * Dobbeltlinja: to kantlinjer med et fyll mellom, slik en vei tegnes.
 *
 * Kantene er egne linjer, parallelle med midtlinja, ikke en bred strek med en
 * smalere oppå. Fargene ligger hver sitt sted i fargetabellen — svart kant
 * øverst, brunt fyll langt nede — og med en bred svart strek ville fyllet til
 * én vei blitt dekket av kanten til en annen der de møtes.
 */
function tegnDobbeltlinje(k: Kontekst, d: OcadDobbeltlinje, p: Polylinje): void {
  const bredde = mm(d.dblWidth)
  const total = p.s[p.s.length - 1]!
  // Modus 2 stipler venstre kant, 3 begge, 4 også fyllet.
  const stiple = (bane: Polylinje, på: boolean): Bane => {
    const ut: Bane = []
    const lengde = bane.s[bane.s.length - 1]!
    if (!på || mm(d.dblLength) <= 0) {
      utdrag(bane, 0, lengde, ut)
      return ut
    }
    const m = strekmønster(lengde, {
      hoved: mm(d.dblLength),
      ende: mm(d.dblLength),
      mellomrom: mm(d.dblGap),
      sekundært: 0,
      endemellomrom: 0,
      minst: 0,
    })
    if (m.hel) utdrag(bane, 0, lengde, ut)
    else for (const [a, b] of m.streker) utdrag(bane, a, b, ut)
    return ut
  }

  if (d.dblFlags & 1 && bredde > 0 && k.farger.has(d.dblFillColor)) {
    const midt: Bane = stiple(p, d.dblMode === 4)
    k.liste.strek(d.dblFillColor, midt, bredde, ENDE_BUTT, HJØRNE_GJÆRET)
  }

  const kant = (farge: number, kantbredde: number, side: 1 | -1, uten: number, stiplet: boolean) => {
    if (kantbredde <= 0 || !k.farger.has(farge)) return
    const o = forskyv(p, side * (bredde / 2 + kantbredde / 2))
    // Kantlinja kan være slått av stykkevis, der veien møter en annen. Hver
    // sammenhengende bit tegnes for seg.
    let x: number[] = []
    let y: number[] = []
    const ut: Bane = []
    const avslutt = () => {
      if (x.length > 1) {
        const bit = polylinje(x, y)
        if (bit.s[bit.s.length - 1]! > 0) for (const v of stiple(bit, stiplet)) ut.push(v)
      }
      x = []
      y = []
    }
    for (let i = 0; i < o.x.length; i++) {
      x.push(o.x[i]!)
      y.push(o.y[i]!)
      const neste = o.fra[i + 1]
      if (neste !== undefined && neste !== o.fra[i] && p.flagg[o.fra[i]!]! & uten) {
        avslutt()
      }
    }
    avslutt()
    k.liste.strek(farge, ut, kantbredde, ENDE_BUTT, HJØRNE_GJÆRET)
  }
  if (total > 0) {
    kant(d.dblLeftColor, mm(d.dblLeftWidth), 1, UTEN_VENSTRE, d.dblMode >= 2)
    kant(d.dblRightColor, mm(d.dblRightWidth), -1, UTEN_HØYRE, d.dblMode >= 3)
  }
}

// --- Flater -----------------------------------------------------------------

/**
 * Dreiningen et symbol som står mot nord, får når kartet er dreid for
 * misvisningen: et symbol som ikke kan dreies (ikke «Rotatable»), og et som
 * kan, men ikke har fått noen vinkel. Et symbol med en vinkel følger
 * terrenget og dreies med kartet.
 */
function motNord(k: Kontekst, s: OcadSymbol, o: OcadObjekt): number {
  if (!k.symboldreining) return 0
  return ((s.flags ?? 1) & 1) === 0 || !o.ang ? k.symboldreining : 0
}

function tegnFlate(k: Kontekst, s: OcadSymbol, o: OcadObjekt): void {
  const bane = ocadBane(o.coordinates, true)

  if (s.fillOn && k.farger.has(s.fillColor ?? -1)) {
    k.liste.fyll(s.fillColor!, bane, true)
  }

  const dreining = rad(o.ang) + motNord(k, s, o)

  // Skravur: parallelle streker over hele flata, klippet mot kanten.
  if ((s.hatchMode ?? 0) > 0 && mm(s.hatchDist) > 0 && k.farger.has(s.hatchColor ?? -1)) {
    const boks = omriss(bane)
    const streker: Bane = []
    skravur(boks, rad(s.hatchAngle1) + dreining, mm(s.hatchDist), streker)
    if (s.hatchMode === 2) skravur(boks, rad(s.hatchAngle2) + dreining, mm(s.hatchDist), streker)
    k.liste.klipp(s.hatchColor!, bane, [
      { t: 'strek', bane: streker, bredde: mm(s.hatchLineWidth), ende: ENDE_BUTT, hjørne: HJØRNE_SKÅRET },
    ])
  }

  // Mønster: et symbol gjentatt i et rutenett.
  const elementer = s.elements ?? []
  if ((s.structMode ?? 0) > 0 && elementer.length > 0 && mm(s.structWidth) > 0 && mm(s.structHeight) > 0) {
    tegnMønster(k, s, o, bane, elementer, dreining)
  }

  if (s.borderOn && s.borderSym) {
    const kant = k.symboler.get(s.borderSym)
    if (kant && kant.type === 2 && !(kant.status & 2)) tegnLinje(k, kant, o.coordinates, true)
  }
}

/**
 * Tak på streker i én skravur og symboler i ett mønster. Et ekte kart er
 * langt under: en flate over hele et A2-ark med 0,15 mm mellom symbolene er
 * rundt hundre ganger mindre. En ødelagt fil — en avstand nær null, eller en
 * koordinat langt ute — skal gi en flate uten mønster, ikke henge arbeideren.
 */
const MAKS_SKRAVURSTREKER = 200_000
const MAKS_MØNSTERPUNKTER = 2_000_000

/**
 * Parallelle streker som dekker en boks.
 *
 * Strekene ligger i et fast rutenett som går gjennom kartets origo, ikke
 * gjennom hjørnet av flata. To myrer som ligger inntil hverandre, får da
 * strekene på samme høyde, og skjøten mellom dem synes ikke.
 */
function skravur(
  boks: { minX: number; minY: number; maxX: number; maxY: number },
  vinkel: number,
  avstand: number,
  ut: Bane,
): void {
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  // Boksen sett i skravurens eget system: u langs strekene, v på tvers.
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const [x, y] of [
    [boks.minX, boks.minY],
    [boks.maxX, boks.minY],
    [boks.maxX, boks.maxY],
    [boks.minX, boks.maxY],
  ] as const) {
    const u = x * cos + y * sin
    const v = -x * sin + y * cos
    minU = Math.min(minU, u)
    maxU = Math.max(maxU, u)
    minV = Math.min(minV, v)
    maxV = Math.max(maxV, v)
  }
  if (!((maxV - minV) / avstand <= MAKS_SKRAVURSTREKER)) return
  for (let j = Math.ceil(minV / avstand); j * avstand <= maxV; j++) {
    const v = j * avstand
    ut.push(
      FLYTT, minU * cos - v * sin, minU * sin + v * cos,
      LINJE, maxU * cos - v * sin, maxU * sin + v * cos,
    )
  }
}

function tegnMønster(
  k: Kontekst,
  s: OcadSymbol,
  o: OcadObjekt,
  bane: Bane,
  elementer: OcadElement[],
  dreining: number,
): void {
  const bredde = mm(s.structWidth)
  const høyde = mm(s.structHeight)
  const vinkel = rad(s.structAngle) + dreining
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  const variasjonX = ((s.structIrregularVarX ?? 0) / 100) * bredde
  const variasjonY = ((s.structIrregularVarY ?? 0) / 100) * høyde
  // I klippet modus kuttes symbolene ved kanten. Ellers tegnes bare de som har
  // midten innenfor, og de tegnes hele.
  const hele = (s.structDraw ?? 0) !== 0
  const ringer = hele ? ocadPolylinjer(o.coordinates, true) : []

  const r = cachedSymbolradius(elementer) + Math.max(variasjonX, variasjonY) / 2
  const boks = omriss(bane)
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const [x, y] of [
    [boks.minX, boks.minY],
    [boks.maxX, boks.minY],
    [boks.maxX, boks.maxY],
    [boks.minX, boks.maxY],
  ] as const) {
    const u = x * cos + y * sin
    const v = -x * sin + y * cos
    minU = Math.min(minU, u)
    maxU = Math.max(maxU, u)
    minV = Math.min(minV, v)
    maxV = Math.max(maxV, v)
  }

  // Også NaN og uendelig stopper her: sammenlikningen er da usann.
  const rader = (maxV - minV + 2 * r) / høyde
  const kolonner = (maxU - minU + 2 * r) / bredde
  if (!(rader * kolonner <= MAKS_MØNSTERPUNKTER)) return

  // Ved fast radhøyde (variasjonY === 0) finner skannelinje-kryssing alle
  // gyldige intervaller langs u på én gang per rad, i stedet for punkt-i-polygon
  // for hvert rutenettpunkt.
  const brukSkannelinje = hele && variasjonY === 0 && ringer.length > 0
  const ringerUV = brukSkannelinje
    ? ringer.map((ring) => {
        const u = new Float64Array(ring.x.length)
        const v = new Float64Array(ring.y.length)
        for (let idx = 0; idx < ring.x.length; idx++) {
          const rx = ring.x[idx]!
          const ry = ring.y[idx]!
          u[idx] = rx * cos + ry * sin
          v[idx] = -rx * sin + ry * cos
        }
        return { u, v }
      })
    : null

  const samler = new Samler()
  for (let j = Math.ceil((minV - r) / høyde); j * høyde <= maxV + r; j++) {
    // Modus 2 forskyver annenhver rad en halv rute.
    const skift = s.structMode === 2 && j % 2 !== 0 ? bredde / 2 : 0
    if (ringerUV) {
      const v = j * høyde
      const xs: number[] = []
      for (const ring of ringerUV) {
        for (let idx = 1; idx < ring.u.length; idx++) {
          const v0 = ring.v[idx - 1]!
          const v1 = ring.v[idx]!
          if ((v0 > v) === (v1 > v)) continue
          const u0 = ring.u[idx - 1]!
          const u1 = ring.u[idx]!
          xs.push(u0 + ((v - v0) * (u1 - u0)) / (v1 - v0))
        }
      }
      if (xs.length < 2) continue
      xs.sort((a, b) => a - b)
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const uFra = xs[m]!
        const uTil = xs[m + 1]!
        const iFra = Math.ceil((uFra - skift - variasjonX) / bredde)
        const iTil = Math.floor((uTil - skift + variasjonX) / bredde)
        for (let i = iFra; i <= iTil; i++) {
          const u = i * bredde + skift + (variasjonX > 0 ? rutestøy(i, j, 1) * variasjonX : 0)
          if (variasjonX > 0 && (u < uFra || u > uTil)) continue
          const x = u * cos - v * sin
          const y = u * sin + v * cos
          tegnElementer(k, samler, elementer, x, y, vinkel)
        }
      }
      continue
    }
    for (let i = Math.ceil((minU - r - skift) / bredde); i * bredde + skift <= maxU + r; i++) {
      const u = i * bredde + skift + (variasjonX > 0 ? rutestøy(i, j, 1) * variasjonX : 0)
      const v = j * høyde + (variasjonY > 0 ? rutestøy(i, j, 2) * variasjonY : 0)
      const x = u * cos - v * sin
      const y = u * sin + v * cos
      if (hele && !innenfor(ringer, x, y)) continue
      tegnElementer(k, samler, elementer, x, y, vinkel)
    }
  }

  for (const [farge, biter] of samler.perFarge()) {
    if (hele) {
      for (const b of biter as (Strek | Fyll)[]) {
        if (b.t === 'strek') k.liste.strek(farge, b.bane, b.bredde, b.ende, b.hjørne)
        else k.liste.fyll(farge, b.bane, b.jevnOdde)
      }
    } else {
      k.liste.klipp(farge, bane, biter)
    }
  }
}

// --- Tekst ------------------------------------------------------------------

function tegnTekst(k: Kontekst, s: OcadSymbol, o: OcadObjekt): void {
  if (!k.farger.has(s.fontColor ?? -1) || !o.text) return
  const anker = o.coordinates[0]
  if (!anker) return
  if (s.fontName && SYMBOLSKRIFT.test(s.fontName)) {
    // Tegnene i en symbolskrift er bilder (kulturminner, piler …), og ville
    // blitt tilfeldige bokstaver i Helvetica.
    k.advarsler.add(`Symbol ${s.number} bruker symbolskrifta ${s.fontName}, og er ikke tegnet`)
    return
  }

  // Skriftstørrelsen står i tidels punkt. Ett punkt er 1/72 tomme.
  const størrelse = (((s.fontSize ?? 0) / 10) * 25.4) / 72
  if (størrelse <= 0) return
  const linjeavstand = (størrelse * (s.lineSpace || 120)) / 100
  /** Luften etter et avsnitt kommer i tillegg til linjeavstanden. */
  const avsnittsluft = (s.paraSpace ?? 0) / 100
  const innrykkFørste = (s.indentFirst ?? 0) / 100
  const innrykkAndre = (s.indentOther ?? 0) / 100

  // Justeringen: bit 0–1 vannrett (venstre, midt, høyre, hele linja),
  // bit 2–3 loddrett (grunnlinja, midt, toppen).
  const vannrett = (s.alignment ?? 0) & 3
  const loddrett = (s.alignment ?? 0) & 12
  const juster = vannrett === 1 ? 'midt' : vannrett === 2 ? 'høyre' : 'venstre'
  const vinkel = tekstvinkel(rad(o.ang), k.tekstdreining)
  const fet = (s.weight ?? 400) > 550
  const smal = smalhetFor(s.fontName)

  // Bokstav- og ordrommet regnes i prosent av et mellomrom.
  const mellomrom = tekstbredde(' ') * størrelse * smal
  const rom: Tekstrom = {
    størrelse,
    fet,
    smal,
    bokstavrom: ((s.charSpace ?? 0) / 100) * mellomrom,
    ordrom: (((s.wordSpace ?? 100) - 100) / 100) * mellomrom,
  }
  const tabber = (s.tabs ?? []).slice(0, s.nTabs ?? 0).map((t) => t / 100).filter((t) => t > 0)
  // Uten tabulatorer i symbolet står de med åtte gjennomsnittlige bokstavers
  // mellomrom (0,441 av skriftstørrelsen i Arial), som i OpenOrienteering Mapper.
  const tabsteg = tabber.length
    ? tabber[tabber.length - 1]! - (tabber[tabber.length - 2] ?? 0)
    : 8 * 0.441 * størrelse * smal
  let linjer = (o.helTekst ?? o.text).replace(/\s+$/, '').split(/\r\n|\r|\n/)
  /** Linjene som slutter et avsnitt, og derfor ikke strekkes ut til hele bredden. */
  let avsnittslutt = linjer.map(() => true)
  let boksbredde = 0

  let x = anker[0]! / 100
  let y = anker[1]! / 100
  if (o.objType === 5 && o.coordinates.length >= 4) {
    // Formatert tekst er en boks, med hjørnene nede til venstre, nede til
    // høyre, oppe til høyre og oppe til venstre. Første linje står øverst,
    // og teksten står inntil den kanten av boksen justeringen sier: midt i
    // eller ved høyre kant, ikke ved venstre, for høyre- og midtstilt tekst.
    const tv = o.coordinates[3]!
    const th = o.coordinates[2]!
    boksbredde = Math.hypot(th[0]! - tv[0]!, th[1]! - tv[1]!) / 100
    const brutt = bruttOm(linjer, boksbredde - Math.max(innrykkFørste, innrykkAndre, 0), rom)
    linjer = brutt.linjer
    avsnittslutt = brutt.avsnittslutt
    const andel = juster === 'høyre' ? 1 : juster === 'midt' ? 0.5 : 0
    x = (tv[0]! + (th[0]! - tv[0]!) * andel) / 100
    y = (tv[1]! + (th[1]! - tv[1]!) * andel) / 100
    const ned = størrelse * OVERHØYDE
    x += Math.sin(vinkel) * ned
    y -= Math.cos(vinkel) * ned
  }

  // Hvor langt ned hver linje står under den første: linjeavstanden, og
  // luften etter hvert avsnitt som er slutt.
  const nedover: number[] = []
  linjer.forEach((_, i) => {
    nedover.push(i === 0 ? 0 : nedover[i - 1]! + linjeavstand + (avsnittslutt[i - 1] ? avsnittsluft : 0))
  })
  if (o.objType !== 5 && loddrett) {
    // Ankeret er toppen av teksten (8) eller midten av den (4), ikke
    // grunnlinja til første linje — slik står tekstene i en tegnforklaring.
    const topp = størrelse * OVERHØYDE
    const ned = loddrett === 8 ? topp : (topp - nedover[nedover.length - 1]!) / 2
    x += Math.sin(vinkel) * ned
    y -= Math.cos(vinkel) * ned
  }

  const felles = { vinkel, størrelse, linjeavstand, fet, kursiv: !!s.italic, smal: smal === 1 ? undefined : smal } as const
  const bokstavrom = rom.bokstavrom || undefined
  const ordrom = rom.ordrom || undefined
  /** Punktet `langs` millimeter bortover linja og `ned` millimeter ned fra ankeret. */
  const punkt = (langs: number, ned: number) => ({
    x: x + Math.cos(vinkel) * langs + Math.sin(vinkel) * ned,
    y: y + Math.sin(vinkel) * langs - Math.cos(vinkel) * ned,
  })

  const særlig =
    vannrett === 3 && boksbredde > 0 ||
    avsnittsluft !== 0 ||
    innrykkFørste !== 0 ||
    innrykkAndre !== 0 ||
    linjer.some((l) => l.includes('\t'))
  if (!særlig) {
    k.liste.tekst(s.fontColor!, { ...felles, x, y, linjer, juster, bokstavrom, ordrom })
  } else {
    // Linje for linje: hver får sin egen plass ned, sitt innrykk, og biter
    // satt ved tabulatorene.
    linjer.forEach((linje, i) => {
      const førsteIAvsnitt = i === 0 || avsnittslutt[i - 1]!
      const innrykk = førsteIAvsnitt ? innrykkFørste : innrykkAndre
      const biter = tabulert(linje, rom, innrykk, tabber, tabsteg)
      const slutt = biter.length ? biter[biter.length - 1]!.fra + linjebredde(biter[biter.length - 1]!.tekst, rom) : 0
      const bredde = slutt - innrykk
      let ekstraOrd = 0
      if (vannrett === 3 && boksbredde > 0 && biter.length === 1) {
        // Hele linja: hver linje i boksen strekkes ut til kantene med større
        // mellomrom, bortsett fra den siste i hvert avsnitt.
        const ord = linje.split(' ').length - 1
        const luft = boksbredde - innrykk - linjebredde(linje, rom)
        if (!avsnittslutt[i] && ord > 0 && luft > 0) ekstraOrd = luft / ord
      }
      // Linja som helhet justeres; bitene står så til venstre fra der den begynner.
      const forskyvning = juster === 'høyre' ? -slutt : juster === 'midt' ? -(innrykk + bredde / 2) : 0
      for (const bit of biter) {
        if (!bit.tekst) continue
        const p = punkt(forskyvning + bit.fra, nedover[i]!)
        k.liste.tekst(s.fontColor!, {
          ...felles,
          ...p,
          linjer: [bit.tekst],
          juster: 'venstre',
          bokstavrom,
          ordrom: ekstraOrd ? (rom.ordrom ?? 0) + ekstraOrd : ordrom,
        })
      }
    })
  }

  if (s.fontName && !/^(arial|helvetica)/i.test(s.fontName)) {
    k.advarsler.add(
      `Symbol ${s.number} bruker skrifta ${s.fontName}, som er erstattet med Helvetica`,
    )
  }
}

/** Skrifter der tegnene er bilder, ikke bokstaver. */
const SYMBOLSKRIFT = /symbol|wingding|webding|dingbat/i

/**
 * Linja delt ved tabulatorene, med hvor hver bit begynner, i millimeter fra
 * venstre kant av teksten. En tabulator går til neste tabulatorstopp forbi
 * det som står foran; etter de som er satt, følger nye med samme avstand.
 */
export function tabulert(
  linje: string,
  rom: Tekstrom,
  innrykk: number,
  tabber: number[],
  tabsteg: number,
): { tekst: string; fra: number }[] {
  const deler = linje.split('\t')
  const ut: { tekst: string; fra: number }[] = []
  let fra = innrykk
  deler.forEach((tekst, i) => {
    if (i > 0) {
      const her = fra
      const neste = tabber.find((t) => t > her + 1e-6)
      if (neste !== undefined) fra = neste
      else {
        const sist = tabber[tabber.length - 1] ?? 0
        const steg = tabsteg > 0 ? tabsteg : 1
        fra = sist + Math.max(1, Math.ceil((her - sist + 1e-6) / steg)) * steg
      }
    }
    ut.push({ tekst, fra })
    fra += linjebredde(tekst, rom) + (tekst ? (rom.bokstavrom ?? 0) : 0)
  })
  // Tomme biter (tabulatorer etter hverandre, eller på slutten) tegnes ikke,
  // men den siste med tekst bestemmer bredden.
  while (ut.length > 1 && !ut[ut.length - 1]!.tekst) ut.pop()
  return ut
}

/**
 * Avsnittene brutt om så hver linje får plass i bredden, mellom ordene, som
 * OCAD gjør med tekst i boks. Et ord som er bredere enn boksen, står alene på
 * linja si.
 */
export function bruttOm(
  avsnitt: string[],
  bredde: number,
  rom: Tekstrom,
): { linjer: string[]; avsnittslutt: boolean[] } {
  const linjer: string[] = []
  const avsnittslutt: boolean[] = []
  for (const del of avsnitt) {
    const ord = del.split(' ')
    let linje = ord[0]!
    for (const neste of ord.slice(1)) {
      const prøve = `${linje} ${neste}`
      if (linje && linjebredde(prøve.trimEnd(), rom) > bredde) {
        linjer.push(linje)
        avsnittslutt.push(false)
        linje = neste
      } else linje = prøve
    }
    linjer.push(linje)
    avsnittslutt.push(true)
  }
  return { linjer, avsnittslutt }
}

/** Hvor høyt over grunnlinja de høyeste bokstavene i Helvetica rekker, som andel av skriftstørrelsen. */
const OVERHØYDE = 0.905
