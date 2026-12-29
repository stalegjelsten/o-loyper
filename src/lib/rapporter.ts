/**
 * Rapporter og løypeanalyse for løypeleggeren — tilsvarende Purple Pens
 * Reports-meny (Event Audit, Control & Leg Load, Course Summary, Control
 * Cross-Reference).
 *
 * Rene funksjoner uten React, DOM eller filhåndtering, slik at hvert funn,
 * belastningstall og matrisecelle kan testes isolert og brukes likt i både
 * skjermtabeller, CSV og PDF.
 */

import { kortKode, spesialnumre } from './control'
import { erPoengløype, førsteNummer, poengForPost } from './etikett'
import { allePostIderILøype, alleVarianter, harGafling } from './gafling'
import { filnorm, normForMålestokk, normmål, postringYtreMm } from './kartnorm'
import { utenBuer } from './bueform'
import { legNøkkel, legOppslag, strekklengdeMm } from './legs'
import { strekkmål } from './strekkmal'
import { løypedeler } from './loypedeler'
import { beskrivPost } from './merking'
import type { Control, Course, EventData, Kartsymbol, Leg, Punkt } from './types'

// ---------------------------------------------------------------------------
// Typer
// ---------------------------------------------------------------------------

export type FunnAlvor = 'feil' | 'advarsel' | 'info'

export type FunnKategori =
  | 'duplikat-kode'
  | 'mangler-kode'
  | 'mangler-beskrivelse'
  | 'ubrukt-post'
  | 'tom-løype'
  | 'mangler-start'
  | 'mangler-mål'
  | 'gjentatt-post'
  | 'kort-strekk'
  | 'tette-poster'
  | 'krapp-vinkel'
  | 'forbudt-område'
  | 'utenfor-utsnitt'
  | 'motgående-strekk'
  | 'strekk-gjennom-post'
  | 'lav-kode'
  | 'jevnlange-strekk'
  | 'meldepost-gaflet'

export interface Kvalitetsfunn {
  id: string
  alvor: FunnAlvor
  kategori: FunnKategori
  tittel: string
  detalj: string
  postId?: string
  løypeId?: string
  variant?: string
}

export interface Kvalitetsvalg {
  /** Minste strekklengde i meter før varsling. Standard: 25 m (sprint) / 40 m (skog). */
  minStrekkM?: number
  /** Minste avstand i meter mellom to ulike poster. Standard: 20 m (sprint) / 50 m (skog). */
  tettePosterM?: number
  /** Minste vinkel (grader) mellom inn- og utstrekk på en post (hundebein). Standard: 30°. */
  minVinkelDeg?: number
  /**
   * Postene som er meldeposter (taggen «Meldepost» på poststatusen). Taggen
   * står ikke i løypefila, så den som har statusene, sender dem med.
   */
  meldeposter?: ReadonlySet<string>
}

/**
 * Laveste postkode Løypeleggerboka godtar: kodene skal være over 30, siden
 * de lave numrene er satt av til start, mål og andre enheter i
 * stemplingssystemet.
 */
export const LAVESTE_POSTKODE = 31

/**
 * Jevnlange strekk: når strekklengdene i en løype varierer mindre enn dette
 * (standardavviket delt på snittet), er strekkene for like. Løypeleggerboka
 * (4.1–4.2, 7.3) advarer mot mange poster med nesten like lange strekk, som
 * gjør en langdistanse til en lang mellomdistanse. En vanlig løype ligger
 * godt over 0,4.
 */
export const JEVNLANGE_STREKK_VARIASJON = 0.3

/**
 * …og det lengste strekket må være under så mange ganger det korteste. Et
 * par korte og et par lange strekk er nok variasjon, selv om resten er like.
 */
export const JEVNLANGE_STREKK_SPENN = 2.5

/** Så mange strekk må løypa ha før variasjonen sier noe. */
export const JEVNLANGE_STREKK_MINST = 6

export interface Postbelastning {
  postId: string
  kode: string
  art: Control['kind']
  beskrivelse: string
  løyper: string[]
  løypeIder: string[]
  antallLøyper: number
  /** Forventet deltakerbelastning når deltakertall per løype er oppgitt. */
  deltakere?: number
}

export interface Strekkbelastning {
  fraId: string
  tilId: string
  fraKode: string
  tilKode: string
  lengdeM: number
  løyper: string[]
  løypeIder: string[]
  antallLøyper: number
  motgående: boolean
  motgåendeLøyper: string[]
  deltakere?: number
}

export interface MotgåendePar {
  fraId: string
  tilId: string
  fraKode: string
  tilKode: string
  løyperFrem: string[]
  løyperTilbake: string[]
}

export interface Belastningsrapport {
  poster: Postbelastning[]
  strekk: Strekkbelastning[]
  motgåendePar: MotgåendePar[]
}

export interface LøypeoversiktRad {
  løypeId: string
  navn: string
  undertittel?: string
  /** Antall vanlige poster (uten start/mål/kartutdeling/kryssing). */
  poster: number
  lengdeM: number
  minLengdeM?: number
  maksLengdeM?: number
  stigningM?: number
  snittStrekkM: number
  kortesteStrekkM: number
  lengsteStrekkM: number
  deler: number
  varianter: number
  målestokk: number
}

export interface LøypeoversiktRapport {
  rader: LøypeoversiktRad[]
  totaltLøyper: number
  unikePosterIBruk: number
  ubruktePoster: number
  totaltPostbesøk: number
}

export interface PostmatriseRad {
  postId: string
  kode: string
  art: Control['kind']
  beskrivelse: string
  antallLøyper: number
  /** Én celle per løype i `PostmatriseRapport.løyper`. Tom streng når posten ikke brukes. */
  celler: string[]
}

export interface PostmatriseRapport {
  løyper: { id: string; navn: string }[]
  rader: PostmatriseRad[]
}

// ---------------------------------------------------------------------------
// Felles hjelpere
// ---------------------------------------------------------------------------

/** Kartets målestokkfaktor: meter i terrenget per millimeter på kartet. */
function meterPerMm(event: EventData): number {
  return (event.mapScale > 0 ? event.mapScale : 10000) / 1000
}

/** Kort lesbar etikett for en post (31, S1, F1 osv.). */
function postEtikett(post: Control | undefined, spesial: Map<string, number>): string {
  if (!post) return '?'
  if (post.kind === 'normal') return post.code?.trim() || '(uten kode)'
  return kortKode(post, undefined, spesial.get(post.id) ?? 1)
}

/** Sorterer poster ryddig: start først, vanlige poster etter kode, deretter mål og øvrige. */
function sorterPoster(poster: Control[]): Control[] {
  const orden: Record<Control['kind'], number> = {
    'map-issue': 0,
    start: 1,
    normal: 2,
    'crossing-point': 3,
    finish: 4,
    'map-exchange': 5,
  }
  return [...poster].sort((a, b) => {
    const oa = orden[a.kind] ?? 9
    const ob = orden[b.kind] ?? 9
    if (oa !== ob) return oa - ob
    const ka = a.code ?? ''
    const kb = b.code ?? ''
    return ka.localeCompare(kb, 'nb', { numeric: true })
  })
}

/** Alle reelle sekvenser av post-ider i en løype (én per variant, eller `[controlIds]`). */
function løypeSekvenser(
  event: EventData,
  løype: Course,
): { variant?: string; controlIds: string[] }[] {
  if (harGafling(løype)) {
    const varianter = alleVarianter(event, løype)
    if (varianter.length > 0) {
      return varianter.map((v) => ({ variant: v.kode, controlIds: v.controlIds }))
    }
  }
  return [{ controlIds: løype.controlIds }]
}

/** Strekkets polylinje i kart-mm (inkl. eventuelle knekkpunkter). */
function strekkPunkter(fra: Control, til: Control, leg?: Leg): Punkt[] {
  return [
    { x: fra.x, y: fra.y },
    ...(leg?.bends ?? []),
    { x: til.x, y: til.y },
  ]
}

/**
 * Strekkene langs linja (målt fra starten) som ligger innenfor `radius` fra
 * punktet `c`.
 */
function innenforSirkel(bane: Punkt[], c: Punkt, radius: number): [number, number][] {
  const ut: [number, number][] = []
  let langs = 0
  for (let i = 1; i < bane.length; i++) {
    const a = bane[i - 1]!
    const b = bane[i]!
    const dx = b.x - a.x
    const dy = b.y - a.y
    const A = dx * dx + dy * dy
    const l = Math.sqrt(A)
    if (A > 0) {
      // |a + t·(b−a) − c|² = r², løst for t langs stykket.
      const fx = a.x - c.x
      const fy = a.y - c.y
      const B = 2 * (fx * dx + fy * dy)
      const C = fx * fx + fy * fy - radius * radius
      const disk = B * B - 4 * A * C
      if (disk > 0) {
        const rot = Math.sqrt(disk)
        const t0 = Math.max(0, (-B - rot) / (2 * A))
        const t1 = Math.min(1, (-B + rot) / (2 * A))
        if (t1 > t0) ut.push([langs + t0 * l, langs + t1 * l])
      }
    }
    langs += l
  }
  return ut
}

/** Om klippene i strekket dekker hele stykket `[a, b]` langs det. */
function dekketAvKlipp(leg: Leg | undefined, [a, b]: [number, number]): boolean {
  const klipp = [...(leg?.klipp ?? [])].sort((x, y) => x.fra - y.fra)
  let til = a
  for (const k of klipp) {
    if (k.fra > til + 0.05) break
    til = Math.max(til, k.fra + k.lengde)
    if (til >= b - 0.05) return true
  }
  return false
}

/** Lengde på ett strekk i meter, med knekkpunktene, men ikke buer rundt andre poster. */
function strekkLengdeMeter(
  fra: Control,
  til: Control,
  leg: Leg | undefined,
  mPerMm: number,
  poster: Control[],
): number {
  return strekklengdeMm(fra, til, utenBuer(leg, poster)) * mPerMm
}

// ---------------------------------------------------------------------------
// Geometri for forbudte områder, grenser og vinkler
// ---------------------------------------------------------------------------

/** Standardavviket delt på snittet, eller `null` uten lengder. */
function variasjonskoeffisient(tall: number[]): number | null {
  if (tall.length === 0) return null
  const snitt = tall.reduce((a, b) => a + b, 0) / tall.length
  if (snitt <= 0) return null
  const varians = tall.reduce((a, b) => a + (b - snitt) ** 2, 0) / tall.length
  return Math.sqrt(varians) / snitt
}

/** Vinkelen i grader (0–180) mellom vektorene fra `mid` til `a` og fra `mid` til `b`. */
function vinkelGrader(a: Punkt, mid: Punkt, b: Punkt): number | null {
  const ax = a.x - mid.x
  const ay = a.y - mid.y
  const bx = b.x - mid.x
  const by = b.y - mid.y
  const la = Math.hypot(ax, ay)
  const lb = Math.hypot(bx, by)
  if (la < 1e-6 || lb < 1e-6) return null
  const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))
  return (Math.acos(cos) * 180) / Math.PI
}

/** Krysser linjestykket AB linjestykket CD? Returnerer krysningspunktet, eller null. */
function segmentKryss(a: Punkt, b: Punkt, c: Punkt, d: Punkt): Punkt | null {
  const rX = b.x - a.x
  const rY = b.y - a.y
  const sX = d.x - c.x
  const sY = d.y - c.y
  const denom = rX * sY - rY * sX
  if (Math.abs(denom) < 1e-9) return null
  const qpX = c.x - a.x
  const qpY = c.y - a.y
  const t = (qpX * sY - qpY * sX) / denom
  const u = (qpX * rY - qpY * rX) / denom
  // Litt margin ved t=0 / t=1 så poster som står kloss inntil en grense ikke gir falske utslag.
  if (t > 1e-4 && t < 1 - 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
    return { x: a.x + t * rX, y: a.y + t * rY }
  }
  return null
}

/** Ligger punktet inne i polygonet (even-odd / ray casting)? */
function punktIPolygon(p: Punkt, poly: Punkt[]): boolean {
  if (poly.length < 3) return false
  let inne = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x
    const yi = poly[i]!.y
    const xj = poly[j]!.x
    const yj = poly[j]!.y
    const krysser = yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi
    if (krysser) inne = !inne
  }
  return inne
}

/** Korteste avstand fra punkt `p` til linjestykket `a`–`b`. */
function avstandTilSegment(p: Punkt, a: Punkt, b: Punkt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 < 1e-12) return Math.hypot(p.x - a.x, p.y - a.y)
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Om et krysningspunkt eller en kryssingsseksjon dekker punktet `p`. */
function erLovligKryssing(p: Punkt, kryssinger: Kartsymbol[], marginMm: number): boolean {
  for (const k of kryssinger) {
    if (k.art === 'kryssingspunkt' && k.punkter[0]) {
      if (Math.hypot(k.punkter[0].x - p.x, k.punkter[0].y - p.y) <= marginMm) return true
    } else if (k.art === 'kryssingsseksjon' && k.punkter.length >= 2) {
      for (let i = 1; i < k.punkter.length; i++) {
        if (avstandTilSegment(p, k.punkter[i - 1]!, k.punkter[i]!) <= marginMm) return true
      }
    }
  }
  return false
}

const FORBUDTE_FLATER = new Set<Kartsymbol['art']>([
  'forbudt-område',
  'farlig-område',
  'stengt-område',
])

const SYMBOL_ETIKETT: Partial<Record<Kartsymbol['art'], string>> = {
  'forbudt-område': 'forbudt område',
  'farlig-område': 'farlig område',
  'stengt-område': 'stengt område',
  'forbudt-grense': 'forbudt grense',
}

/** Sjekker om polylinja `bane` krysser eller går inn i et forbudt område/grense. */
function krysserForbudt(
  bane: Punkt[],
  symbol: Kartsymbol,
  kryssinger: Kartsymbol[],
  kryssMarginMm: number,
): boolean {
  if (FORBUDTE_FLATER.has(symbol.art)) {
    const poly = symbol.punkter
    if (poly.length < 3) return false
    for (let s = 1; s < bane.length; s++) {
      const a = bane[s - 1]!
      const b = bane[s]!
      const midt: Punkt = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      if (punktIPolygon(midt, poly)) return true
      for (let i = 0; i < poly.length; i++) {
        const c = poly[i]!
        const d = poly[(i + 1) % poly.length]!
        if (segmentKryss(a, b, c, d)) return true
      }
    }
    return false
  }
  if (symbol.art === 'forbudt-grense') {
    const linje = symbol.punkter
    if (linje.length < 2) return false
    for (let s = 1; s < bane.length; s++) {
      const a = bane[s - 1]!
      const b = bane[s]!
      for (let i = 1; i < linje.length; i++) {
        const treff = segmentKryss(a, b, linje[i - 1]!, linje[i]!)
        if (treff && !erLovligKryssing(treff, kryssinger, kryssMarginMm)) return true
      }
    }
  }
  return false
}

// ---------------------------------------------------------------------------
// 1. Kvalitetskontroll (Event Audit)
// ---------------------------------------------------------------------------

const ALVOR_ORDEN: Record<FunnAlvor, number> = { feil: 0, advarsel: 1, info: 2 }

/**
 * Kjører full kvalitetskontroll på arrangementet — tilsvarende Purple Pens
 * Event Audit. Returnerer funn sortert etter alvorlighetsgrad.
 */
export function kvalitetskontroll(event: EventData, valg: Kvalitetsvalg = {}): Kvalitetsfunn[] {
  const funn: Kvalitetsfunn[] = []
  const mPerMm = meterPerMm(event)
  const norm = filnorm(event.kartnorm, event.mapScale) ?? normForMålestokk(event.mapScale)
  const erSprint = norm === 'issprom'
  const minStrekkM = valg.minStrekkM ?? (erSprint ? 25 : 40)
  const tettePosterM = valg.tettePosterM ?? (erSprint ? 20 : 50)
  const minVinkelDeg = valg.minVinkelDeg ?? 30

  const normMål = normmål({ kartmålestokk: event.mapScale, norm, størrelser: event.symbolforhold })
  const ringRadiusMm = postringYtreMm(normMål) / 2
  const ringDiameterM = ringRadiusMm * 2 * mPerMm
  const kryssMarginMm = Math.max(2.5, ringRadiusMm * 0.9)

  const byId = new Map(event.controls.map((c) => [c.id, c]))
  const spesial = spesialnumre(event.controls)

  // Hvilke poster inngår i minst én løype (inkl. gaflingsgreiner).
  const bruktI = new Map<string, Course[]>()
  for (const løype of event.courses) {
    for (const id of new Set(allePostIderILøype(løype))) {
      bruktI.set(id, [...(bruktI.get(id) ?? []), løype])
    }
  }

  // 1. Dupliserte postkoder og manglende kode / beskrivelse / ubrukte poster.
  const perKode = new Map<string, Control[]>()
  for (const c of event.controls) {
    if (c.kind === 'normal' && c.code?.trim()) {
      const k = c.code.trim()
      perKode.set(k, [...(perKode.get(k) ?? []), c])
    }
  }
  for (const [kode, liste] of perKode) {
    if (liste.length > 1) {
      for (const c of liste) {
        funn.push({
          id: `dup-${c.id}`,
          alvor: 'feil',
          kategori: 'duplikat-kode',
          tittel: `Postkode ${kode} brukes ${liste.length} ganger`,
          detalj: `Flere poster deler koden ${kode}. Løpere kan stemple feil post og likevel få godkjent.`,
          postId: c.id,
        })
      }
    }
  }

  for (const c of event.controls) {
    const løyper = bruktI.get(c.id) ?? []
    if (løyper.length === 0) {
      funn.push({
        id: `ubrukt-${c.id}`,
        alvor: 'info',
        kategori: 'ubrukt-post',
        tittel: `Post ${postEtikett(c, spesial)} er ikke i bruk`,
        detalj: 'Posten står på kartet, men inngår ikke i noen løype.',
        postId: c.id,
      })
      continue
    }
    if (c.kind === 'normal') {
      if (!c.code?.trim()) {
        funn.push({
          id: `ukode-${c.id}`,
          alvor: 'feil',
          kategori: 'mangler-kode',
          tittel: 'Post mangler kode',
          detalj: `Brukes i ${løyper.map((l) => l.name).join(', ')}.`,
          postId: c.id,
          løypeId: løyper[0]?.id,
        })
      }
      const harDetalj = c.descriptions.some(
        (d) => d.box === 'D' && (Boolean(d.ref?.trim()) || Boolean(d.text?.trim())),
      )
      if (!harDetalj) {
        funn.push({
          id: `ubesk-${c.id}`,
          alvor: 'advarsel',
          kategori: 'mangler-beskrivelse',
          tittel: `Post ${postEtikett(c, spesial)} mangler postbeskrivelse`,
          detalj: `Ingen detalj i kolonne D. Brukes i ${løyper.map((l) => l.name).join(', ')}.`,
          postId: c.id,
          løypeId: løyper[0]?.id,
        })
      }
    }
  }

  // Koder under 31: Løypeleggerboka vil ha dem over 30.
  for (const c of event.controls) {
    const kode = c.code?.trim()
    if (c.kind !== 'normal' || !kode || !/^\d+$/.test(kode) || !bruktI.has(c.id)) continue
    if (Number(kode) < LAVESTE_POSTKODE) {
      funn.push({
        id: `lavkode-${c.id}`,
        alvor: 'advarsel',
        kategori: 'lav-kode',
        tittel: `Postkode ${kode} er under ${LAVESTE_POSTKODE}`,
        detalj: `Postkodene skal være over 30. De lave numrene brukes til start, mål og andre enheter i stemplingssystemet.`,
        postId: c.id,
      })
    }
  }

  // 2. Poster svært tett på hverandre (vanlige poster i bruk).
  const vanligeIBruk = event.controls.filter((c) => c.kind === 'normal' && bruktI.has(c.id))
  for (let i = 0; i < vanligeIBruk.length; i++) {
    const a = vanligeIBruk[i]!
    for (let j = i + 1; j < vanligeIBruk.length; j++) {
      const b = vanligeIBruk[j]!
      const avstM = Math.hypot(b.x - a.x, b.y - a.y) * mPerMm
      if (avstM < tettePosterM) {
        funn.push({
          id: `tett-${a.id}-${b.id}`,
          alvor: avstM < ringDiameterM ? 'feil' : 'advarsel',
          kategori: 'tette-poster',
          tittel: `Post ${postEtikett(a, spesial)} og ${postEtikett(b, spesial)} står svært tett (${Math.round(avstM)} m)`,
          detalj:
            avstM < ringDiameterM
              ? `Postringene overlapper (under ${Math.round(ringDiameterM)} m). Vurder å flytte en av postene.`
              : `Under anbefalt minsteavstand på ${tettePosterM} m for ${erSprint ? 'sprint' : 'skog'}.`,
          postId: a.id,
        })
      }
    }
  }

  // 3. Løypevise kontroller: start/mål, gjentatte poster, korte strekk, krappe vinkler,
  //    forbudte områder og poster utenfor utsnittet.
  const alleSymboler = event.symboler ?? []
  const forbudteAlle = alleSymboler.filter(
    (s) => FORBUDTE_FLATER.has(s.art) || s.art === 'forbudt-grense',
  )
  const kryssingerAlle = alleSymboler.filter(
    (s) => s.art === 'kryssingspunkt' || s.art === 'kryssingsseksjon',
  )

  for (const løype of event.courses) {
    const sekvenser = løypeSekvenser(event, løype)
    const førsteSekvens = sekvenser[0]?.controlIds ?? []
    if (førsteSekvens.length === 0) {
      funn.push({
        id: `tom-${løype.id}`,
        alvor: 'advarsel',
        kategori: 'tom-løype',
        tittel: `${løype.name} har ingen poster`,
        detalj: 'Løypa er helt tom.',
        løypeId: løype.id,
      })
      continue
    }

    const harStart = førsteSekvens.some((id) => byId.get(id)?.kind === 'start')
    const harMål = førsteSekvens.some((id) => byId.get(id)?.kind === 'finish')
    if (!harStart) {
      funn.push({
        id: `start-${løype.id}`,
        alvor: 'advarsel',
        kategori: 'mangler-start',
        tittel: `${løype.name} mangler start`,
        detalj: 'Legg inn et startpunkt først i løypa.',
        løypeId: løype.id,
      })
    }
    if (!harMål) {
      funn.push({
        id: `mål-${løype.id}`,
        alvor: 'advarsel',
        kategori: 'mangler-mål',
        tittel: `${løype.name} mangler mål`,
        detalj: 'Legg inn et mål sist i løypa.',
        løypeId: løype.id,
      })
    }

    const erPoeng = erPoengløype(løype)
    const legs = legOppslag(event.legs ?? [], løype.id)
    const forbudte = forbudteAlle.filter((s) => !s.løyper?.length || s.løyper.includes(løype.id))
    const kryssinger = kryssingerAlle.filter(
      (s) => !s.løyper?.length || s.løyper.includes(løype.id),
    )

    // Unngå dupliserte funn på tvers av varianter i samme løype.
    const settGjentatt = new Set<string>()
    const settKort = new Set<string>()
    const settVinkel = new Set<string>()
    const settForbudt = new Set<string>()
    const settGjennom = new Set<string>()

    if (!erPoeng) for (const { variant, controlIds } of sekvenser) {
      const løypeMerkelapp = variant ? `${løype.name} (${variant})` : løype.name

      for (let i = 1; i < controlIds.length; i++) {
        const fraId = controlIds[i - 1]!
        const tilId = controlIds[i]!
        const fra = byId.get(fraId)
        const til = byId.get(tilId)
        if (!fra || !til) continue

        if (fraId === tilId) {
          if (!settGjentatt.has(fraId)) {
            settGjentatt.add(fraId)
            funn.push({
              id: `gjentatt-${løype.id}-${fraId}`,
              alvor: 'feil',
              kategori: 'gjentatt-post',
              tittel: `Post ${postEtikett(fra, spesial)} gjentas rett etter seg selv i ${løypeMerkelapp}`,
              detalj: 'Samme post står to ganger på rad i løypa.',
              postId: fraId,
              løypeId: løype.id,
              variant,
            })
          }
          continue
        }

        const leg = legs.get(legNøkkel(fraId, tilId))
        const lengdeM = strekkLengdeMeter(fra, til, leg, mPerMm, event.controls)
        const strekkNøkkel = `${fraId}|${tilId}`

        // Svært kort strekk (ikke kartutdeling→start).
        const hoppOverKort = fra.kind === 'map-issue' || til.kind === 'map-issue'
        if (!hoppOverKort && lengdeM < minStrekkM && !settKort.has(strekkNøkkel)) {
          settKort.add(strekkNøkkel)
          funn.push({
            id: `kort-${løype.id}-${fraId}-${tilId}`,
            alvor: lengdeM < ringDiameterM ? 'feil' : 'advarsel',
            kategori: 'kort-strekk',
            tittel: `Kort strekk ${postEtikett(fra, spesial)} → ${postEtikett(til, spesial)} (${Math.round(lengdeM)} m) i ${løypeMerkelapp}`,
            detalj:
              lengdeM < ringDiameterM
                ? `Postringene overlapper (under ${Math.round(ringDiameterM)} m).`
                : `Kortere enn anbefalte ${minStrekkM} m.`,
            postId: tilId,
            løypeId: løype.id,
            variant,
          })
        }

        // Forbudt område / forbudt grense.
        if (forbudte.length > 0 && !settForbudt.has(strekkNøkkel)) {
          const bane = strekkPunkter(fra, til, leg)
          const truffet = forbudte.find((s) => krysserForbudt(bane, s, kryssinger, kryssMarginMm))
          if (truffet) {
            settForbudt.add(strekkNøkkel)
            const artTekst = SYMBOL_ETIKETT[truffet.art] ?? 'forbudt område'
            funn.push({
              id: `forbudt-${løype.id}-${fraId}-${tilId}`,
              alvor: 'feil',
              kategori: 'forbudt-område',
              tittel: `Strekk ${postEtikett(fra, spesial)} → ${postEtikett(til, spesial)} krysser ${artTekst}`,
              detalj: `I ${løypeMerkelapp}. Legg inn knekk på strekket, eller flytt post/kryssingspunkt.`,
              postId: fraId,
              løypeId: løype.id,
              variant,
            })
          }
        }
      }

      // Strekk som går gjennom ringen til en annen post i løypa. Linja skal
      // ikke skjule terrenget i ringen, og løperen kan tro at posten er med på
      // strekket. Løypeleggeren må legge inn en knekk rundt posten — eller
      // klippe linja der den går gjennom, om det er bedre.
      const ringposter = [...new Set(controlIds)]
        .map((id) => byId.get(id))
        .filter(
          (c): c is Control =>
            Boolean(c) && (c!.kind === 'normal' || c!.kind === 'start' || c!.kind === 'finish'),
        )
      for (let i = 1; i < controlIds.length; i++) {
        const fraId = controlIds[i - 1]!
        const tilId = controlIds[i]!
        const fra = byId.get(fraId)
        const til = byId.get(tilId)
        if (!fra || !til || fraId === tilId) continue
        const leg = legs.get(legNøkkel(fraId, tilId))
        const bane = strekkPunkter(fra, til, leg)
        for (const post of ringposter) {
          if (post.id === fraId || post.id === tilId) continue
          // En post oppå en av endene (målet ved starten) hører til enden.
          const påEnde = [fra, til].some((e) => Math.hypot(e.x - post.x, e.y - post.y) < 0.01)
          if (påEnde) continue
          const nøkkel = `${fraId}|${tilId}|${post.id}`
          if (settGjennom.has(nøkkel)) continue
          const treff = innenforSirkel(bane, post, ringRadiusMm)
          if (treff.length === 0 || treff.every((t) => dekketAvKlipp(leg, t))) continue
          settGjennom.add(nøkkel)
          funn.push({
            id: `gjennom-${løype.id}-${fraId}-${tilId}-${post.id}`,
            alvor: 'advarsel',
            kategori: 'strekk-gjennom-post',
            tittel: `Strekk ${postEtikett(fra, spesial)} → ${postEtikett(til, spesial)} går gjennom post ${postEtikett(post, spesial)} i ${løypeMerkelapp}`,
            detalj:
              'Linja går gjennom ringen til en annen post. Legg strekket i en bue rundt posten (verktøyet «Bue rundt post», A, i løypeleggeren), eller klipp linja der den går gjennom.',
            postId: fraId,
            løypeId: løype.id,
            variant,
          })
        }
      }

      // Krappe vinkler / hundebein (A → B → C der B er en vanlig post).
      for (let i = 1; i < controlIds.length - 1; i++) {
        const aId = controlIds[i - 1]!
        const bId = controlIds[i]!
        const cId = controlIds[i + 1]!
        if (aId === bId || bId === cId) continue
        const a = byId.get(aId)
        const b = byId.get(bId)
        const c = byId.get(cId)
        if (!a || !b || !c || b.kind !== 'normal') continue
        const vinkelNøkkel = `${aId}|${bId}|${cId}`
        if (settVinkel.has(vinkelNøkkel)) continue

        const innLeg = legs.get(legNøkkel(aId, bId))
        const utLeg = legs.get(legNøkkel(bId, cId))
        const innPunkt = innLeg?.bends.length ? innLeg.bends[innLeg.bends.length - 1]! : a
        const utPunkt = utLeg?.bends.length ? utLeg.bends[0]! : c
        const grader = vinkelGrader(innPunkt, b, utPunkt)
        if (grader !== null && grader < minVinkelDeg) {
          settVinkel.add(vinkelNøkkel)
          funn.push({
            id: `vinkel-${løype.id}-${aId}-${bId}-${cId}`,
            alvor: 'advarsel',
            kategori: 'krapp-vinkel',
            tittel: `Krapp vinkel (${Math.round(grader)}°) ved post ${postEtikett(b, spesial)} i ${løypeMerkelapp}`,
            detalj: `Hundebein: ${postEtikett(a, spesial)} → ${postEtikett(b, spesial)} → ${postEtikett(c, spesial)}. Løpere møtes inn og ut i samme trasé.`,
            postId: bId,
            løypeId: løype.id,
            variant,
          })
        }
      }
    }

    // Jevnlange strekk, i den første varianten. Strekket inn til mål og
    // strekk med kartutdelingen er ikke med: de er korte av andre grunner.
    if (!erPoeng) {
      const lengder: number[] = []
      for (let i = 1; i < førsteSekvens.length; i++) {
        const fra = byId.get(førsteSekvens[i - 1]!)
        const til = byId.get(førsteSekvens[i]!)
        if (!fra || !til || fra.id === til.id) continue
        if (fra.kind === 'map-issue' || til.kind === 'map-issue' || til.kind === 'finish') continue
        lengder.push(strekkLengdeMeter(fra, til, legs.get(legNøkkel(fra.id, til.id)), mPerMm, event.controls))
      }
      const variasjon = variasjonskoeffisient(lengder)
      const spenn = Math.max(...lengder) / Math.max(1, Math.min(...lengder))
      if (
        lengder.length >= JEVNLANGE_STREKK_MINST &&
        variasjon !== null &&
        variasjon < JEVNLANGE_STREKK_VARIASJON &&
        spenn < JEVNLANGE_STREKK_SPENN
      ) {
        const snitt = lengder.reduce((a, b) => a + b, 0) / lengder.length
        funn.push({
          id: `jevn-${løype.id}`,
          alvor: 'info',
          kategori: 'jevnlange-strekk',
          tittel: `${løype.name} har jevnlange strekk`,
          detalj: `${lengder.length} strekk på ${Math.round(Math.min(...lengder))}–${Math.round(Math.max(...lengder))} m (snitt ${Math.round(snitt)} m). Bland korte kartlesingsstrekk med lengre veivalgsstrekk, så løypa får variasjon i tempo og teknikk.`,
          løypeId: løype.id,
        })
      }
    }

    // Meldepost på en gaflet post: ikke alle løperne kommer dit, og meldingen
    // gir ikke et sammenliknbart bilde av løpet. Den skal stå der alle løper.
    if (valg.meldeposter?.size && sekvenser.length > 1) {
      const iAlle = new Set(sekvenser[0]!.controlIds)
      for (const s of sekvenser.slice(1)) {
        const her = new Set(s.controlIds)
        for (const id of iAlle) if (!her.has(id)) iAlle.delete(id)
      }
      for (const id of new Set(sekvenser.flatMap((s) => s.controlIds))) {
        if (!valg.meldeposter.has(id) || iAlle.has(id)) continue
        const c = byId.get(id)
        if (!c) continue
        funn.push({
          id: `meldegaflet-${løype.id}-${id}`,
          alvor: 'advarsel',
          kategori: 'meldepost-gaflet',
          tittel: `Meldepost ${postEtikett(c, spesial)} er gaflet i ${løype.name}`,
          detalj: 'Ikke alle variantene går innom posten. Legg meldeposten på en post alle løper, før eller etter gaflingen.',
          postId: id,
          løypeId: løype.id,
        })
      }
    }

    // Poster utenfor utsnittet (sjekk per del når løypa har kartbytte).
    const deler = løypedeler(event, løype)
    const sjekkUtsnitt = (
      postIder: string[],
      område: { minX: number; minY: number; maxX: number; maxY: number } | undefined,
      delTekst: string,
    ) => {
      if (!område) return
      for (const id of new Set(postIder)) {
        const c = byId.get(id)
        if (!c) continue
        const utenfor =
          c.x < område.minX || c.x > område.maxX || c.y < område.minY || c.y > område.maxY
        if (utenfor) {
          funn.push({
            id: `utsnitt-${løype.id}-${delTekst}-${id}`,
            alvor: 'feil',
            kategori: 'utenfor-utsnitt',
            tittel: `Post ${postEtikett(c, spesial)} ligger utenfor utsnittet i ${løype.name}${delTekst}`,
            detalj: 'Juster utskriftsutsnittet eller flytt posten innenfor kartramma.',
            postId: id,
            løypeId: løype.id,
          })
        }
      }
    }
    // En intervalløype skrives til vanlig ut samlet, på løypas eget ark.
    if (deler.length > 1 && !deler[0]!.drag) {
      for (const d of deler) {
        const område =
          løype.delUtskrift?.[d.del]?.område ??
          løype.utskrift?.område ??
          event.utskrift?.område
        sjekkUtsnitt(d.controlIds, område, ` (Del ${d.del + 1})`)
      }
    } else {
      const område = løype.utskrift?.område ?? event.utskrift?.område
      sjekkUtsnitt(allePostIderILøype(løype), område, '')
    }
  }

  // 4. Motgående strekk (A → B og B → A).
  const bel = belastningsrapport(event)
  for (const par of bel.motgåendePar) {
    funn.push({
      id: `mot-${par.fraId}-${par.tilId}`,
      alvor: 'info',
      kategori: 'motgående-strekk',
      tittel: `Motgående strekk mellom ${par.fraKode} og ${par.tilKode}`,
      detalj: `${par.fraKode} → ${par.tilKode} (${par.løyperFrem.join(', ')}) møter ${par.tilKode} → ${par.fraKode} (${par.løyperTilbake.join(', ')}).`,
      postId: par.fraId,
    })
  }

  return funn.sort((a, b) => {
    const d = ALVOR_ORDEN[a.alvor] - ALVOR_ORDEN[b.alvor]
    if (d !== 0) return d
    return a.kategori.localeCompare(b.kategori) || a.tittel.localeCompare(b.tittel, 'nb')
  })
}

// ---------------------------------------------------------------------------
// 2. Post- og strekkbelastning (Control & Leg Load)
// ---------------------------------------------------------------------------

/**
 * Beregner hvor mange løyper (og ev. forventet antall deltakere) som besøker
 * hver post og hvert rettet strekk, samt hvilke strekk som har motgående trafikk.
 */
export function belastningsrapport(
  event: EventData,
  deltakerePerLøype?: Record<string, number>,
): Belastningsrapport {
  const mPerMm = meterPerMm(event)
  const byId = new Map(event.controls.map((c) => [c.id, c]))
  const spesial = spesialnumre(event.controls)
  const harDeltakere = Boolean(
    deltakerePerLøype && Object.values(deltakerePerLøype).some((n) => Number.isFinite(n) && n > 0),
  )

  const postBruk = new Map<
    string,
    { løyper: string[]; løypeIder: string[]; deltakere: number }
  >()
  const strekkBruk = new Map<
    string,
    {
      fraId: string
      tilId: string
      løyper: string[]
      løypeIder: string[]
      lengdeM: number
      deltakere: number
    }
  >()

  for (const løype of event.courses) {
    const sekvenser = løypeSekvenser(event, løype)
    const antallVarianter = Math.max(1, sekvenser.length)
    const løypeDeltakere = Math.max(0, deltakerePerLøype?.[løype.id] ?? 0)
    const legs = legOppslag(event.legs ?? [], løype.id)

    // Tell hvor mange varianter i denne løypa som inneholder hver post og hvert strekk.
    const postIVariant = new Map<string, number>()
    const strekkIVariant = new Map<string, { fraId: string; tilId: string; antall: number }>()

    for (const { controlIds } of sekvenser) {
      for (const id of new Set(controlIds)) {
        postIVariant.set(id, (postIVariant.get(id) ?? 0) + 1)
      }
      const setteStrekk = new Set<string>()
      if (!erPoengløype(løype)) {
        for (let i = 1; i < controlIds.length; i++) {
          const fraId = controlIds[i - 1]!
          const tilId = controlIds[i]!
          if (fraId === tilId) continue
          const nøkkel = legNøkkel(fraId, tilId)
          if (setteStrekk.has(nøkkel)) continue
          setteStrekk.add(nøkkel)
          const eks = strekkIVariant.get(nøkkel)
          strekkIVariant.set(nøkkel, { fraId, tilId, antall: (eks?.antall ?? 0) + 1 })
        }
      }
    }

    for (const [postId, vAntall] of postIVariant) {
      const oppf = postBruk.get(postId) ?? { løyper: [], løypeIder: [], deltakere: 0 }
      oppf.løyper.push(løype.name)
      oppf.løypeIder.push(løype.id)
      oppf.deltakere += (løypeDeltakere * vAntall) / antallVarianter
      postBruk.set(postId, oppf)
    }

    for (const [nøkkel, { fraId, tilId, antall: vAntall }] of strekkIVariant) {
      const fra = byId.get(fraId)
      const til = byId.get(tilId)
      if (!fra || !til) continue
      const leg = legs.get(nøkkel)
      const eks = strekkBruk.get(nøkkel)
      if (eks) {
        eks.løyper.push(løype.name)
        eks.løypeIder.push(løype.id)
        eks.deltakere += (løypeDeltakere * vAntall) / antallVarianter
      } else {
        strekkBruk.set(nøkkel, {
          fraId,
          tilId,
          løyper: [løype.name],
          løypeIder: [løype.id],
          lengdeM: Math.round(strekkLengdeMeter(fra, til, leg, mPerMm, event.controls)),
          deltakere: (løypeDeltakere * vAntall) / antallVarianter,
        })
      }
    }
  }

  const poster: Postbelastning[] = sorterPoster(event.controls)
    .filter((c) => postBruk.has(c.id))
    .map((c) => {
      const bruk = postBruk.get(c.id)!
      return {
        postId: c.id,
        kode: postEtikett(c, spesial),
        art: c.kind,
        beskrivelse: beskrivPost(event, c),
        løyper: bruk.løyper,
        løypeIder: bruk.løypeIder,
        antallLøyper: bruk.løyper.length,
        ...(harDeltakere ? { deltakere: Math.round(bruk.deltakere) } : {}),
      }
    })
    .sort((a, b) => b.antallLøyper - a.antallLøyper || a.kode.localeCompare(b.kode, 'nb', { numeric: true }))

  const strekk: Strekkbelastning[] = []
  const motgåendePar: MotgåendePar[] = []
  const settPar = new Set<string>()

  for (const [, s] of strekkBruk) {
    const omvendt = strekkBruk.get(legNøkkel(s.tilId, s.fraId))
    const fraKode = postEtikett(byId.get(s.fraId), spesial)
    const tilKode = postEtikett(byId.get(s.tilId), spesial)
    strekk.push({
      fraId: s.fraId,
      tilId: s.tilId,
      fraKode,
      tilKode,
      lengdeM: s.lengdeM,
      løyper: s.løyper,
      løypeIder: s.løypeIder,
      antallLøyper: s.løyper.length,
      motgående: Boolean(omvendt),
      motgåendeLøyper: omvendt?.løyper ?? [],
      ...(harDeltakere ? { deltakere: Math.round(s.deltakere) } : {}),
    })
    if (omvendt) {
      const parNøkkel = s.fraId < s.tilId ? `${s.fraId}|${s.tilId}` : `${s.tilId}|${s.fraId}`
      if (!settPar.has(parNøkkel)) {
        settPar.add(parNøkkel)
        motgåendePar.push({
          fraId: s.fraId,
          tilId: s.tilId,
          fraKode,
          tilKode,
          løyperFrem: s.løyper,
          løyperTilbake: omvendt.løyper,
        })
      }
    }
  }

  strekk.sort(
    (a, b) =>
      Number(b.motgående) - Number(a.motgående) ||
      b.antallLøyper - a.antallLøyper ||
      a.fraKode.localeCompare(b.fraKode, 'nb', { numeric: true }),
  )

  return { poster, strekk, motgåendePar }
}

// ---------------------------------------------------------------------------
// 3. Løypeoversikt (Course Summary)
// ---------------------------------------------------------------------------

/**
 * Samlet tabell over alle løypene: antall poster, lengde, stigning, snitt-,
 * korteste- og lengste strekk, samt antall deler og varianter.
 */
export function løypeoversikt(event: EventData): LøypeoversiktRapport {
  const mPerMm = meterPerMm(event)
  const byId = new Map(event.controls.map((c) => [c.id, c]))
  const standardSkala = event.printScale ?? (event.mapScale > 0 ? event.mapScale : 10000)

  const unikeBrukte = new Set<string>()
  let totaltPostbesøk = 0

  const rader: LøypeoversiktRad[] = event.courses.map((løype) => {
    const mål = strekkmål(event, løype)
    const gafling = harGafling(løype)
    const varianter = gafling ? alleVarianter(event, løype) : []
    const sekvenser =
      varianter.length > 0 ? varianter.map((v) => v.controlIds) : [løype.controlIds]

    for (const id of allePostIderILøype(løype)) {
      if (byId.get(id)?.kind === 'normal') unikeBrukte.add(id)
    }

    const vanligeIPerSekvens = sekvenser.map(
      (seq) => seq.filter((id) => byId.get(id)?.kind === 'normal').length,
    )
    const poster = vanligeIPerSekvens[0] ?? 0
    totaltPostbesøk += poster

    const erPoeng = erPoengløype(løype)
    const strekkLengder: number[] = []
    if (!erPoeng) {
      for (const seq of sekvenser) {
        for (let i = 1; i < seq.length; i++) {
          const fra = byId.get(seq[i - 1]!)
          const til = byId.get(seq[i]!)
          if (!fra || !til || fra.id === til.id) continue
          if (fra.kind === 'map-issue' || til.kind === 'map-issue') continue
          strekkLengder.push(mål(fra, til) * mPerMm)
        }
      }
    }

    const snittStrekkM =
      strekkLengder.length > 0
        ? Math.round(strekkLengder.reduce((s, n) => s + n, 0) / strekkLengder.length)
        : 0
    const kortesteStrekkM = strekkLengder.length > 0 ? Math.round(Math.min(...strekkLengder)) : 0
    const lengsteStrekkM = strekkLengder.length > 0 ? Math.round(Math.max(...strekkLengder)) : 0

    const variantLengder = varianter.map((v) => v.lengdeM)
    const minLengdeM = variantLengder.length > 1 ? Math.min(...variantLengder) : undefined
    const maksLengdeM = variantLengder.length > 1 ? Math.max(...variantLengder) : undefined
    const lengdeM = erPoeng
      ? 0
      : variantLengder.length > 0
        ? Math.round(variantLengder.reduce((s, n) => s + n, 0) / variantLengder.length)
        : løype.lengthM

    const alleDeler = løypedeler(event, løype)
    const deler = alleDeler[0]?.drag ? 1 : alleDeler.length

    return {
      løypeId: løype.id,
      navn: løype.name,
      ...(løype.undertittel ? { undertittel: løype.undertittel } : {}),
      poster,
      lengdeM,
      ...(minLengdeM !== undefined && maksLengdeM !== undefined && minLengdeM !== maksLengdeM
        ? { minLengdeM, maksLengdeM }
        : {}),
      ...(løype.climbM ? { stigningM: løype.climbM } : {}),
      snittStrekkM,
      kortesteStrekkM,
      lengsteStrekkM,
      deler,
      varianter: varianter.length,
      målestokk: løype.utskrift?.målestokk ?? standardSkala,
    }
  })

  const totaltVanlige = event.controls.filter((c) => c.kind === 'normal').length

  return {
    rader,
    totaltLøyper: event.courses.length,
    unikePosterIBruk: unikeBrukte.size,
    ubruktePoster: Math.max(0, totaltVanlige - unikeBrukte.size),
    totaltPostbesøk,
  }
}

// ---------------------------------------------------------------------------
// 4. Postmatrise (Control Cross-Reference)
// ---------------------------------------------------------------------------

/**
 * Matrise over hvilke løyper som bruker hvilke poster, med postnummeret i hver
 * løype (eller `S` / `M` / `K` / `×` for spesialposter).
 */
export function postmatrise(
  event: EventData,
  valg: { inkluderUbrukte?: boolean } = {},
): PostmatriseRapport {
  const byId = new Map(event.controls.map((c) => [c.id, c]))
  const spesial = spesialnumre(event.controls)
  const løyper = event.courses.map((c) => ({ id: c.id, navn: c.name }))

  // For hver løype: finn alle postnumre (eller merke) hver post har i løypa.
  const perLøype = event.courses.map((løype) => {
    const numre = new Map<string, Set<string>>()
    const leggTil = (id: string, merke: string) => {
      let sett = numre.get(id)
      if (!sett) {
        sett = new Set()
        numre.set(id, sett)
      }
      sett.add(merke)
    }

    const erPoeng = erPoengløype(løype)
    const startNr = førsteNummer(løype)
    for (const { controlIds } of løypeSekvenser(event, løype)) {
      let nr = startNr - 1
      for (const id of controlIds) {
        const c = byId.get(id)
        if (!c) continue
        if (c.kind === 'normal') {
          nr++
          if (erPoeng) {
            const p = poengForPost(løype, id)
            leggTil(id, p !== undefined ? `${p}p` : '✓')
          } else {
            leggTil(id, String(nr))
          }
        } else if (c.kind === 'start') {
          leggTil(id, 'S')
        } else if (c.kind === 'finish') {
          leggTil(id, 'M')
        } else if (c.kind === 'map-issue') {
          leggTil(id, 'K')
        } else if (c.kind === 'crossing-point') {
          leggTil(id, '×')
        } else if (c.kind === 'map-exchange') {
          leggTil(id, 'B')
        }
      }
    }
    return numre
  })

  const rader: PostmatriseRad[] = []
  for (const post of sorterPoster(event.controls)) {
    const celler = perLøype.map((kart) => {
      const sett = kart.get(post.id)
      if (!sett || sett.size === 0) return ''
      return [...sett]
        .sort((a, b) => a.localeCompare(b, 'nb', { numeric: true }))
        .join('/')
    })
    const antallLøyper = celler.filter(Boolean).length
    if (antallLøyper === 0 && !valg.inkluderUbrukte) continue
    rader.push({
      postId: post.id,
      kode: postEtikett(post, spesial),
      art: post.kind,
      beskrivelse: beskrivPost(event, post),
      antallLøyper,
      celler,
    })
  }

  return { løyper, rader }
}
