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
import type { ControlState } from './types'

export type Løpstype = 'konkurranse' | 'trening'

/** Trinnene en trening eller et nærløp bruker. */
export const TRENINGSTRINN: ControlState[] = ['planlagt', 'utsatt', 'innhentet']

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
 * Trinnene og streng modus for løpstypen. Et løp får hele stigen og streng
 * modus på enheten; kravene om en annen blir stående.
 */
export function trinnFor(type: Løpstype): Trinnvalg {
  return type === 'trening'
    ? { steg: [...TRENINGSTRINN], kontrollAvAnnen: [], strengModus: false, strengForAlle: false }
    : { steg: [...STEG], strengModus: STRENG_STANDARD }
}
