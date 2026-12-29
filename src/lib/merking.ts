import { describeControl } from './iof'
import { utenBuer } from './bueform'
import { legOppslag, legNøkkel, projiser, strekklengdeMm } from './legs'
import { strekkmål } from './strekkmal'
import type { Control, Course, DescriptionEntry, EventData, Merking } from './types'

/**
 * Merket løype, slik den står i postbeskrivelsen.
 *
 * Merkinga tegnes på kartet som stiplet strekk, men løperen leser den også i
 * postbeskrivelsen: en egen rad under posten når løypa er merket ut fra den
 * eller helt fram til neste, og raden til mål, som alltid sier hvor langt det
 * er fra siste post og om veien dit er merket. Radene lages av strekkene — de
 * skrives ikke for hånd — slik Purple Pen gjør.
 */

/** Radene som går over hele bredden, i 2024-nummerering. */
export type Radsymbol =
  /** Følg merket løype ut fra posten. */
  | '15.1'
  /** Følg merket løype mellom postene. */
  | '15.2'
  /** Obligatorisk kryssingspunkt. */
  | '15.3'
  /** Følg merket løype til kartbytte. */
  | '15.5'
  /** Kartbytte uten merking fram til det. */
  | '15.6'
  /** Merket løype fra siste post til mål. */
  | '16.1'
  /** Merket fra innløpet (trakta) til mål. */
  | '16.2'
  /** Ingen merking til mål. */
  | '16.3'

export interface Spesialrad {
  ref: Radsymbol
  /** Avstanden raden oppgir, i hele meter, når den har en. */
  meter?: number
  /** Sant når et kartbytte på post er en kartvending (snu kartet til baksiden). */
  vending?: boolean
  /** Kartbyttet er et nytt drag på samme kart: raden er den samme, teksten sier det. */
  drag?: boolean
}

/** Hva et strekk er merket med, og hvor langt det og merkinga er. */
export interface Strekkmerking {
  merking: Merking
  /** Hele strekket langs knekkene, fra post til post, i meter. */
  lengdeM: number
  /** Den merkede delen i meter. Null når ingenting er merket. */
  merketM: number
}

const målref = (mål: Control): string =>
  mål.descriptions.find((d) => d.box === 'all')?.ref ?? '16.3'

/**
 * Merkinga på strekket mellom to poster.
 *
 * Et mål som sier «merket løype til mål» (16.1) uten at strekket selv er
 * merket, regnes som merket hele veien — Purple Pen leser det slik, og filer
 * derfra har ofte bare målsymbolet.
 */
export function strekkmerking(
  event: EventData,
  fra: Control,
  til: Control,
  courseId?: string,
): Strekkmerking {
  const leg = utenBuer(legOppslag(event.legs ?? [], courseId).get(legNøkkel(fra.id, til.id)), event.controls)
  const meter = (v: number) => (v * event.mapScale) / 1000
  let merking: Merking = leg?.merking ?? 'ingen'
  if (merking === 'ingen' && til.kind === 'finish' && målref(til).startsWith('16.1')) {
    merking = 'hele'
  }

  // Uten merking er strekket så langt som løypa måles; en merking følger streken.
  const løype = merking === 'ingen' ? event.courses.find((c) => c.id === courseId) : undefined
  const mm = løype ? strekkmål(event, løype)(fra, til) : strekklengdeMm(fra, til, leg)
  let merketMm = 0
  if (merking === 'hele') merketMm = mm
  else if (merking !== 'ingen' && leg?.merkeSkille) {
    const langs = projiser([fra, ...leg.bends, til], leg.merkeSkille).langs
    merketMm = merking === 'første-del' ? langs : mm - langs
  }
  return { merking, lengdeM: meter(mm), merketM: meter(merketMm) }
}

/**
 * Avstanden slik den står i en postbeskrivelse: nærmeste ti meter, og nærmeste
 * fem på de korte. Løperen skal ha et tall å løpe etter, ikke en oppmåling.
 */
export function rundMeter(m: number): number {
  if (m <= 0) return 0
  const steg = m < 50 ? 5 : 10
  return Math.max(steg, Math.round(m / steg) * steg)
}

/** Målraden for strekket inn til mål: merkinga, og meterne fra siste post. */
export function målrad(
  event: EventData,
  siste: Control | undefined,
  mål: Control,
  courseId?: string,
): Spesialrad {
  const lagret = målref(mål)
  if (!siste) return { ref: lagret.startsWith('16.1') ? '16.1' : lagret.startsWith('16.2') ? '16.2' : '16.3' }
  const s = strekkmerking(event, siste, mål, courseId)
  const ref: Radsymbol =
    s.merking === 'hele'
      ? '16.1'
      : s.merking === 'siste-del' || lagret.startsWith('16.2')
        ? '16.2'
        : '16.3'
  return { ref, meter: rundMeter(s.lengdeM) }
}

/**
 * Raden som står for selve posten når den ikke er en vanlig post:
 * kryssingspunkt, kartbytte og mål. `null` for poster med vanlig rad.
 */
export function postrad(event: EventData, løype: Course, plass: number): Spesialrad | null {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const post = perId.get(løype.controlIds[plass] ?? '')
  if (!post) return null
  const forrige = plass > 0 ? perId.get(løype.controlIds[plass - 1]!) : undefined
  if (post.kind === 'finish') return målrad(event, forrige, post, løype.id)
  if (post.kind === 'crossing-point') return { ref: '15.3' }
  if (post.kind === 'map-exchange') {
    if (!forrige) return { ref: '15.6' }
    const s = strekkmerking(event, forrige, post, løype.id)
    return s.merking === 'ingen'
      ? { ref: '15.6' }
      : { ref: '15.5', meter: rundMeter(s.merketM || s.lengdeM) }
  }
  return null
}

/**
 * Raden under en post når løypa er merket videre fra den: hele veien til neste
 * post, eller et stykke ut fra posten. Merking inn til mål og kartbytte står i
 * de postenes egne rader, se `postrad`.
 */
export function merkeradEtter(event: EventData, løype: Course, plass: number): Spesialrad | null {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const fra = perId.get(løype.controlIds[plass] ?? '')
  const til = perId.get(løype.controlIds[plass + 1] ?? '')
  if (!fra || !til) return null
  if (til.kind === 'finish' || til.kind === 'map-exchange') return null
  const s = strekkmerking(event, fra, til, løype.id)
  if (s.merking === 'hele') return { ref: '15.2', meter: rundMeter(s.lengdeM) }
  if (s.merking === 'første-del' && s.merketM > 0) return { ref: '15.1', meter: rundMeter(s.merketM) }
  return null
}

const MERKING_TIL_MÅL: Record<'16.1' | '16.2' | '16.3', string> = {
  '16.1': 'merket løype fra siste post',
  '16.2': 'merket fra innløpet',
  '16.3': 'ingen merking fra siste post',
}

/** «150 m», eller «120–150 m» når løypene kommer inn fra ulike poster. */
function meterTekst(meter: number[]): string {
  const ulike = [...new Set(meter.filter((m) => m > 0))].sort((a, b) => a - b)
  if (ulike.length === 0) return ''
  return ulike.length === 1 ? `${ulike[0]} m` : `${ulike[0]}–${ulike.at(-1)} m`
}

/** Strekkene løypene faktisk går, hver bare én gang. */
function strekkILøypene(event: EventData): { fra: Control; til: Control; løype: Course }[] {
  const perId = new Map(event.controls.map((c) => [c.id, c]))
  const sett = new Set<string>()
  const ut: { fra: Control; til: Control; løype: Course }[] = []
  for (const løype of event.courses) {
    for (let i = 1; i < løype.controlIds.length; i++) {
      const fra = perId.get(løype.controlIds[i - 1]!)
      const til = perId.get(løype.controlIds[i]!)
      if (!fra || !til) continue
      const n = legNøkkel(fra.id, til.id)
      if (sett.has(n)) continue
      sett.add(n)
      ut.push({ fra, til, løype })
    }
  }
  return ut
}

/**
 * Det merkinga legger til beskrivelsen av en post, i klartekst: for målet hvor
 * langt det er fra siste post og hvordan veien er merket, og for andre poster
 * merket løype ut fra dem. Tom streng når det ikke er noe å si.
 *
 * Et mål flere løyper kommer inn til fra hver sin post, får spennet i
 * avstandene, og merkinga til den løypa som er merket mest.
 */
export function merkingstekst(event: EventData, post: Control): string {
  const strekk = strekkILøypene(event)
  if (post.kind === 'finish') {
    const rader = strekk
      .filter((s) => s.til.id === post.id)
      .map((s) => målrad(event, s.fra, post, s.løype.id))
    if (rader.length === 0) return ''
    const ref = rader.map((r) => r.ref).sort()[0] as '16.1' | '16.2' | '16.3'
    const meter = meterTekst(rader.map((r) => r.meter ?? 0))
    return [meter && `${meter} fra siste post`, MERKING_TIL_MÅL[ref]].filter(Boolean).join(', ')
  }
  const deler: string[] = []
  for (const s of strekk) {
    if (s.fra.id !== post.id || s.til.kind === 'finish') continue
    const m = strekkmerking(event, s.fra, s.til, s.løype.id)
    const navn = s.til.kind === 'normal' ? `post ${s.til.code ?? ''}`.trim() : null
    if (m.merking === 'hele') {
      deler.push(`merket løype${navn ? ` til ${navn}` : ''}, ${rundMeter(m.lengdeM)} m`)
    } else if (m.merking === 'første-del' && m.merketM > 0) {
      deler.push(`merket løype ${rundMeter(m.merketM)} m ut fra posten`)
    }
  }
  return [...new Set(deler)].join('; ')
}

/**
 * Postbeskrivelsen i klartekst, med merkinga og avstanden til mål når løypa
 * har det. `beskrivelse` er raden som gjelder nå, om den er rettet i felt.
 */
export function beskrivPost(
  event: EventData,
  post: Control,
  beskrivelse: DescriptionEntry[] = post.descriptions,
): string {
  const merking = merkingstekst(event, post)
  if (post.kind === 'finish') return merking ? `Mål – ${merking}` : describeControl(beskrivelse, post.kind)
  const tekst = describeControl(beskrivelse, post.kind)
  if (!merking) return tekst
  const stor = merking.charAt(0).toUpperCase() + merking.slice(1)
  return tekst && tekst !== 'Ingen beskrivelse' ? `${tekst}. ${stor}` : stor
}
