/// <reference lib="webworker" />
import { finnLovligVei, henterNett, lesHinderkart, type Hinderkart, type Løypehindre, type Veiende } from './hinderkart'
import { fordelStigning, høydeprofil, stigningsfeil, type Høydemodell, type Strekkstigning } from './stigning'
import { hentDtm, lesDtm, relieffEpsg, rutestørrelse, utmRundt } from './trykk/relieff'
import { finnVeiforslag, finnVeiGjennom, SLAKK_M, type Veiforslag } from './veiforslag'
import type { Affin } from './worldfil'
import type { Boks, Punkt } from './types'

/**
 * Regner korteste lovlige vei, veivalgene og stigning utenfor hovedtråden. Kartet leses
 * første gang en vei skal regnes, og holdes lest så lenge arbeideren lever;
 * høydene likeså, så et veivalg som endres, ikke henter dem på nytt.
 */

/** Ett strekk som skal regnes. En merket del ligger fast, og veien søkes fra enden av den. */
export interface Strekkoppgave {
  id: string
  fra: Veiende
  til: Veiende
  /** Den merkede delen ut fra posten eller inn mot den neste, med begge endene. */
  merket?: { ende: 'fra' | 'til'; bane: Punkt[] }
  /** Punktene veivalget går innom. Uten feltet er det korteste lovlige vei som regnes. */
  via?: Punkt[]
}

export type Veivalgsforespørsel =
  | { slag: 'kart'; id: number; buffer: ArrayBuffer }
  | { slag: 'veier'; id: number; oppgaver: Strekkoppgave[]; hindre: Løypehindre; meterPerMm: number }
  | { slag: 'forslag'; id: number; oppgave: Strekkoppgave; hindre: Løypehindre; meterPerMm: number }
  | { slag: 'avbryt'; id: number }
  | {
      slag: 'stigning'
      id: number
      epsg: number
      affin: Affin
      /** Banene, én per strekk. En som ikke står i `rekker`, utvider bare området. */
      baner: Punkt[][]
      /** Strekkene i hver variant av løypa, som plasser i `baner`. */
      rekker: number[][]
    }

export type Veivalgssvar =
  | { id: number; ok: true; slag: 'kart' }
  | { id: number; ok: true; slag: 'vei'; strekk: string; vei: { punkter: Punkt[]; mm: number } | null }
  | { id: number; ok: true; slag: 'forslag'; forslag: Veiforslag[] }
  | { id: number; ok: true; slag: 'ferdig' }
  | { id: number; ok: true; slag: 'stigning'; varianter: Strekkstigning[][] }
  | { id: number; ok: false; error: string }

const svar = (s: Veivalgssvar) => self.postMessage(s)

let kart: Promise<Hinderkart> | null = null
const avbrutt = new Set<number>()
/** Slipper til meldingene som venter, så et søk kan avbrytes mellom to strekk. */
const pust = () => new Promise<void>((ferdig) => setTimeout(ferdig, 0))

type Vei = { punkter: Punkt[]; mm: number }

/** Vinduene av ruter for veivalgene. De huskes, så lengdene følger med mens en post dras. */
let hentNett = henterNett(3)
let hentForslagsnett = henterNett(2)

/** Søker fra enden av den merkede delen, som ligger fast, og setter den på veien. */
function utenomMerket(o: Strekkoppgave, søk: (fra: Veiende, til: Veiende) => Vei | null): Vei | null {
  if (!o.merket) return søk(o.fra, o.til)
  const { ende, bane } = o.merket
  const skille = { punkt: ende === 'fra' ? bane[bane.length - 1]! : bane[0]! }
  const vei = ende === 'fra' ? søk(skille, o.til) : søk(o.fra, skille)
  return vei && medMerket(o.merket, vei)
}

const medMerket = <V extends Vei>({ ende, bane }: NonNullable<Strekkoppgave['merket']>, vei: V): V => ({
  ...vei,
  punkter: ende === 'fra' ? [...bane.slice(1), ...vei.punkter] : [...vei.punkter, ...bane.slice(0, -1)],
})

function regn(k: Hinderkart, o: Strekkoppgave, hindre: Løypehindre, meterPerMm: number): Vei | null {
  const { via } = o
  return utenomMerket(o, (fra, til) =>
    via ? finnVeiGjennom(k, fra, via, til, hindre, SLAKK_M / meterPerMm, hentNett) : finnLovligVei(k, fra, til, hindre),
  )
}

function foreslå(k: Hinderkart, o: Strekkoppgave, hindre: Løypehindre, meterPerMm: number): Veiforslag[] {
  const { merket } = o
  const [fra, til]: [Veiende, Veiende] = !merket
    ? [o.fra, o.til]
    : merket.ende === 'fra'
      ? [{ punkt: merket.bane[merket.bane.length - 1]! }, o.til]
      : [o.fra, { punkt: merket.bane[0]! }]
  const forslag = finnVeiforslag(k, fra, til, hindre, meterPerMm, undefined, hentForslagsnett)
  return merket ? forslag.map((f) => medMerket(merket, f)) : forslag
}

let høyder: (Høydemodell & { epsg: number }) | null = null
/** Holder en stor løype innenfor det en telefon har plass til: 16 MB høyder. */
const MAKS_HØYDER = 4_000_000

const rommer = (stor: Boks, liten: Boks) =>
  stor.minX <= liten.minX && stor.minY <= liten.minY && stor.maxX >= liten.maxX && stor.maxY >= liten.maxY

async function høydemodell(epsg: number, affin: Affin, baner: Punkt[][]): Promise<Høydemodell> {
  const boks = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const p of baner.flat()) {
    boks.minX = Math.min(boks.minX, p.x)
    boks.minY = Math.min(boks.minY, p.y)
    boks.maxX = Math.max(boks.maxX, p.x)
    boks.maxY = Math.max(boks.maxY, p.y)
  }
  if (høyder && høyder.epsg === epsg && rommer(høyder.utm, utmRundt(boks, affin, 2))) return { ...høyder, affin }
  const sone = relieffEpsg(epsg)
  if (!sone) throw new Error('Kartet må være georeferert i UTM 32, 33 eller 35 for å regne stigningen.')
  // Litt luft rundt, så et veivalg som flyttes, ikke trenger nye høyder. Det som
  // alt er hentet, er med i det nye, ellers ble de byttet fram og tilbake.
  const nye = utmRundt(boks, affin, 100)
  const før = høyder?.epsg === epsg ? høyder.utm : nye
  const begge = {
    minX: Math.min(nye.minX, før.minX),
    minY: Math.min(nye.minY, før.minY),
    maxX: Math.max(nye.maxX, før.maxX),
    maxY: Math.max(nye.maxY, før.maxY),
  }
  const utm = (begge.maxX - begge.minX) * (begge.maxY - begge.minY) <= MAKS_HØYDER ? begge : nye
  let hentet: Awaited<ReturnType<typeof hentDtm>>
  try {
    hentet = await hentDtm(sone, utm, rutestørrelse(utm, MAKS_HØYDER))
  } catch (e) {
    const grunn = e instanceof Error && e.message.startsWith('Kartverket') ? ` ${e.message}` : ' Er du på nett?'
    throw new Error(`Fikk ikke hentet høydene fra Kartverket.${grunn}`)
  }
  høyder = { epsg, utm, ruter: lesDtm(hentet.tiff), affin }
  return høyder
}

self.onmessage = async (ev: MessageEvent<Veivalgsforespørsel>) => {
  const d = ev.data
  try {
    if (d.slag === 'avbryt') {
      avbrutt.add(d.id)
      return
    }
    if (d.slag === 'kart') {
      kart = lesHinderkart(d.buffer)
      hentNett = henterNett(3)
      hentForslagsnett = henterNett(2)
      await kart
      svar({ id: d.id, ok: true, slag: 'kart' })
      return
    }
    if (d.slag === 'veier') {
      if (!kart) throw new Error('Kartet er ikke lest.')
      const k = await kart
      for (const o of d.oppgaver) {
        if (avbrutt.has(d.id)) break
        svar({ id: d.id, ok: true, slag: 'vei', strekk: o.id, vei: regn(k, o, d.hindre, d.meterPerMm) })
        await pust()
      }
      avbrutt.delete(d.id)
      svar({ id: d.id, ok: true, slag: 'ferdig' })
      return
    }
    if (d.slag === 'forslag') {
      if (!kart) throw new Error('Kartet er ikke lest.')
      svar({ id: d.id, ok: true, slag: 'forslag', forslag: foreslå(await kart, d.oppgave, d.hindre, d.meterPerMm) })
      return
    }
    const modell = await høydemodell(d.epsg, d.affin, d.baner)
    // En bane som ikke står i noen rekke, sier bare hvor høydene skal hentes.
    const brukt = new Set(d.rekker.flat())
    const profiler = d.baner.map((b, i) => (brukt.has(i) ? høydeprofil(modell, b) : new Float32Array()))
    const feil = stigningsfeil(profiler)
    if (feil) throw new Error(feil)
    svar({ id: d.id, ok: true, slag: 'stigning', varianter: d.rekker.map((r) => fordelStigning(r.map((i) => profiler[i]!))) })
  } catch (e) {
    svar({ id: d.id, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
