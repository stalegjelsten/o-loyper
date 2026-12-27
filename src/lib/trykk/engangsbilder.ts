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
 * slik det står. Resten av trykket — kartinnholdet (kurvekart og andre
 * kartfiltre), strekbreddene, nordlinjene og fargene — er som i Utskrift.
 */
import { rensLøypefarge } from '../loypefarge'
import type { Fargejustering } from '../fargejustering'
import { kartfaste, objekterIVisningen } from '../layoutverktoy'
import type { Paatrykk } from '../kartnorm'
import type { Kartinfo } from '../kartinfo'
import type { EventData } from '../types'
import { rensKartfilter } from './kartfilter'
import type { Sidevalg } from './loypePdf'
import { endrerNordlinjene, rensNordlinjevalg } from './nordlinjevalg'
import { rensSymboljustering } from './symboljustering'
import {
  layoutForUtskrift,
  omLøypa,
  papirvalg,
  standardvalg,
  utskriftsoppsett,
  type Boks,
  type Trykkvalg,
  type Utskriftsvalg,
} from './utskriftsvalg'

/** Luft rundt postene utenfor arket, i millimeter på arket. */
const LUFT_MM = 15

export interface Engangsvalg {
  /** Utskriftsvalgene som er husket for arrangementet, nøklet som i Utskrift. */
  husket?: Record<string, Utskriftsvalg>
  /** Trykket som gjelder alle løypene (`Utskriftsutgaver.trykk`). En løype med sitt eget, har det i `husket`. */
  trykk?: Trykkvalg
  /** Endringene i kartets farger (`StoredEvent.kartfarger`). */
  fargejustering?: Fargejustering
  /** Kartet er et bilde: det har ingen symboler å sile, bare gråtonene gjelder. */
  raster?: boolean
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
 * Trykket løypa har i Utskrift — sitt eget, ellers det felles — uten det som
 * dekker eller flytter kartet (maskering, dreining, speiling, rundt kart).
 */
export function trykketIBildet(
  løypeId: string,
  v: Utskriftsvalg,
  paatrykk: Paatrykk,
  valg: Pick<Engangsvalg, 'husket' | 'trykk' | 'fargejustering' | 'raster'>,
): Pick<Sidevalg, 'lilla' | 'løypefarge' | 'tynning' | 'filter' | 'symboler' | 'nordlinjer' | 'fargejustering'> {
  const t = valg.husket?.[løypeId]?.trykk ?? valg.trykk
  const løypefarge = rensLøypefarge(t?.løypefarge)
  const farger = {
    ...(løypefarge ? { løypefarge } : {}),
    ...(valg.fargejustering ? { fargejustering: valg.fargejustering } : {}),
  }
  if (!t) return { lilla: v.lilla, ...farger }
  const hele = rensKartfilter(t.filter)
  if (valg.raster) {
    return { lilla: t.lilla, ...(hele?.gråtoner ? { filter: { skjul: [], gråtoner: true } } : {}), ...farger }
  }
  const symboler = rensSymboljustering(t.symboler)
  const nordlinjer = rensNordlinjevalg(t.nordlinjer)
  const tynnes = t.strek !== null && t.strek < paatrykk.kartmålestokk / v.målestokk - 1e-9 && t.grupper.length > 0
  return {
    lilla: t.lilla,
    ...(tynnes && t.strek !== null
      ? {
          tynning: {
            strekforstørrelse: t.strek,
            grupper: t.grupper,
            ...(t.perGruppe ? { perGruppe: t.perGruppe } : {}),
          },
        }
      : {}),
    ...(hele ? { filter: hele } : {}),
    ...(symboler ? { symboler } : {}),
    ...(nordlinjer && endrerNordlinjene(nordlinjer) ? { nordlinjer } : {}),
    ...farger,
  }
}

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
    ...trykketIBildet(løypeId, v, paatrykk, valg),
    ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
    ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
  }
}

/**
 * Løypebildet til klokkeløpene og arrangementene, se lib/loypebilder.ts:
 * hele arket løypa får i Utskrift — kartet, løypetrykket, ramma, tittelen,
 * tegnforklaringen og postbeskrivelsen som står der — slik løperne fikk det
 * i hånda. Arket er det som er husket for løypa på enheten, ellers arket i
 * løypefila, ellers standardarket. Siden har `papir`, så arbeideren tegner
 * hele arket (`løypebilde` i utskrift.worker.ts). Dreining, speiling, rundt
 * kart og maskering er aldri med: bildet skal ligge på kartet slik det står.
 * Uten et ark å legge løypa på: kartfeltet, som `engangsside`.
 */
export function løypebildeside(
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
  let oppsett
  try {
    oppsett = utskriftsoppsett(event, v, paatrykk)
  } catch {
    return engangsside(event, løypeId, paatrykk, valg)
  }
  return {
    event: layoutForUtskrift(event, v, oppsett, paatrykk),
    løypeId,
    paatrykk: { ...paatrykk, utskriftsmålestokk: v.målestokk },
    utsnitt: oppsett.utsnitt,
    papir: oppsett.papir,
    lilla: v.lilla,
    ...(valg.kartinfo ? { kartinfo: valg.kartinfo } : {}),
    ...(valg.løpsdato ? { løpsdato: valg.løpsdato } : {}),
  }
}
