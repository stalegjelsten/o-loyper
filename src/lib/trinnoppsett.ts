/**
 * Trinnoppsettet laget deler: hvilke trinn løpet bruker, hvilke kontroller som
 * skal gjøres av en annen, og om koden må tastes av alle.
 *
 * Før sto dette på hver enhet for seg, mens sjekkpunktene (lib/oppgaver.ts)
 * ble delt. Da kunne løypeleggeren skrive en sjekkliste for prøveløperen på et
 * trinn prøveløperen hadde slått av hos seg — og aldri fikk se. Trinnene er
 * hva arrangementet består av, ikke en smakssak, og følger nå arrangementet
 * som modulene gjør: den siste som sender, vinner (`synkTrinnoppsett` i
 * lib/deltarrangement.ts, feltet `trinnoppsett` på serveren, retten `løyper`).
 *
 * Uten oppsett på serveren (`null`: ingen har sendt noe) gjelder det enheten
 * har fra før. Streng modus er fortsatt også et eget valg på hver enhet;
 * `streng` her er løypeleggerens krav om at alle skal taste koden.
 *
 * Modulen er ren og importeres av serveren.
 */
import { FASTE_STEG, STEG } from './status.ts'
import type { ControlState } from './types'

export interface Trinnoppsett {
  /** Trinnene løpet bruker, i stigens rekkefølge. De faste er alltid med. */
  steg: ControlState[]
  /** Kontrolltrinnene som skal gjøres av en annen, se lib/annen.ts. */
  kontrollAvAnnen: ControlState[]
  /** Alle må taste koden ved utsetting og kontroll, se lib/streng.ts. */
  streng: boolean
}

function trinnliste(verdi: unknown, navn: string): ControlState[] {
  if (!Array.isArray(verdi)) throw new Error(`${navn} må være en liste.`)
  const ukjent = verdi.find((s) => !STEG.includes(s as ControlState))
  if (ukjent !== undefined) throw new Error(`Ukjent trinn: ${String(ukjent)}.`)
  return STEG.filter((s) => verdi.includes(s))
}

/** Vasker oppsettet fra en forespørsel. Kaster med en tekst som sier hva som var galt. */
export function lesTrinnoppsett(verdi: unknown): Trinnoppsett | null {
  if (verdi === null) return null
  if (!verdi || typeof verdi !== 'object' || Array.isArray(verdi)) {
    throw new Error('Trinnoppsettet må være et objekt.')
  }
  const v = verdi as Record<string, unknown>
  const valgte = trinnliste(v.steg, 'Trinnene')
  const steg = STEG.filter((s) => FASTE_STEG.includes(s) || valgte.includes(s))
  // Et trinn som ikke er med, kan ikke kreve noe av noen.
  const kontrollAvAnnen = trinnliste(v.kontrollAvAnnen ?? [], 'Kravene').filter((s) =>
    steg.includes(s),
  )
  if (v.streng !== undefined && typeof v.streng !== 'boolean') {
    throw new Error('Streng modus må være sann eller usann.')
  }
  return { steg, kontrollAvAnnen, streng: v.streng === true }
}

/** Om to oppsett er like. */
export function sammeTrinnoppsett(
  a: Trinnoppsett | null | undefined,
  b: Trinnoppsett | null | undefined,
): boolean {
  if (!a || !b) return !a && !b
  return (
    a.streng === b.streng &&
    a.steg.join() === b.steg.join() &&
    a.kontrollAvAnnen.join() === b.kontrollAvAnnen.join()
  )
}

/** Trinnene en trening eller et nærløp bruker (se lib/lopstype.ts). */
export const TRENINGSTRINN: ControlState[] = ['planlagt', 'utsatt', 'innhentet']

/**
 * Om trinnene er en trenings: bare satt ut og hentet inn. Startsida skiller
 * treningene fra løpene med den (lib/startliste.ts), og serveren merker dem
 * i `/api/mine-arrangementer`. Uten valg gjelder hele stigen, et løp.
 */
export function erTreningstrinn(steg: readonly ControlState[] | null | undefined): boolean {
  if (!steg) return false
  const aktive = STEG.filter((s) => FASTE_STEG.includes(s) || steg.includes(s))
  return aktive.join() === TRENINGSTRINN.join()
}
