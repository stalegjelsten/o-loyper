/**
 * Reglene for hva som skjer når to enheter har endret den samme kommentaren
 * eller oppgaven.
 *
 * Brukes både på serveren (server/src/merge.ts) og på enheten (src/lib/db.ts),
 * så klient og server alltid kommer fram til nøyaktig samme resultat.
 */
import { flettSvar, flettVedlegg, type Annotation } from './annotations.ts'
import type { Oppgave } from './oppgaver.ts'

/**
 * Om en innkommende utgave skal erstatte den vi har. Gjelder kommentarer og
 * oppgaver; status flettes felt for felt, se `flettStatus`.
 *
 * Nyeste endring vinner, målt på tidspunktet enheten satte. Ved likt tidspunkt
 * beholder vi det vi har — da er endringene enten identiske, eller det finnes
 * ingenting å skille dem på, og å bytte ville bare gjort utfallet avhengig av
 * hvem som kom sist.
 */
export function skalErstatte(
  eksisterende: { at?: string } | undefined,
  ny: { at?: string },
): boolean {
  if (!eksisterende) return true
  if (!ny.at) return false
  if (!eksisterende.at) return true
  return ny.at > eksisterende.at
}

/**
 * Setter sammen to utgaver av samme kommentar.
 *
 * Teksten, statusen og geometrien følger den nyeste utgaven. Svarene er en
 * annen sak: to personer kan ha svart uavhengig av hverandre mens begge var
 * uten dekning, og med ren nyeste-vinner ville det ene svaret forsvunnet. De
 * slås derfor sammen framfor å velges mellom.
 *
 * En sletting står seg mot enhver senere redigering. Alternativet — at et svar
 * kunne vekke opp en slettet kommentar — ville gjort sletting ubrukelig.
 */
export function flettAnnotasjon(
  eksisterende: Annotation | undefined,
  ny: Annotation,
): Annotation {
  if (!eksisterende) return ny

  const nyest = skalErstatte(eksisterende, ny) ? ny : eksisterende
  const slettet = eksisterende.deletedAt ?? ny.deletedAt

  return {
    ...nyest,
    // Id og arrangement er identiteten, og skal aldri komme fra en fletting.
    id: eksisterende.id,
    eventId: eksisterende.eventId,
    replies: flettSvar(eksisterende.replies, ny.replies),
    ...vedleggFlettet(eksisterende, ny),
    at: senest(eksisterende.at, ny.at),
    ...(slettet ? { deletedAt: slettet } : {}),
  }
}

/** Vedleggene fra begge, eller ingenting når ingen av dem har noen. */
function vedleggFlettet(a: Annotation, b: Annotation): Pick<Annotation, 'vedlegg'> {
  if (!a.vedlegg && !b.vedlegg) return {}
  return { vedlegg: flettVedlegg(a.vedlegg, b.vedlegg) }
}

/**
 * Setter sammen to utgaver av samme oppgave.
 *
 * Nyeste tekst vinner — en oppgave er én setning, og to personer som skriver om
 * den samtidig har uansett ingen måte å slås sammen på som gir mening.
 *
 * En fjerning står seg mot enhver senere endring, av samme grunn som for
 * kommentarer: uten det ville en oppgave laget ble enige om å droppe, dukket
 * opp igjen fra en telefon som hadde vært offline — og da må hele laget huke
 * den av på hver eneste post om igjen.
 */
export function flettOppgave(
  eksisterende: Oppgave | undefined,
  ny: Oppgave,
): Oppgave {
  if (!eksisterende) return ny

  const nyest = skalErstatte(eksisterende, ny) ? ny : eksisterende
  const fjernet = eksisterende.deletedAt ?? ny.deletedAt

  return {
    ...nyest,
    // Id og arrangement er identiteten, og skal aldri komme fra en fletting.
    id: eksisterende.id,
    eventId: eksisterende.eventId,
    at: senest(eksisterende.at, ny.at),
    ...(fjernet ? { deletedAt: fjernet } : {}),
  }
}

function senest(a: string, b: string): string {
  return a > b ? a : b
}
