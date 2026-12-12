/**
 * Bokstavbreddene i Helvetica, i tusendeler av skriftstørrelsen, for tegnene
 * fra mellomrom til tilde.
 */
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
]

const SÆRBREDDER: Record<string, number> = {
  Æ: 1000,
  æ: 889,
  Ø: 778,
  ø: 611,
  ß: 611,
  '\u00a0': 278,
}

/** Bredden på en tekst i Helvetica, som andel av skriftstørrelsen. */
export function tekstbredde(tekst: string, fet = false): number {
  let sum = 0
  for (const tegn of tekst) {
    const sær = SÆRBREDDER[tegn]
    if (sær !== undefined) {
      sum += sær
      continue
    }
    const grunn = tegn.normalize('NFD').charCodeAt(0)
    sum += HELVETICA[grunn - 32] ?? 556
  }
  return (sum / 1000) * (fet ? 1.06 : 1)
}

/** Hvor mye luft hver bokstav og hvert mellomrom får i en tekst. */
export interface Tekstrom {
  størrelse: number
  fet: boolean
  /**
   * Hvor smal skriften er mot Helvetica (Arial Narrow er 0,82): bokstavene
   * trykkes sammen på tvers, ikke i høyden. Uten er den 1.
   */
  smal?: number
  bokstavrom?: number
  ordrom?: number
}

/**
 * Bredden på én linje i kart-millimeter, med bokstav- og ordrommet. Luften
 * etter den siste bokstaven er ikke med, så justeringen går etter det som
 * synes.
 */
export function linjebredde(linje: string, p: Tekstrom): number {
  const tegn = [...linje]
  const mellomrom = tegn.filter((t) => t === ' ').length
  return (
    tekstbredde(linje, p.fet) * p.størrelse * (p.smal ?? 1) +
    (p.bokstavrom ?? 0) * Math.max(0, tegn.length - 1) +
    (p.ordrom ?? 0) * mellomrom
  )
}

/**
 * Hvor smal en skrift er mot Helvetica, etter navnet: Arial Narrow og andre
 * «narrow»- og «condensed»-skrifter har bokstaver som er 82 % så brede.
 */
export function smalhetFor(skrift: string | undefined): number {
  return skrift && /narrow|condensed|\bcond\b|compressed/i.test(skrift) ? 0.82 : 1
}
