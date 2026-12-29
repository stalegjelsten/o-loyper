/**
 * Hva slags løp det er: et løp der kartnormen skal følges, eller en trening
 * eller et nærløp der det ikke er så viktig. Oppsettveiviseren spør om det
 * (steget «Løpet»), og svaret setter utskriften (normen eller klubbens
 * utskriftsinnstillinger, se lib/trykk/klubbutskrift.ts), trinnene i
 * utsettingen og streng modus.
 *
 * En trening trenger ikke hele stigen: postene settes ut og hentes inn, og
 * koden trenger ikke tastes. Det er bare et utgangspunkt — trinnene og streng
 * modus kan endres som ellers i «Trinn og sjekklister».
 *
 * Ren modul uten React.
 */
import { aktiveSteg, STEG } from './status'
import { STRENG_STANDARD } from './streng'
import { TRENINGSTRINN } from './trinnoppsett'
import type { Postmarkering } from './postmarkering'
import type { ControlState } from './types'

export { TRENINGSTRINN }

export type Løpstype = 'konkurranse' | 'trening'

interface Trinnvalg {
  steg?: ControlState[]
  kontrollAvAnnen?: ControlState[]
  strengModus?: boolean
  strengForAlle?: boolean
}

/** Løpstypen oppsettet svarer til: trening når trinnene og streng modus er en trenings. */
export function løpstypeFor(v: Trinnvalg): Løpstype {
  const trinn = aktiveSteg(v.steg)
  const trening =
    trinn.join() === TRENINGSTRINN.join() && !(v.strengModus ?? STRENG_STANDARD) && v.strengForAlle !== true
  return trening ? 'trening' : 'konkurranse'
}

/**
 * Trinnene et løp ikke har bruk for, etter hva som står ute på postene
 * (lib/postmarkering.ts). Er posten selv et merkebånd, ville «Sett ut
 * merkebånd» og «Sett ut post» vært den samme runden to ganger; og der det
 * ikke står noe ute, er det ingenting å hente inn heller.
 */
const UTEN_TRINN: Partial<Record<Postmarkering, ControlState[]>> = {
  merkebånd: ['merket', 'merke-kontrollert'],
  ingen: ['merket', 'merke-kontrollert', 'innhentet'],
}

/**
 * Trinnene og streng modus for løpstypen. Et løp får hele stigen — utenom det
 * postmarkeringen gjør overflødig — og streng modus på enheten; kravene om en
 * annen blir stående. En trening har alltid de samme trinnene: det er dem
 * startsida kjenner den igjen på (`erTreningstrinn`).
 */
export function trinnFor(type: Løpstype, postmarkering?: Postmarkering | null): Trinnvalg {
  if (type === 'trening') {
    return { steg: [...TRENINGSTRINN], kontrollAvAnnen: [], strengModus: false, strengForAlle: false }
  }
  const uten = (postmarkering && UTEN_TRINN[postmarkering]) ?? []
  return { steg: STEG.filter((s) => !uten.includes(s)), strengModus: STRENG_STANDARD }
}

/**
 * Trinnene når postmarkeringen byttes fra `gammel` til `ny`, eller `null` når
 * de skal stå.
 *
 * Trinnene følger bare med så lenge de er dem løpet begynte med. Har noen
 * valgt dem selv i «Trinn og sjekklister», er det deres valg som gjelder.
 */
export function trinnVedPostmarkering(
  v: Trinnvalg,
  gammel: Postmarkering | null | undefined,
  ny: Postmarkering | null,
): Pick<Trinnvalg, 'steg' | 'kontrollAvAnnen'> | null {
  const type = løpstypeFor(v)
  const nå = aktiveSteg(v.steg).join()
  if (nå !== aktiveSteg(trinnFor(type, gammel).steg).join()) return null
  const steg = aktiveSteg(trinnFor(type, ny).steg)
  if (steg.join() === nå) return null
  // Et trinn som ikke er med, kan ikke kreve noe av noen.
  return v.kontrollAvAnnen
    ? { steg, kontrollAvAnnen: v.kontrollAvAnnen.filter((s) => steg.includes(s)) }
    : { steg }
}
