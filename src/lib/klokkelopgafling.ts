/**
 * Gaflede løyper i et klokkeløp: hver gafling blir en egen løype i løpet
 * (`Løpsløype.gafling`), så klokka kan velge den og stemple postene i den.
 * Hvilke som er med, og hvem som skal ha hvilken, avgjøres her. Bare for appen:
 * serveren kjenner gaflingene slik de står i løpet.
 */
import { alleVarianter, harGafling, variantLøype } from './gafling'
import { antallForAlleGreinene, greinsteder, jevntUtvalg } from './gaflingsvalg'
import { type Løpsløype, navnenøkkel, somGafling, type Tildelt } from './klokkelop'
import type { Listeløper } from './loperliste'
import type { Course, EventData } from './types'

/** Flest gaflinger av én løype i et klokkeløp: lista på klokka skal være til å bla i. */
export const MAKS_GAFLINGER = 60
/** Så mange er med til å begynne med, når løypa har flere og ingen er valgt i Utskrift. */
const VANLIG_ANTALL = 8

/** Kodene til gaflingene løypa har. Tom for en løype uten gafling. */
export function gaflingskoder(event: EventData, løype: Course): string[] {
  return harGafling(løype) ? alleVarianter(event, løype).map((v) => v.kode) : []
}

/** `antall` gaflinger der greinene kommer med så likt som mulig, i variantorden. */
export function jevneGaflinger(event: EventData, løype: Course, antall: number): string[] {
  const varianter = alleVarianter(event, løype)
  const valgt = jevntUtvalg(varianter, greinsteder(løype), Math.min(antall, MAKS_GAFLINGER))
  return varianter.filter((v) => valgt.has(v.kode)).map((v) => v.kode)
}

/**
 * Gaflingene som er med i et nytt løp til å begynne med: de løperne har fått i
 * løperlista (`iLista`) og de som skrives ut (`skrevetUt`), siden løperne har
 * de kartene; ellers alle når de er få, og et jevnt utvalg der alle greinene
 * er med.
 */
export function standardGaflinger(
  event: EventData,
  løype: Course,
  skrevetUt: readonly string[] = [],
  iLista: readonly string[] = [],
): string[] {
  const alle = gaflingskoder(event, løype)
  // Er alle krysset av i Utskrift, er det bare utgangspunktet der, og ikke noe valg.
  const valgt = alle.filter((k) => skrevetUt.includes(k))
  const påKart = alle.filter((k) => iLista.includes(k) || (valgt.length < alle.length && valgt.includes(k)))
  if (påKart.length > 0 && påKart.length <= MAKS_GAFLINGER) return påKart
  if (alle.length <= VANLIG_ANTALL) return alle
  const minst = antallForAlleGreinene(alleVarianter(event, løype), greinsteder(løype))
  return jevneGaflinger(event, løype, Math.max(VANLIG_ANTALL, minst))
}

/**
 * Løypene en løype blir i klokkeløpet: den selv, eller én per gafling i
 * `koder`. `bygg` gjør en løype om til det klokka får, eller gir `null`.
 */
export function løpsløyper(
  event: EventData,
  løype: Course,
  koder: readonly string[],
  bygg: (løype: Course) => Løpsløype | null,
): Løpsløype[] {
  if (!harGafling(løype)) {
    const l = bygg(løype)
    return l ? [l] : []
  }
  return koder.flatMap((kode) => {
    const l = bygg(variantLøype(event, løype, kode))
    return l ? [somGafling(l, løype, kode)] : []
  })
}

/** Kodene som er i bruk i løperlista til løypa. */
export function gaflingerILista(løpere: readonly Listeløper[] | undefined): string[] {
  return [...new Set((løpere ?? []).flatMap((l) => l.gafling ?? []))]
}

/**
 * Løperlista som tildelingen i et klokkeløp: løperne som har et navn og en
 * gafling som er med i løpet. Klokka kjenner løperen bare på navnet.
 */
export function tildelingAvLista(løpere: readonly Listeløper[], varianter: readonly Løpsløype[]): Tildelt[] {
  const påKode = new Map(varianter.flatMap((v) => (v.gafling ? [[v.gafling.kode, v.id] as const] : [])))
  return løpere.flatMap(({ id: _id, gafling, ...l }) => {
    const løype = gafling ? påKode.get(gafling) : undefined
    return l.navn && løype ? [{ ...l, løype }] : []
  })
}

/** Tildelingen i et klokkeløp som en løperliste, til å rettes i den samme dialogen. */
export function listaAvTildelingen(tildelt: readonly Tildelt[], varianter: readonly Løpsløype[]): Listeløper[] {
  const kode = new Map(varianter.flatMap((v) => (v.gafling ? [[v.id, v.gafling.kode] as const] : [])))
  return tildelt.flatMap(({ løype, ...t }) => {
    const gafling = kode.get(løype)
    return gafling ? [{ ...t, id: `t:${navnenøkkel(t.navn)}`, gafling }] : []
  })
}
