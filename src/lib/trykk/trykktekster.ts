/** Valgene i «Trykk» med navnene sine, felles for Utskrift og klubbprofilen. */
import { målestokkTekst, VANLIGE_MALESTOKKER } from '../kartnorm'
import type { Lilla } from './loypeTegner'

export const LILLA: { verdi: Lilla; navn: string; hjelp: string }[] = [
  {
    verdi: 'under',
    navn: 'Under kartets streker — anbefalt',
    hjelp:
      'Stier, skrenter og steiner tegnes oppå ringen, slik kartnormen legger opp til. Ser likt ut på alle skrivere.',
  },
  {
    verdi: 'blandet',
    navn: 'Blandet med kartet',
    hjelp:
      'Alt under synes gjennom, men lilla skifter farge etter underlaget — over vann blir den blå.',
  },
  {
    verdi: 'over',
    navn: 'Over alt',
    hjelp: 'Lilla dekker det som ligger under.',
  },
]

export const STREKFORSTØRRELSER = [1.75, 1.5, 1.25, 1.1, 1, 0.9, 0.8]

/** «150 % — som i 1:10 000» når strekene da blir som i en vanlig målestokk. */
export function strekTekst(strek: number, kartmålestokk: number): string {
  const prosent = `${Math.round(strek * 100)} %`
  if (strek === 1) return `${prosent} — som tegnet i ${målestokkTekst(kartmålestokk)}`
  if (strek < 1) return `${prosent} — tynnere enn tegnet`
  const som = Math.round(kartmålestokk / strek)
  return VANLIGE_MALESTOKKER.includes(som) ? `${prosent} — som i ${målestokkTekst(som)}` : prosent
}
