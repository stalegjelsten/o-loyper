/**
 * Bildene av engangsløypene, se lib/engangsloype.ts: hver løype tegnet på
 * kartet slik utskriften gjør det — de samme symbolene, numrene, strekkene,
 * kuttene og de hvite feltene som dekker terreng — men uten arket rundt
 * (ramme, tittel, tegnforklaring, postbeskrivelse og marg). Bare kartfeltet:
 * utsnittet løypa får på arket i Utskrift (det som er husket for løypa på
 * enheten, ellers arket i løypefila, ellers standardarket), utvidet så alle
 * postene står med luft rundt.
 *
 * Bildet tegnes i utskriftsarbeideren (`Utskriftsmotor.løypebilde`) med
 * `ENGANGSBILDE_PX_PER_MM` og hjørnene regnet gjennom georefereringen som
 * gjelder, så kartarkivet kan legge det rett på et bakgrunnskart. Dreining,
 * speiling, rundt kart og maskering er aldri med: bildet skal ligge på kartet
 * slik det står.
 */
import { kartfaste, objekterIVisningen } from '../layoutverktoy'
import type { Paatrykk } from '../kartnorm'
import type { Kartinfo } from '../kartinfo'
import type { EventData } from '../types'
import type { Sidevalg } from './loypePdf'
import {
  layoutForUtskrift,
  omLøypa,
  papirvalg,
  standardvalg,
  utskriftsoppsett,
  type Boks,
  type Utskriftsvalg,
} from './utskriftsvalg'

/** Luft rundt postene utenfor arket, i millimeter på arket. */
const LUFT_MM = 15

export interface Engangsvalg {
  /** Utskriftsvalgene som er husket for arrangementet, nøklet som i Utskrift. */
  husket?: Record<string, Utskriftsvalg>
  kartinfo?: Kartinfo | null
  løpsdato?: string | null
}

const samlet = (a: Boks, b: Boks | null): Boks =>
  b
    ? {
        minX: Math.min(a.minX, b.minX),
        minY: Math.min(a.minY, b.minY),
        maxX: Math.max(a.maxX, b.maxX),
        maxY: Math.max(a.maxY, b.maxY),
      }
    : a

/**
 * Det som tegnes for løypa: siden med kartfeltet som utsnitt, og bare
 * layouten som ligger på kartet (`kartfaste`: korridorer og hvite felt som
 * dekker terreng i løypa). Null når løypa ikke finnes eller ikke har noe å
 * legge et utsnitt rundt.
 */
export function engangsside(
  event: EventData,
  løypeId: string,
  paatrykk: Paatrykk,
  valg: Engangsvalg = {},
): Sidevalg | null {
  if (!event.courses.some((c) => c.id === løypeId)) return null
  const husket = valg.husket?.[løypeId]
  const gyldig = husket && papirvalg(event, løypeId).includes(husket.papir) ? husket : undefined
  const v: Utskriftsvalg = { ...(gyldig ?? standardvalg(event, løypeId, paatrykk)), løypeId }
  delete v.variant
  delete v.del
  delete v.felt
  delete v.egetArk
  const forstørrelse = paatrykk.kartmålestokk / v.målestokk
  const rundt = omLøypa(event, løypeId)
  const luft = LUFT_MM / forstørrelse
  const medLuft = rundt
    ? { minX: rundt.minX - luft, minY: rundt.minY - luft, maxX: rundt.maxX + luft, maxY: rundt.maxY + luft }
    : null
  let utsnitt: Boks | null = medLuft
  let utskrift = event
  try {
    const oppsett = utskriftsoppsett(event, v, paatrykk)
    utsnitt = samlet(oppsett.utsnitt, medLuft)
    // Layouten står der den står i utskriften (skalert for en annen målestokk).
    utskrift = layoutForUtskrift(event, v, oppsett, paatrykk)
  } catch {
    // Uten et ark å legge løypa på: utsnittet rundt postene.
  }
  if (!utsnitt || !(utsnitt.maxX > utsnitt.minX) || !(utsnitt.maxY > utsnitt.minY)) return null
  const påKartet = kartfaste(objekterIVisningen(utskrift.objekter, løypeId), løypeId)
  return {
    event: { ...utskrift, objekter: (utskrift.objekter ?? []).filter((o) => påKartet.has(o.id)) },
    løypeId,
    paatrykk: { ...paatrykk, utskriftsmålestokk: v.målestokk },
    utsnitt,
    lilla: v.lilla,
    ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
    ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
  }
}
