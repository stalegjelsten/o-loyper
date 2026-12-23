/**
 * Hvordan teksten i et layoutobjekt står i boksen sin: skriftstørrelsen,
 * grunnlinja og hvor hver linje begynner. Ett sted for arket, kartet,
 * forhåndsvisningen av arkmalene og fila til Purple Pen, så de blir like.
 */
import { tekstIBoksen } from './layoutverktoy'
import { skriftbredde } from './trykk/skrifter'
import type { Kartobjekt } from './types'

/** Høyden på versaler og sifre, som andel av skriftstørrelsen. */
export const SIFFERHØYDE = 0.72
export const LINJEAVSTAND = 1.2
/** Det bokstaver som g og p går under grunnlinja, som andel av skriftstørrelsen. */
const UNDER = 0.24

export interface Tekstoppsett {
  størrelse: number
  linjeavstand: number
  /** Fra toppen av boksen ned til den første grunnlinja. */
  grunnlinje: number
  /** Hver linje, med avstanden fra venstre kant av boksen og bredden. */
  linjer: { tekst: string; x: number; bredde: number }[]
}

/**
 * `boks` og svaret er i samme enhet; `arkMm` er en millimeter på arket i den.
 * `linjer` er teksten med plassholderne fylt inn.
 */
export function tekstoppsett(
  o: Pick<Kartobjekt, 'tekst' | 'krymp' | 'juster'> & { skrift?: Partial<NonNullable<Kartobjekt['skrift']>> },
  boks: { bredde: number; høyde: number },
  arkMm: number,
  linjer: string[],
): Tekstoppsett {
  const n = linjer.length
  const lengst = Math.max(1, ...linjer.map((l) => l.length))
  const vidder = linjer.map((l) => skriftbredde(l, o.skrift))
  // Oppgitt høyde er sifferhøyden på arket; uten den fyller teksten boksen.
  let størrelse = o.skrift?.høyde
    ? tekstIBoksen((o.skrift.høyde * arkMm) / SIFFERHØYDE, boks.høyde, n, o.tekst ?? '')
    : Math.min(boks.høyde / n / LINJEAVSTAND, boks.bredde / (lengst * 0.58))
  let grunnlinje = størrelse * 0.85
  if (o.krymp) {
    const vidde = Math.max(...vidder)
    const høyde = (n - 1) * LINJEAVSTAND + SIFFERHØYDE
    if (vidde > 0) størrelse = Math.min(størrelse, boks.bredde / vidde)
    størrelse = Math.min(størrelse, boks.høyde / (høyde + UNDER))
    grunnlinje = (boks.høyde - høyde * størrelse) / 2 + SIFFERHØYDE * størrelse
  }
  return {
    størrelse,
    linjeavstand: størrelse * LINJEAVSTAND,
    grunnlinje,
    linjer: linjer.map((tekst, i) => {
      const bredde = vidder[i]! * størrelse
      const luft = boks.bredde - bredde
      return { tekst, bredde, x: o.juster === 'midt' ? luft / 2 : o.juster === 'slutt' ? luft : 0 }
    }),
  }
}
