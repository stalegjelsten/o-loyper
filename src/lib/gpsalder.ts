/**
 * Hvor gammel en GPS-posisjon kan være før den ikke lenger er til å stole på.
 *
 * Nettleseren sier ikke fra når posisjonen slutter å komme: telefonen har
 * ligget låst i lomma, eller mistet fiksen under trærne, og appen sitter igjen
 * med den siste den fikk. Brukes den til å stedfeste en post, er
 * «dokumentasjonen» et sted løypeleggeren sto for tre hundre meter siden — og
 * en stedfesting man ikke kan stole på, er en man må sjekke hver gang.
 *
 * Alderen måles fra da appen fikk posisjonen, ikke fra tidsstempelet i den:
 * det er satt av GPS-brikken, og klokka der er ikke alltid telefonens.
 */
export const GPS_MAKS_ALDER_MS = 30_000

/** Om en posisjon mottatt `mottatt` fortsatt gjelder ved `nå`. Begge i ms. */
export function erFersk(mottatt: number, nå: number): boolean {
  return mottatt > 0 && nå - mottatt <= GPS_MAKS_ALDER_MS
}

/** Hvor lenge det er til posisjonen blir for gammel, i ms. Aldri negativt. */
export function ferskI(mottatt: number, nå: number): number {
  return Math.max(0, GPS_MAKS_ALDER_MS - (nå - mottatt))
}

/**
 * Feilen fra posisjonstjenesten, sagt på norsk.
 *
 * `message` fra nettleseren er på engelsk og skrevet for utviklere («Timeout
 * expired»). Koden er den samme overalt, så det er den som oversettes.
 */
export function gpsFeiltekst(feil: { code: number; message?: string }): string {
  switch (feil.code) {
    case 1:
      return 'Appen har ikke lov til å bruke posisjonen. Slå det på i innstillingene til nettleseren.'
    case 2:
      return 'Posisjonen er ikke tilgjengelig akkurat nå.'
    case 3:
      return 'Fant ikke posisjonen i tide. Prøver igjen …'
    default:
      return feil.message || 'Ukjent feil fra posisjonstjenesten.'
  }
}
