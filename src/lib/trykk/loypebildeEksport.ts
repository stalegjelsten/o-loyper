/**
 * Løypene som georefererte bilder, til et kartarkiv: kartet med løypetrykket
 * oppå, slik løypa skrives ut, ett bilde per løype på arket den har i Utskrift
 * eller i et eget utsnitt. Bildene har world-fil og .prj, og plasseringen inne
 * i seg (innebygdGeoref.ts). Kartet kan få høyderelieff (alpenglow) under
 * trykket, som kartet til Livelox, se relieff.ts.
 *
 * En gaflet løype har mange varianter, og kan bli bilder på tre måter
 * (`Gaflingsbilder`): ett per variant med postene i de andre greinene tonet ned
 * i greinas farge, så man ser hva de andre løp, ett per variant uten dem, eller
 * ett med alle greinene. Hvilke varianter, er de som er valgt i Utskrift.
 *
 * Med `medUtenLøype` følger kartet uten løype med, like stort som bildene med
 * løypa. Det heter «… .blank», slik DOMA og kartarkivene som følger det,
 * kjenner det igjen, så løypa kan slås av og på der.
 *
 * Sidene er de samme som Livelox får (`liveloxSider`), bare med kartet under
 * og trykket løypa har i Utskrift (`medKart`). Hver løype får sitt eget ark,
 * også når de ellers deler, så hvert bilde har én world-fil.
 */
import { georeferertBilde, type Nedlasting } from '../georefbilde'
import type { Paatrykk } from '../kartnorm'
import type { EventData } from '../types'
import type { Affin } from '../worldfil'
import { filnavn, liveloxSider, unikeNavn, type Liveloxside, type Liveloxvalg } from './livelox'
import type { Sidevalg } from './loypePdf'
import { hentRelieff, type Relieffkilde } from './relieff'
import { samledeAdvarsler, type Arkadvarsel } from './samledeAdvarsler'
import type { Utskriftsmotor } from './utskriftMotor'

export interface Løypebildevalg extends Omit<Liveloxvalg, 'medKart'> {
  tittel: string
  format: 'png' | 'jpeg'
  dpi: number
  /** Veien fra kartmillimeter til UTM, til world-fila (`tilProjeksjon`). */
  projeksjon: { epsg: number; affin: Affin } | null
  /** Høyderelieff under kartet, med styrken fra 0 til 1 (`RELIEFFSTYRKE`). */
  relieff?: { styrke: number; hent?: typeof fetch } | null
  /** Kartet uten løype også: ett felles når alle bildene viser det samme, ellers ett per løype. */
  medUtenLøype?: boolean
}

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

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

/** Kartene uten løype: samme ark som bildene med løypa, uten poster, strekk og postbeskrivelse. */
function utenLøype(sider: Liveloxside[]): { navn: string; side: Sidevalg }[] {
  const blankt = ({ navn, side }: { navn: string; side: Sidevalg }) => {
    const { variant: _variant, andreGreiner: _andre, ...resten } = side
    return { navn, side: { ...resten, løypeId: null, utenLøype: true } }
  }
  const utsnittet = (s: Sidevalg) => JSON.stringify([s.utsnitt, s.papir, s.paatrykk.utskriftsmålestokk])
  if (new Set(sider.map((s) => utsnittet(s.side))).size === 1) return [blankt({ navn: '', side: sider[0]!.side })]
  const perLøype = new Map<string | null, Liveloxside>()
  for (const s of sider) if (!perLøype.has(s.side.løypeId)) perLøype.set(s.side.løypeId, s)
  return [...perLøype.values()].map((s) => blankt({ navn: s.løypenavn, side: s.side }))
}

export async function løypebildeFiler(
  motor: Pick<Utskriftsmotor, 'arkbilder'>,
  event: EventData,
  paatrykk: Paatrykk,
  valg: Løypebildevalg,
): Promise<{ filer: Nedlasting[]; bilder: number; advarsler: string[] }> {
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

  const tittel = filnavn(valg.tittel) || 'Kart'
  const unikt = unikeNavn()
  const alle = [
    ...sider.map((s) => ({ om: s.navn, navn: filnavn(`${tittel} ${s.navn}`), side: s.side })),
    ...(valg.medUtenLøype ? utenLøype(sider) : []).map((s) => ({
      om: 'Kartet uten løype',
      navn: `${filnavn(`${tittel} ${s.navn}`)}.blank`,
      side: s.side,
    })),
  ]
  const filer: Nedlasting[] = []
  const omBildene: Arkadvarsel[] = []
  let bilder = 0
  let nedsatt = false
  for (const s of alle) {
    // Én om gangen: terrengmodellen følger med hver side til arbeideren.
    const side = relieff ? { ...s.side, relieff } : s.side
    const r = await motor.arkbilder([side], valg.format, valg.dpi)
    const b = r.bilder[0]
    for (const tekst of r.advarsler[0] ?? []) omBildene.push({ om: s.om, tekst })
    if (!b) continue
    bilder++
    if (b.dpi < valg.dpi) nedsatt = true
    filer.push(...georeferertBilde(unikt(s.navn), valg.format, b.data, valg.projeksjon, b.kart, b))
  }
  advarsler.push(...samledeAdvarsler(omBildene, alle.length, 'bilder'))
  if (nedsatt) advarsler.push('Oppløsningen er satt ned for de største arkene.')
  if (!valg.projeksjon) advarsler.push('Kartet er ikke georeferert i UTM, så bildene har ingen world-fil.')
  return { filer, bilder, advarsler }
}
