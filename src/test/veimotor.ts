import { vi } from 'vitest'
import type { Veivalgsmotor } from '../components/veivalgHook'

/** En veivalgsmotor uten arbeider: ingenting er regnet, og ingenting venter. */
export function testveimotor(felt: Partial<Veivalgsmotor> = {}): Veivalgsmotor {
  return {
    lovlig: () => undefined,
    strekk: [],
    regner: null,
    venter: false,
    trengerSvar: false,
    feil: null,
    regnPåNytt: vi.fn<() => void>(),
    hvorforIkke: null,
    hentArbeider: () => {
      throw new Error('Ingen arbeider i testene.')
    },
    stigning: { siste: null, fersk: false, grunnlag: '', regner: false, feil: null, regn: vi.fn(async () => null) },
    ...felt,
  }
}
