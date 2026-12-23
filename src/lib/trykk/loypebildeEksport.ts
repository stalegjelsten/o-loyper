/**
 * Løypene som georefererte bilder, til et kartarkiv: kartet med løypetrykket
 * oppå, ett bilde per løype (og per variant i en gaflet løype) med world-fil
 * og .prj, på arket løypa har i Utskrift. Kartet kan få høyderelieff
 * (alpenglow) under trykket, som kartet til Livelox, se relieff.ts.
 *
 * Sidene er de samme som Livelox får (`liveloxSider`), bare med kartet under
 * og lilla slik løypa skrives ut (`medKart`). Hver løype får sitt eget ark,
 * også når de ellers deler, så hvert bilde har én world-fil.
 */
import { georeferertBilde, type Nedlasting } from '../georefbilde'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import type { Affin } from '../worldfil'
import { liveloxSider, type Liveloxvalg } from './livelox'
import { hentRelieff, type Relieffkilde } from './relieff'
import type { Utskriftsmotor } from './utskriftMotor'

export interface Løypebildevalg extends Omit<Liveloxvalg, 'medKart'> {
  tittel: string
  format: 'png' | 'jpeg'
  dpi: number
  /** Veien fra kartmillimeter til UTM, til world-fila (`tilProjeksjon`). */
  projeksjon: { epsg: number; affin: Affin } | null
  /** Høyderelieff under kartet, med styrken fra 0 til 1 (`RELIEFFSTYRKE`). */
  relieff?: { styrke: number; hent?: typeof fetch } | null
}

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

/** Et navn som går som filnavn: «A/lang» blir «A-lang», som i Livelox-filene. */
function filnavn(navn: string): string {
  return navn.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim()
}

/** Rektangelet rundt alle utsnittene, så terrengmodellen hentes én gang. */
export function rundtAlle(bokser: Boks[]): Boks | null {
  if (bokser.length === 0) return null
  return {
    minX: Math.min(...bokser.map((b) => b.minX)),
    minY: Math.min(...bokser.map((b) => b.minY)),
    maxX: Math.max(...bokser.map((b) => b.maxX)),
    maxY: Math.max(...bokser.map((b) => b.maxY)),
  }
}

export async function løypebildeFiler(
  motor: Pick<Utskriftsmotor, 'arkbilder'>,
  event: EventData,
  paatrykk: Paatrykk,
  valg: Løypebildevalg,
): Promise<{ filer: Nedlasting[]; løyper: number; advarsler: string[] }> {
  if (!motor.arkbilder) throw new Error('Nettleseren kan ikke tegne bildene.')
  const sider = liveloxSider(event, paatrykk, { ...valg, medKart: true })
  if (sider.length === 0) throw new Error('Det er ingen løyper med poster å tegne.')
  const advarsler: string[] = []

  let relieff: Relieffkilde | null = null
  if (valg.relieff) {
    const boks = rundtAlle(sider.flatMap((s) => (s.side.utsnitt ? [s.side.utsnitt] : [])))
    if (!valg.projeksjon || !boks) advarsler.push('Høyderelieffet krever et kart georeferert i UTM, så bildene er uten.')
    else {
      try {
        relieff = await hentRelieff(boks, valg.projeksjon, valg.relieff.styrke, valg.relieff.hent)
      } catch (e) {
        advarsler.push(`Bildene er uten høyderelieff: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
  }

  const filer: Nedlasting[] = []
  const brukt = new Set<string>()
  const tittel = filnavn(valg.tittel) || 'Kart'
  let nedsatt = false
  for (const s of sider) {
    // Én om gangen: terrengmodellen følger med hver side til arbeideren.
    const side = relieff ? { ...s.side, relieff } : s.side
    const r = await motor.arkbilder([side], valg.format, valg.dpi)
    const b = r.bilder[0]
    for (const a of r.advarsler[0] ?? []) advarsler.push(`${s.navn}: ${a}`)
    if (!b) continue
    if (b.dpi < valg.dpi) nedsatt = true
    const grunn = filnavn(`${tittel} ${s.navn}`)
    let navn = grunn
    for (let i = 2; brukt.has(navn.toLowerCase()); i++) navn = `${grunn} (${i})`
    brukt.add(navn.toLowerCase())
    filer.push(...georeferertBilde(navn, valg.format, b.data, valg.projeksjon, b.kart))
  }
  if (nedsatt) advarsler.push('Oppløsningen er satt ned for de største arkene.')
  if (!valg.projeksjon) advarsler.push('Kartet er ikke georeferert i UTM, så bildene har ingen world-fil.')
  return { filer, løyper: sider.length, advarsler }
}
