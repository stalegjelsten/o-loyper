/**
 * Tegner et OpenOrienteering Mapper-kart (.omap / .xmap) direkte til
 * `Tegneliste` i kart-millimeter.
 *
 * Gjenbruker `Tegneliste`, `Bane`, `strekmonster`, `medFargejustering` og
 * `klippTil` fra trykkmotoren — så PDF-utskrift, forhåndsvisning, kartfarger,
 * arbeidsområde, mørkekart, klokkebilder og Garmin-kart fungerer likt som for
 * OCAD, samtidig som OOMapper-spesifikke egenskaper (`combined_symbol`, flere
 * flatemønstre per symbol, uavhengige venstre/høyre linjekanter, spotfarge-
 * overtrykk) tegnes uten tap.
 */
import { tekstvinkel } from './dreining'
import type { Fargejustering, Kartfarge } from '../fargejustering'
import {
  OMAP_DASH,
  OMAP_GAP,
  OMAP_HULL,
  OMAP_KURVE_START,
  OMAP_LUKK,
  type OmapFlateMønster,
  type OmapFlateSymbol,
  type OmapKart,
  type OmapLinjeKant,
  type OmapLinjeSymbol,
  type OmapObjekt,
  type OmapPunkt,
  type OmapPunktSymbol,
  type OmapSymbol,
  type OmapTekstSymbol,
} from '../omapLes'
import {
  FLYTT,
  HJØRNE,
  KURVE,
  LINJE,
  LUKK,
  SEKSJON,
  forskyv,
  innenfor,
  omriss,
  polylinje,
  punktVed,
  sirkel,
  utdrag,
  type Bane,
  type Polylinje,
} from './bane'
import { skalTegneSymbol, skjulerNordlinjer, type Kartfilter } from './kartfilter'
import { cmykTilCss, erNordlinje, finnNordlinjegitter, type Nordlinjegitter } from '../nordlinjer'
import { nordlinjeCss, nordlinjefarge, type Nordlinjefarge } from './nordlinjevalg'
import { medFargejustering, type Karttegning } from './ocadTegner'
import { linjestreker, strekmønster, type Mønstermål } from './strekmonster'
import {
  ENDE_BUTT,
  ENDE_RUND,
  HJØRNE_GJÆRET,
  HJØRNE_RUNDT,
  HJØRNE_SKÅRET,
  Samler,
  Tegneliste,
  klippTil,
  type Farge,
} from './tegneliste'

/** Hvor langt utenfor utsnittet et objekt kan ligge og likevel tas med (mm). */
const UTENFOR_MARG = 10

/** Toleranse ved oppdeling av Bézier-kurver til polylinjer (mm). */
const KURVETOLERANSE = 0.005

/** Maks antall mønstersymboler per flate for å hindre heng ved ekstremt tette mønstre. */
const MAKS_MØNSTER_PUNKTER = 25_000

interface Kontekst {
  kart: OmapKart
  liste: Tegneliste
  punktSamler: Samler
  farger: Set<number>
  advarsler: Set<string>
  /** Se `tekstdreining` i valgene. */
  tekstdreining: number
  /** Se `symboldreining` i valgene. */
  symboldreining: number
  strekandel: (s: OmapLinjeSymbol) => number
}

// --- Geometri: OOMapper-punkter -> Bane og Polylinje ------------------------

/**
 * Bygger en `Bane` av OOMapper-punkter i kart-millimeter (y oppover), med
 * kubiske Bézier-kurver i behold.
 *
 * I OOMapper står `OMAP_KURVE_START` på startankeret (punkt `i`), slik at
 * `i+1` og `i+2` er kontrollpunkter og `i+3` er sluttankeret. `OMAP_HULL` står
 * på siste punkt i en delbane, og `OMAP_GAP` bryter linja etter punkt `i`.
 */
export function omapBane(punkter: OmapPunkt[], lukk = false): Bane {
  const n = punkter.length
  if (n === 0) return []
  const ut: Bane = []
  let i = 0
  let iDelbane = false
  let lukkDelbane = false

  while (i < n) {
    const p = punkter[i]!
    if (!iDelbane) {
      ut.push(FLYTT, p.x, p.y)
      iDelbane = true
      lukkDelbane = false
    }

    const erHull = (p.flagg & OMAP_HULL) !== 0
    const erLukk = (p.flagg & OMAP_LUKK) !== 0
    const erGap = (p.flagg & OMAP_GAP) !== 0
    if (erLukk) lukkDelbane = true

    if (erHull || i === n - 1) {
      if (lukk || lukkDelbane) ut.push(LUKK)
      iDelbane = false
      i++
      continue
    }

    if (erGap && !lukk) {
      iDelbane = false
      i++
      continue
    }

    if ((p.flagg & OMAP_KURVE_START) !== 0 && i + 3 < n) {
      const c1 = punkter[i + 1]!
      const c2 = punkter[i + 2]!
      const ende = punkter[i + 3]!
      ut.push(KURVE, c1.x, c1.y, c2.x, c2.y, ende.x, ende.y)
      i += 3
      continue
    }

    const neste = punkter[i + 1]!
    ut.push(LINJE, neste.x, neste.y)
    i++
  }

  return ut
}

/** Deler en kubisk Bézier-kurve i rette stykker innenfor `toleranse`. */
function delKurve(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  legg: (x: number, y: number) => void,
  toleranse = KURVETOLERANSE,
): void {
  const krumning = Math.max(
    Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2),
    Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3),
  )
  const steg = Math.min(200, Math.max(1, Math.ceil(Math.sqrt((0.75 * krumning) / toleranse))))
  for (let k = 1; k < steg; k++) {
    const t = k / steg
    const u = 1 - t
    const a = u * u * u
    const b = 3 * u * u * t
    const c = 3 * u * t * t
    const d = t * t * t
    legg(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3)
  }
}

const punktFlagg = (f: number) => ((f & OMAP_DASH) !== 0 ? SEKSJON | HJØRNE : 0)

/**
 * Deler OOMapper-punkter i polylinjer (én per delbane/hull/gap), målt langs
 * banen i kart-millimeter.
 */
export function omapPolylinjer(
  punkter: OmapPunkt[],
  lukk = false,
  toleranse = KURVETOLERANSE,
): Polylinje[] {
  const n = punkter.length
  if (n < 2) return []
  const ut: Polylinje[] = []
  let xs: number[] = []
  let ys: number[] = []
  let fl: number[] = []
  let lukkDelbane = false

  const legg = (x: number, y: number, f: number) => {
    const len = xs.length
    if (len > 0 && xs[len - 1] === x && ys[len - 1] === y) {
      fl[len - 1]! |= f
      return
    }
    xs.push(x)
    ys.push(y)
    fl.push(f)
  }

  const avslutt = () => {
    if (xs.length > 1) {
      if ((lukk || lukkDelbane) && (xs[0] !== xs[xs.length - 1] || ys[0] !== ys[ys.length - 1])) {
        xs.push(xs[0]!)
        ys.push(ys[0]!)
        fl.push(0)
      }
      if (xs.length > 1) ut.push(polylinje(xs, ys, fl))
    }
    xs = []
    ys = []
    fl = []
    lukkDelbane = false
  }

  let i = 0
  while (i < n) {
    const p = punkter[i]!
    if (xs.length === 0) {
      legg(p.x, p.y, punktFlagg(p.flagg))
    }

    const erHull = (p.flagg & OMAP_HULL) !== 0
    const erLukk = (p.flagg & OMAP_LUKK) !== 0
    const erGap = (p.flagg & OMAP_GAP) !== 0
    if (erLukk) lukkDelbane = true

    if (erHull || i === n - 1) {
      avslutt()
      i++
      continue
    }

    if (erGap && !lukk) {
      avslutt()
      i++
      continue
    }

    if ((p.flagg & OMAP_KURVE_START) !== 0 && i + 3 < n) {
      const c1 = punkter[i + 1]!
      const c2 = punkter[i + 2]!
      const ende = punkter[i + 3]!
      delKurve(p.x, p.y, c1.x, c1.y, c2.x, c2.y, ende.x, ende.y, (x, y) => legg(x, y, 0), toleranse)
      legg(ende.x, ende.y, punktFlagg(ende.flagg))
      i += 3
      continue
    }

    const neste = punkter[i + 1]!
    legg(neste.x, neste.y, punktFlagg(neste.flagg))
    i++
  }

  avslutt()
  return ut
}

/** Transformerer en liste med lokale elementpunkter (rotasjon + flytting). */
function transformerPunkter(
  punkter: OmapPunkt[],
  cx: number,
  cy: number,
  vinkel: number,
): OmapPunkt[] {
  if (vinkel === 0) {
    return punkter.map((p) => ({ x: p.x + cx, y: p.y + cy, flagg: p.flagg }))
  }
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  return punkter.map((p) => ({
    x: p.x * cos - p.y * sin + cx,
    y: p.x * sin + p.y * cos + cy,
    flagg: p.flagg,
  }))
}

// --- Farger og boks-cache ---------------------------------------------------

/** Kartets fargetabell, i prioritetsrekkefølge, med CMYK i prosent (0..100). */
export function omapKartfarger(kart: OmapKart): Kartfarge[] {
  return kart.farger.map((f) => ({
    nummer: f.prioritet,
    navn: f.navn,
    cmyk: [
      Math.round(f.cmyk[0] * 1000) / 10,
      Math.round(f.cmyk[1] * 1000) / 10,
      Math.round(f.cmyk[2] * 1000) / 10,
      Math.round(f.cmyk[3] * 1000) / 10,
    ],
    orden: f.prioritet,
  }))
}

const boksLager = new WeakMap<OmapKart, Float32Array>()

function boksCache(kart: OmapKart): Float32Array {
  const eks = boksLager.get(kart)
  if (eks && eks.length === kart.objekter.length * 4) return eks
  const ut = new Float32Array(kart.objekter.length * 4)
  for (let i = 0; i < kart.objekter.length; i++) {
    const punkter = kart.objekter[i]!.punkter
    const off = i * 4
    if (punkter.length === 0) {
      ut[off] = NaN
      continue
    }
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of punkter) {
      if (p.x < minX) minX = p.x
      if (p.x > maxX) maxX = p.x
      if (p.y < minY) minY = p.y
      if (p.y > maxY) maxY = p.y
    }
    ut[off] = minX
    ut[off + 1] = minY
    ut[off + 2] = maxX
    ut[off + 3] = maxY
  }
  boksLager.set(kart, ut)
  return ut
}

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

// --- Nordlinjer --------------------------------------------------------------

const gitterLager = new WeakMap<OmapKart, Nordlinjegitter | null>()

/**
 * Nordlinjene i kartet som rutenett, målt på alle nordlinjene i fila, se
 * lib/nordlinjer.ts. Et kombinert symbol teller med sin første linje.
 */
export function omapNordlinjegitter(kart: OmapKart): Nordlinjegitter | null {
  if (gitterLager.has(kart)) return gitterLager.get(kart)!
  const linjesymbol = (s: OmapSymbol | undefined): OmapLinjeSymbol | undefined => {
    if (!s) return undefined
    if (s.type === 2) return s
    if (s.type !== 16) return undefined
    for (const d of s.deler) {
      const del = 'privat' in d ? d.privat : kart.symboler.get(d.symbolId)
      if (del?.type === 2) return del
    }
    return undefined
  }
  const linjer: { x: number; y: number }[][] = []
  const antall = new Map<number, number>()
  for (const o of kart.objekter) {
    if (o.type !== 1 || o.punkter.length < 2) continue
    const s = kart.symboler.get(o.symbol)
    if (!s || (s.type !== 2 && s.type !== 16) || !erNordlinje(s.kode, s.navn)) continue
    linjer.push(o.punkter.map((p) => ({ x: p.x, y: p.y })))
    antall.set(o.symbol, (antall.get(o.symbol) ?? 0) + 1)
  }
  const flest = [...antall].sort((a, b) => b[1] - a[1])[0]
  const linje = flest ? linjesymbol(kart.symboler.get(flest[0])) : undefined
  const farge = linje ? kart.farger.find((f) => f.prioritet === linje.farge) : undefined
  const gitter = linje
    ? finnNordlinjegitter(linjer, {
        bredde: linje.bredde > 0 ? linje.bredde : 0.18,
        farge: linje.farge,
        css: farge ? cmykTilCss(farge.cmyk) : 'rgb(0, 0, 0)',
      })
    : null
  gitterLager.set(kart, gitter)
  return gitter
}

// --- Hovedinngang -----------------------------------------------------------

/** Tegner hele eller deler av et OpenOrienteering Mapper-kart til `Tegneliste`. */
export function tegnOmap(
  kart: OmapKart,
  utsnitt?: { minX: number; minY: number; maxX: number; maxY: number },
  valg: {
    strekandel?: (s: OmapLinjeSymbol) => number
    fargejustering?: Fargejustering
    kropp?: { minX: number; minY: number; maxX: number; maxY: number } | null
    /** Symbolgruppene som ikke tegnes, se kartfilter.ts. */
    filter?: Kartfilter
    /**
     * Fargen nordlinjene trykkes i, se nordlinjevalg.ts. Kartets egne linjer
     * tegnes da ikke; utskriften tegner nye i den fargen.
     */
    nordlinjefarge?: Nordlinjefarge
    /** Kartets egne nordlinjer tegnes ikke, men rutenettet leses (som i ocadTegner.ts). */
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
  } = {},
): Karttegning {
  const farger: Farge[] = kart.farger.map((f) => ({
    nummer: f.prioritet,
    navn: f.navn,
    cmyk: [...f.cmyk] as Farge['cmyk'],
    orden: f.prioritet,
    ...(f.overtrykk ? { blandes: true } : {}),
  }))
  let nordlinjegitter = skjulerNordlinjer(valg.filter) ? null : omapNordlinjegitter(kart)
  if (valg.nordlinjefarge && nordlinjegitter) {
    const { nummer, ny } = nordlinjefarge(farger, valg.nordlinjefarge, nordlinjegitter.farge)
    if (ny) farger.push(ny)
    nordlinjegitter = { ...nordlinjegitter, farge: nummer, css: nordlinjeCss(valg.nordlinjefarge) }
  }

  const strekandelPerSym = new Map<number, number>()
  const råStrekandel = valg.strekandel
  if (råStrekandel) {
    for (const s of kart.symboler.values()) {
      if (s.type === 2) strekandelPerSym.set(s.id, råStrekandel(s))
    }
  }

  const k: Kontekst = {
    kart,
    liste: new Tegneliste(),
    punktSamler: new Samler(),
    farger: new Set(farger.map((f) => f.nummer)),
    advarsler: new Set(),
    strekandel: råStrekandel
      ? (s) => (s.id >= 0 ? strekandelPerSym.get(s.id) ?? råStrekandel(s) : råStrekandel(s))
      : () => 1,
    tekstdreining: valg.tekstdreining ?? 0,
    symboldreining: valg.symboldreining ?? 0,
  }

  const skjulte = new Set<number>()
  if (valg.filter && valg.filter.skjul.length > 0) {
    for (const s of kart.symboler.values()) {
      if (!skalTegneSymbol(s.kode, s.navn, valg.filter)) skjulte.add(s.id)
    }
  }
  if (valg.nordlinjefarge && nordlinjegitter) {
    for (const s of kart.symboler.values()) if (erNordlinje(s.kode, s.navn)) skjulte.add(s.id)
  }  // Kartets egne nordlinjer teller med i hvor kartet er, men tegnes ikke.
  const egneNordlinjer = new Set<number>()
  if (valg.utenEgneNordlinjer && !(valg.nordlinjefarge && nordlinjegitter)) {
    for (const s of kart.symboler.values()) if (erNordlinje(s.kode, s.navn)) egneNordlinjer.add(s.id)
  }


  const kropp = valg.kropp ?? undefined
  const bokser = boksCache(kart)
  const u = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }

  for (let i = 0; i < kart.objekter.length; i++) {
    const o = kart.objekter[i]!
    const s = kart.symboler.get(o.symbol)
    if (!s || s.skjult || skjulte.has(s.id)) continue
    const off = i * 4
    const minX = bokser[off]!
    if (!Number.isFinite(minX)) continue
    const minY = bokser[off + 1]!
    const maxX = bokser[off + 2]!
    const maxY = bokser[off + 3]!
    if (utenfor(utsnitt, minX, minY, maxX, maxY) || utenfor(kropp, minX, minY, maxX, maxY)) {
      continue
    }
    if (minX < u.minX) u.minX = minX
    if (minY < u.minY) u.minY = minY
    if (maxX > u.maxX) u.maxX = maxX
    if (maxY > u.maxY) u.maxY = maxY
    if (egneNordlinjer.has(s.id)) continue
    tegnMedSymbol(k, s, o, 0)
  }

  tøm(k, k.punktSamler)
  if (kropp) {
    klippTil(k.liste, kropp)
    u.minX = Math.max(u.minX, kropp.minX)
    u.minY = Math.max(u.minY, kropp.minY)
    u.maxX = Math.min(u.maxX, kropp.maxX)
    u.maxY = Math.min(u.maxY, kropp.maxY)
  }

  k.liste.nordlinjegitter = nordlinjegitter
  return {
    liste: k.liste,
    farger: medFargejustering(farger, valg.fargejustering),
    advarsler: [...k.advarsler],
    utstrekning: u,
  }
}

function tøm(k: Kontekst, samler: Samler): void {
  for (const [farge, biter] of samler.perFarge()) {
    for (const p of biter) {
      if (p.t === 'fyll') k.liste.fyll(farge, p.bane, p.jevnOdde)
      else k.liste.strek(farge, p.bane, p.bredde, p.ende, p.hjørne)
    }
  }
}

function tegnMedSymbol(k: Kontekst, s: OmapSymbol, o: OmapObjekt, dybde: number): void {
  if (dybde > 8 || s.skjult) return
  switch (s.type) {
    case 1: {
      const p = o.punkter[0]
      if (!p) return
      tegnPunktSymbol(k, k.punktSamler, s, p.x, p.y, s.roterbar && o.rotasjon ? o.rotasjon : k.symboldreining)
      return
    }
    case 2:
      tegnLinje(k, s, o.punkter, false)
      return
    case 4:
      tegnFlate(k, s, o)
      return
    case 8:
      tegnTekst(k, s, o)
      return
    case 16: {
      const harFlate = s.deler.some((d) => {
        const del = 'privat' in d ? d.privat : k.kart.symboler.get(d.symbolId)
        return del?.type === 4
      })
      for (const d of s.deler) {
        const del = 'privat' in d ? d.privat : k.kart.symboler.get(d.symbolId)
        if (!del || del.skjult) continue
        if (del.type === 2 && harFlate) {
          tegnLinje(k, del, o.punkter, true)
        } else {
          tegnMedSymbol(k, del, o, dybde + 1)
        }
      }
    }
  }
}

// --- Punktsymboler ----------------------------------------------------------

function mapEnde(ende: number): number {
  if (ende === 1) return ENDE_RUND
  if (ende === 2) return 2 // square cap
  return ENDE_BUTT
}

function mapHjørne(hjørne: number): number {
  if (hjørne === 2) return HJØRNE_RUNDT
  if (hjørne === 1) return HJØRNE_GJÆRET
  return HJØRNE_SKÅRET
}

function tegnPunktSymbol(
  k: Kontekst,
  samler: Samler,
  s: OmapPunktSymbol,
  cx: number,
  cy: number,
  vinkel: number,
): void {
  const leggFyll = (farge: number, bane: Bane) => {
    if (!k.farger.has(farge) || bane.length === 0) return
    const mål = samler.fyll(farge)
    for (let i = 0; i < bane.length; i++) mål.push(bane[i]!)
  }
  const leggStrek = (farge: number, bane: Bane, bredde: number, ende: number, hjørne: number) => {
    if (!k.farger.has(farge) || bredde <= 0 || bane.length === 0) return
    const mål = samler.strek(farge, bredde, ende, hjørne)
    for (let i = 0; i < bane.length; i++) mål.push(bane[i]!)
  }

  if (s.indreFarge >= 0 && s.indreRadius > 0) {
    if (k.farger.has(s.indreFarge)) sirkel(cx, cy, s.indreRadius, samler.fyll(s.indreFarge))
  }
  if (s.ytreFarge >= 0 && s.ytreBredde > 0) {
    const r = s.indreRadius + s.ytreBredde / 2
    if (r > 0 && k.farger.has(s.ytreFarge)) {
      sirkel(cx, cy, r, samler.strek(s.ytreFarge, s.ytreBredde, ENDE_BUTT, HJØRNE_GJÆRET))
    }
  }

  for (const el of s.elementer) {
    const sym = el.symbol
    const pts = transformerPunkter(el.punkter, cx, cy, vinkel)
    if (pts.length === 0) continue
    if (sym.type === 1) {
      const p = pts[0]!
      tegnPunktSymbol(k, samler, sym, p.x, p.y, vinkel + el.rotasjon)
    } else if (sym.type === 2) {
      if (sym.farge >= 0 && sym.bredde > 0) {
        leggStrek(sym.farge, omapBane(pts, false), sym.bredde, mapEnde(sym.ende), mapHjørne(sym.hjørne))
      }
    } else if (sym.type === 4) {
      if (sym.farge >= 0) {
        leggFyll(sym.farge, omapBane(pts, true))
      }
    }
  }
}

// --- Linjesymboler ----------------------------------------------------------

function harSynligPunkt(s: OmapPunktSymbol | undefined): s is OmapPunktSymbol {
  return Boolean(
    s &&
      ((s.indreFarge >= 0 && s.indreRadius > 0) ||
        (s.ytreFarge >= 0 && s.ytreBredde > 0) ||
        s.elementer.length > 0),
  )
}

function delStrekGruppe(
  a: number,
  b: number,
  strekerIGruppe: number,
  gruppeMellomrom: number,
): [number, number][] {
  if (strekerIGruppe <= 1 || gruppeMellomrom <= 0) return [[a, b]]
  const lengde = b - a
  const totalMellom = (strekerIGruppe - 1) * gruppeMellomrom
  if (lengde <= totalMellom + 1e-4) return [[a, b]]
  const del = (lengde - totalMellom) / strekerIGruppe
  const ut: [number, number][] = []
  let pos = a
  for (let i = 0; i < strekerIGruppe; i++) {
    ut.push([pos, pos + del])
    pos += del + gruppeMellomrom
  }
  return ut
}

function tegnLinje(k: Kontekst, s: OmapLinjeSymbol, punkter: OmapPunkt[], lukket: boolean): void {
  if (punkter.length < 2) return
  const harKanter = Boolean(
    (s.venstreKant && s.venstreKant.farge >= 0 && s.venstreKant.bredde > 0) ||
      (s.høyreKant && s.høyreKant.farge >= 0 && s.høyreKant.bredde > 0),
  )
  // Tynning gjelder hovedlinja, men ikke kantede veier/dobbeltlinjer.
  const andel = harKanter ? 1 : k.strekandel(s)
  const bredde = s.bredde * andel
  const harFarge = s.farge >= 0 && k.farger.has(s.farge)
  const ende = mapEnde(s.ende)
  const hjørne = mapHjørne(s.hjørne)

  const harMid = harSynligPunkt(s.midSymbol) && s.midSymbolerPerSted > 0 && s.midSymbolPlassering !== 99
  const harStart = harSynligPunkt(s.startSymbol)
  const harSlutt = harSynligPunkt(s.sluttSymbol)
  const harDash = harSynligPunkt(s.dashSymbol)
  const harOffset = !lukket && (s.startForskyvning > 0 || s.sluttForskyvning > 0)

  // Rask sti for enkel heltrukken linje uten ekstra pynt (f.eks. vanlige høydekurver).
  if (!s.stiplet && !harKanter && !harMid && !harStart && !harSlutt && !harDash && !harOffset) {
    if (bredde > 0 && harFarge) {
      k.liste.strek(s.farge, omapBane(punkter, lukket), bredde, ende, hjørne)
    }
    return
  }

  const polylinjer = omapPolylinjer(punkter, lukket)
  const samler = new Samler()
  const stipletBane: Bane = []
  let altHelt = !harOffset && !s.stiplet

  for (const p of polylinjer) {
    const total = p.s[p.s.length - 1]!
    if (total <= 0) continue

    const erLukket =
      lukket ||
      (p.x.length > 2 && p.x[0] === p.x[p.x.length - 1] && p.y[0] === p.y[p.y.length - 1])

    // Kutt start/slutt-forskyvning på åpne linjer.
    const fraStart = erLukket ? 0 : Math.min(s.startForskyvning, total)
    const tilSlutt = erLukket ? total : Math.max(fraStart, total - s.sluttForskyvning)
    const effektiv =
      fraStart > 0 || tilSlutt < total ? trimPolylinje(p, fraStart, tilSlutt) : p
    const effTotal = effektiv ? effektiv.s[effektiv.s.length - 1]! : 0

    // Kantlinjer (venstre og høyre)
    if (harKanter && effektiv && effTotal > 0) {
      if (s.venstreKant) tegnLinjeKant(k, s.venstreKant, s.bredde, effektiv, 1, hjørne)
      if (s.høyreKant) tegnLinjeKant(k, s.høyreKant, s.bredde, effektiv, -1, hjørne)
    }

    if (effektiv && effTotal > 0) {
      if (s.stiplet && s.streklengde > 0 && s.mellomrom > 0) {
        const gruppeLengde =
          s.strekerIGruppe * s.streklengde + (s.strekerIGruppe - 1) * s.gruppeMellomrom
        const mål: Mønstermål = {
          hoved: gruppeLengde,
          ende: s.halvEndestrek ? gruppeLengde / 2 : gruppeLengde,
          mellomrom: s.mellomrom,
          sekundært: 0,
          endemellomrom: 0,
          minst: 0,
        }
        const { streker, seksjoner } = linjestreker(effektiv, mål)
        altHelt = false
        for (const [a, b] of streker) {
          const biter = delStrekGruppe(a, b, s.strekerIGruppe, s.gruppeMellomrom)
          if (bredde > 0 && harFarge) {
            for (const [ba, bb] of biter) utdrag(effektiv, ba, bb, stipletBane)
          }
          if (harMid && (s.midSymbolPlassering === 0 || s.midSymbolPlassering === 1)) {
            if (s.midSymbolPlassering === 1) {
              plasserMidSymboler(k, samler, s, effektiv, (a + b) / 2)
            } else {
              for (const [ba, bb] of biter) {
                plasserMidSymboler(k, samler, s, effektiv, (ba + bb) / 2)
              }
            }
          }
        }
        if (harMid && s.midSymbolPlassering === 2) {
          for (const { fra, mønster: m } of seksjoner) {
            for (let i = 0; i + 1 < m.streker.length; i++) {
              const midt = fra + (m.streker[i]![1] + m.streker[i + 1]![0]) / 2
              plasserMidSymboler(k, samler, s, effektiv, midt)
            }
          }
        }
      } else {
        if (bredde > 0 && harFarge && !altHelt) {
          utdrag(effektiv, 0, effTotal, stipletBane)
        }
        if (harMid && s.segmentLengde > 0) {
          tegnKontinuerligeMidSymboler(k, samler, s, effektiv, erLukket)
        }
      }
    }

    if (harDash && s.dashSymbol) {
      const startIdx = s.skjulDashVedEnder ? 1 : 0
      const sluttIdx = s.skjulDashVedEnder ? p.x.length - 1 : p.x.length
      for (let i = startIdx; i < sluttIdx; i++) {
        if (!(p.flagg[i]! & HJØRNE)) continue
        let vinkel = 0
        if (i > 0 && i < p.x.length - 1) {
          const inn = Math.atan2(p.y[i]! - p.y[i - 1]!, p.x[i]! - p.x[i - 1]!)
          const ut = Math.atan2(p.y[i + 1]! - p.y[i]!, p.x[i + 1]! - p.x[i]!)
          vinkel = Math.atan2(Math.sin(inn) + Math.sin(ut), Math.cos(inn) + Math.cos(ut))
        } else if (i === 0 && p.x.length > 1) {
          vinkel = Math.atan2(p.y[1]! - p.y[0]!, p.x[1]! - p.x[0]!)
        } else if (i === p.x.length - 1 && p.x.length > 1) {
          vinkel = Math.atan2(p.y[i]! - p.y[i - 1]!, p.x[i]! - p.x[i - 1]!)
        }
        tegnPunktSymbol(k, samler, s.dashSymbol, p.x[i]!, p.y[i]!, vinkel)
      }
    }

    if (harStart && s.startSymbol) {
      const sted = punktVed(p, 0)
      tegnPunktSymbol(k, samler, s.startSymbol, sted.x, sted.y, sted.vinkel)
    }
    if (harSlutt && s.sluttSymbol) {
      const sted = punktVed(p, total)
      tegnPunktSymbol(k, samler, s.sluttSymbol, sted.x, sted.y, sted.vinkel)
    }
  }

  if (bredde > 0 && harFarge) {
    if (altHelt) {
      k.liste.strek(s.farge, omapBane(punkter, lukket), bredde, ende, hjørne)
    } else if (stipletBane.length > 0) {
      k.liste.strek(s.farge, stipletBane, bredde, ende, hjørne)
    }
  }
  tøm(k, samler)
}

function plasserMidSymboler(
  k: Kontekst,
  samler: Samler,
  s: OmapLinjeSymbol,
  p: Polylinje,
  senter: number,
): void {
  if (!s.midSymbol) return
  const antall = Math.max(1, s.midSymbolerPerSted)
  const avstand = s.midSymbolAvstand
  const total = p.s[p.s.length - 1]!
  for (let j = 0; j < antall; j++) {
    const pos = senter + (j - (antall - 1) / 2) * avstand
    if (pos < -1e-6 || pos > total + 1e-6) continue
    const sted = punktVed(p, pos)
    tegnPunktSymbol(k, samler, s.midSymbol, sted.x, sted.y, sted.vinkel)
  }
}

function tegnKontinuerligeMidSymboler(
  k: Kontekst,
  samler: Samler,
  s: OmapLinjeSymbol,
  p: Polylinje,
  erLukket: boolean,
): void {
  const total = p.s[p.s.length - 1]!
  if (total <= 0) return

  // Del polylinja i seksjoner mellom dash-punkter.
  const brudd: number[] = [0]
  for (let i = 1; i < p.x.length - 1; i++) {
    if (p.flagg[i]! & SEKSJON) brudd.push(p.s[i]!)
  }
  brudd.push(total)

  const minstAntall = erLukket ? s.minMidSymbolerLukket : s.minMidSymboler
  for (let bi = 0; bi + 1 < brudd.length; bi++) {
    const fra = brudd[bi]!
    const til = brudd[bi + 1]!
    const lengde = til - fra
    if (lengde <= 0) continue

    const ende = s.endeLengde > 0 ? s.endeLengde : s.segmentLengde / 2
    let n = Math.floor((lengde - 2 * ende) / s.segmentLengde) + 1
    if (n < minstAntall) n = minstAntall
    if (n < 1 && s.visMinstEttSymbol) n = 1
    if (n <= 0) continue

    if (n === 1) {
      plasserMidSymboler(k, samler, s, p, fra + lengde / 2)
    } else {
      const indre = Math.max(0, lengde - 2 * ende)
      const steg = indre / (n - 1)
      const start = (lengde - indre) / 2
      for (let i = 0; i < n; i++) {
        plasserMidSymboler(k, samler, s, p, fra + start + i * steg)
      }
    }
  }
}

function trimPolylinje(p: Polylinje, fra: number, til: number): Polylinje | null {
  if (til <= fra) return null
  const x: number[] = []
  const y: number[] = []
  const fl: number[] = []
  const s0 = punktVed(p, fra)
  x.push(s0.x)
  y.push(s0.y)
  fl.push(0)
  for (let i = 0; i < p.s.length; i++) {
    if (p.s[i]! > fra && p.s[i]! < til) {
      x.push(p.x[i]!)
      y.push(p.y[i]!)
      fl.push(p.flagg[i]!)
    }
  }
  const s1 = punktVed(p, til)
  x.push(s1.x)
  y.push(s1.y)
  fl.push(0)
  return polylinje(x, y, fl)
}

function tegnLinjeKant(
  k: Kontekst,
  kant: OmapLinjeKant,
  hovedBredde: number,
  p: Polylinje,
  side: 1 | -1,
  hjørne: number,
): void {
  if (kant.bredde <= 0 || !k.farger.has(kant.farge)) return
  const avstand = side * (hovedBredde / 2 + kant.forskyvning)
  const o = forskyv(p, avstand)
  if (o.x.length < 2) return
  const kantLinje = polylinje(o.x, o.y)
  const lengde = kantLinje.s[kantLinje.s.length - 1]!
  if (lengde <= 0) return

  const ut: Bane = []
  if (kant.stiplet && kant.streklengde > 0 && kant.mellomrom > 0) {
    const m = strekmønster(lengde, {
      hoved: kant.streklengde,
      ende: kant.streklengde,
      mellomrom: kant.mellomrom,
      sekundært: 0,
      endemellomrom: 0,
      minst: 0,
    })
    if (m.hel) utdrag(kantLinje, 0, lengde, ut)
    else for (const [a, b] of m.streker) utdrag(kantLinje, a, b, ut)
  } else {
    utdrag(kantLinje, 0, lengde, ut)
  }
  if (ut.length > 0) {
    k.liste.strek(kant.farge, ut, kant.bredde, ENDE_BUTT, hjørne)
  }
}

// --- Flatesymboler (inkludert flere mønstre per symbol) ---------------------

function tegnFlate(k: Kontekst, s: OmapFlateSymbol, o: OmapObjekt): void {
  if (o.punkter.length < 3) return
  const bane = omapBane(o.punkter, true)
  if (bane.length === 0) return

  if (s.farge >= 0 && k.farger.has(s.farge)) {
    k.liste.fyll(s.farge, bane, true)
  }

  if (s.mønstre.length === 0) return
  const boks = omriss(bane)
  let ringerCache: Polylinje[] | null = null
  const ringer = () => (ringerCache ??= omapPolylinjer(o.punkter, true))

  for (const m of s.mønstre) {
    if (m.linjeAvstand <= 0) continue
    const vinkel = m.vinkel + (m.roterbar && o.rotasjon ? o.rotasjon : k.symboldreining)
    const opprinnelse = m.roterbar && o.mønsterOpprinnelse ? o.mønsterOpprinnelse : { x: 0, y: 0 }

    if (m.type === 1) {
      if (m.farge < 0 || !k.farger.has(m.farge) || m.linjeBredde <= 0) continue
      const streker: Bane = []
      skravur(boks, vinkel, m.linjeAvstand, m.linjeForskyvning, opprinnelse, streker)
      if (streker.length > 0) {
        k.liste.klipp(m.farge, bane, [
          {
            t: 'strek',
            bane: streker,
            bredde: m.linjeBredde,
            ende: ENDE_BUTT,
            hjørne: HJØRNE_SKÅRET,
          },
        ])
      }
    } else if (m.type === 2 && m.punktAvstand > 0 && harSynligPunkt(m.punktSymbol)) {
      tegnPunktMønster(k, m, m.punktSymbol, bane, boks, ringer, vinkel, opprinnelse)
    }
  }
}

function skravur(
  boks: { minX: number; minY: number; maxX: number; maxY: number },
  vinkel: number,
  avstand: number,
  forskyvning: number,
  opprinnelse: { x: number; y: number },
  ut: Bane,
): void {
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const [x, y] of [
    [boks.minX, boks.minY],
    [boks.maxX, boks.minY],
    [boks.maxX, boks.maxY],
    [boks.minX, boks.maxY],
  ]) {
    const dx = x! - opprinnelse.x
    const dy = y! - opprinnelse.y
    const u = dx * cos + dy * sin
    const v = -dx * sin + dy * cos
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (v < minV) minV = v
    if (v > maxV) maxV = v
  }
  const fra = Math.floor((minV - forskyvning) / avstand)
  const til = Math.ceil((maxV - forskyvning) / avstand)
  if (til - fra > MAKS_MØNSTER_PUNKTER) return
  for (let i = fra; i <= til; i++) {
    const v = i * avstand + forskyvning
    ut.push(
      FLYTT,
      opprinnelse.x + minU * cos - v * sin,
      opprinnelse.y + minU * sin + v * cos,
      LINJE,
      opprinnelse.x + maxU * cos - v * sin,
      opprinnelse.y + maxU * sin + v * cos,
    )
  }
}

function tegnPunktMønster(
  k: Kontekst,
  m: OmapFlateMønster,
  punktSym: OmapPunktSymbol,
  bane: Bane,
  boks: { minX: number; minY: number; maxX: number; maxY: number },
  hentRinger: () => Polylinje[],
  vinkel: number,
  opprinnelse: { x: number; y: number },
): void {
  const cos = Math.cos(vinkel)
  const sin = Math.sin(vinkel)
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  const marg = Math.max(m.punktAvstand, m.linjeAvstand)
  for (const [x, y] of [
    [boks.minX - marg, boks.minY - marg],
    [boks.maxX + marg, boks.minY - marg],
    [boks.maxX + marg, boks.maxY + marg],
    [boks.minX - marg, boks.maxY + marg],
  ]) {
    const dx = x! - opprinnelse.x
    const dy = y! - opprinnelse.y
    const u = dx * cos + dy * sin
    const v = -dx * sin + dy * cos
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (v < minV) minV = v
    if (v > maxV) maxV = v
  }

  const radFra = Math.floor((minV - m.linjeForskyvning) / m.linjeAvstand)
  const radTil = Math.ceil((maxV - m.linjeForskyvning) / m.linjeAvstand)
  const kolFra = Math.floor((minU - m.langsForskyvning) / m.punktAvstand)
  const kolTil = Math.ceil((maxU - m.langsForskyvning) / m.punktAvstand)
  if ((radTil - radFra + 1) * (kolTil - kolFra + 1) > MAKS_MØNSTER_PUNKTER) return

  const ringer = hentRinger()
  const klippet = m.klipp === 0
  const samler = new Samler()

  for (let rad = radFra; rad <= radTil; rad++) {
    const v = rad * m.linjeAvstand + m.linjeForskyvning
    for (let kol = kolFra; kol <= kolTil; kol++) {
      const u = kol * m.punktAvstand + m.langsForskyvning
      const x = opprinnelse.x + u * cos - v * sin
      const y = opprinnelse.y + u * sin + v * cos
      if (!klippet && !innenfor(ringer, x, y)) continue
      if (klippet && !innenfor(ringer, x, y)) {
        const nær =
          x >= boks.minX - marg &&
          x <= boks.maxX + marg &&
          y >= boks.minY - marg &&
          y <= boks.maxY + marg
        if (!nær) continue
      }
      tegnPunktSymbol(k, samler, punktSym, x, y, m.roterbar ? vinkel : k.symboldreining)
    }
  }

  if (klippet) {
    for (const [farge, innhold] of samler.perFarge()) {
      if (innhold.length > 0) k.liste.klipp(farge, bane, innhold)
    }
  } else {
    tøm(k, samler)
  }
}

// --- Tekstsymboler ----------------------------------------------------------

function tegnTekst(k: Kontekst, s: OmapTekstSymbol, o: OmapObjekt): void {
  if (!o.tekst || !o.punkter[0] || !k.farger.has(s.farge)) return
  const p = o.punkter[0]
  const linjer = o.tekst.replace(/\r\n/g, '\n').split('\n')
  const størrelse = s.skriftStørrelse
  const linjeavstand = størrelse * Math.max(0.8, s.linjeAvstand || 1)
  const juster: 'venstre' | 'midt' | 'høyre' =
    o.hJuster === 1 ? 'midt' : o.hJuster === 2 ? 'høyre' : 'venstre'
  const vinkel = tekstvinkel(s.roterbar ? o.rotasjon : 0, k.tekstdreining)

  // Vertikal justering relativt til ankerpunktet (0 grunnlinje, 1 topp, 2 midt, 3 bunn).
  const høyde = (linjer.length - 1) * linjeavstand + størrelse * 0.72
  let dy = 0
  if (o.vJuster === 1) dy = -størrelse * 0.72
  else if (o.vJuster === 2) dy = høyde / 2 - størrelse * 0.72
  else if (o.vJuster === 3) dy = (linjer.length - 1) * linjeavstand

  const x = p.x - dy * Math.sin(vinkel)
  const y = p.y + dy * Math.cos(vinkel)
  k.liste.tekst(s.farge, {
    x,
    y,
    vinkel,
    størrelse,
    linjeavstand,
    linjer,
    fet: s.fet,
    kursiv: s.kursiv,
    juster,
  })
}
