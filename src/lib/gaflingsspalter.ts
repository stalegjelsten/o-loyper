/**
 * Om greinene i en gafling får plass ved siden av hverandre i postlista, som
 * i Purple Pen, eller må stå under hverandre.
 *
 * Ren regning av bredden i piksler: en gafling inne i en grein deler spalta til
 * greina videre, så det er de innerste spaltene som avgjør.
 */
import type { Strukturledd } from './gafling'

/** Smaleste spalte: nummeret («13/14») og en kode på tre sifre ved siden av hverandre. */
export const MINSTE_SPALTE = 72
/** Fra denne bredden er det plass til beskrivelsen og knappene bak koden. */
const VANLIG_SPALTE = 128
/** Fra denne bredden ser en rad ut som i stammen. */
const HEL_BREDDE = 200
/** Det rammene rundt greinene tar av bredden når de står under hverandre. */
const INNRYKK = 48

type Gafling = Extract<Strukturledd, { slag: 'gafling' }>

/** Hvor mye som får plass på en rad: alt, det viktigste, eller bare nummer og kode. */
export type Radplass = 'hel' | 'spalte' | 'smal'

/** Uten en målt bredde (0) tegnes radene som i stammen. */
export function radplass(bredde: number): Radplass {
  return bredde <= 0 || bredde >= HEL_BREDDE ? 'hel' : bredde >= VANLIG_SPALTE ? 'spalte' : 'smal'
}

/** Hvor mange spalter det trengs for å ha alle greinene i `ledd` ved siden av hverandre. */
export function antallSpalter(ledd: readonly Strukturledd[]): number {
  return ledd.reduce(
    (mest, l) => (l.slag === 'gafling' ? Math.max(mest, l.greiner.reduce((n, g) => n + antallSpalter(g.innhold), 0)) : mest),
    1,
  )
}

/**
 * Oppsettet av greinene i en gafling som har `bredde` piksler. En grein med en
 * gafling i seg får en bredere spalte. Er det for trangt, står greinene under
 * hverandre, og en gafling inne i dem kan likevel få spalter.
 */
export function greinoppsett(gafling: Gafling, bredde: number): { spalter: boolean; bredder: number[] } {
  const antall = gafling.greiner.map((g) => antallSpalter(g.innhold))
  const sum = antall.reduce((a, b) => a + b, 0)
  if (bredde / sum >= MINSTE_SPALTE) return { spalter: true, bredder: antall.map((n) => (bredde * n) / sum) }
  return { spalter: false, bredder: antall.map(() => Math.max(0, bredde - INNRYKK)) }
}
