/**
 * Når appen trenger posisjonen, og dermed når nettleseren spør om den.
 *
 * Spørsmålet kommer når GPS-en startes (`startGps` i useGps.ts), så den startes
 * først når brukeren gjør noe som bruker posisjonen. Den som bare vil se et
 * klokkeløp, legge løyper eller skrive ut, blir ikke spurt. Det brukeren ber om
 * med en knapp (posisjonsknappen i kartet) eller i en dialog på startsida,
 * starter GPS-en selv.
 */
export interface Gpsbehov {
  /** Avspillingen fra «Se sporene»: publikum ser sporene, aldri seg selv. */
  avspillingsside: boolean
  /** Poster er området som er framme i et løp som er åpnet. */
  iPoster: boolean
  /**
   * Oppsettveiviseren eller spørsmålene et nytt løp åpner med, ligger over
   * Poster. Da er brukeren ikke kommet dit ennå.
   */
  settesOpp: boolean
  /** Kalibreringen står framme. */
  kalibrerer: boolean
  /** Enheten deler posisjonen sin med laget. */
  delerPosisjon: boolean
}

export function trengerGps(b: Gpsbehov): boolean {
  if (b.avspillingsside) return false
  return (b.iPoster && !b.settesOpp) || b.kalibrerer || b.delerPosisjon
}
