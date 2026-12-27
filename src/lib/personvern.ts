/**
 * Innsyn og sletting per løper: det en administrator finner når en løper ber
 * om å se eller slette det som er lagret om hen (`PersonvernDialog`, rutene
 * under `/api/personvern` i `server/src/ruter/personvern.ts`).
 *
 * Det som gjelder én løper på tvers av arrangementene, er resultatene i
 * klokkeløpene, løpssporene (GPS-sporene fra klokka eller fra en fil),
 * gaflingene tildelt på forhånd og løperlistene (`lib/loperliste.ts`).
 * Navnet ved status, kommentarer og versjoner hører til arbeidet i laget, og
 * står med arrangementet.
 */

/** Et resultat i et klokkeløp som traff søket. */
export interface Personvernresultat {
  slag: 'resultat'
  løpId: string
  løpTittel: string
  kode: string
  /** Arrangementet løpet hører til, når det finnes. */
  arrangement: string | null
  id: string
  navn: string
  klubb?: string
  eventorPerson?: string
  /** Hvor resultatet kom fra: klokka, en fil eller brikketidene fra Eventor. */
  kilde: 'klokke' | 'fil' | 'eventor'
  /** Når løpet startet, ms. */
  start: number
  /** Har resultatet et GPS-spor? Det slettes med resultatet. */
  harSpor: boolean
}

/** Et løpsspor som traff søket, og som ikke hører til et av resultatene over. */
export interface Personvernspor {
  slag: 'spor'
  eventId: string
  arrangement: string | null
  id: string
  navn: string
  kilde: 'klokke' | 'fil'
  start: number
  antall: number
}

/** En gafling tildelt løperen på forhånd i et klokkeløp (`Klokkeløp.tildeling`). */
export interface Personverntildeling {
  slag: 'tildeling'
  løpId: string
  løpTittel: string
  kode: string
  arrangement: string | null
  navn: string
  /** Når løpet ble laget, ms. */
  start: number
}

/** En rad i løperlista til en gaflet løype (`StoredEvent.løperlister`). */
export interface Personvernløper {
  slag: 'løper'
  eventId: string
  arrangement: string | null
  /** Løypa lista hører til, når løypefila fortsatt har den. */
  løype: string | null
  id: string
  navn: string
  startnr?: string
  lag?: string
  /** Løpsdatoen, ms. */
  start: number
}

export type Personverntreff = Personvernresultat | Personvernspor | Personverntildeling | Personvernløper

/** Det som velges ut til et utdrag eller til sletting. */
export interface Personvernutvalg {
  resultater: { løpId: string; id: string }[]
  spor: { eventId: string; id: string }[]
  tildelinger: { løpId: string; navn: string }[]
  løpere: { eventId: string; id: string }[]
}

/** Høyst så mange av hvert slag i ett utvalg. */
export const MAKS_UTVALG = 500

function normaliser(tekst: string): string {
  return tekst.normalize('NFC').toLocaleLowerCase('nb').replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim()
}

/**
 * Om et navn (eller en Eventor-ID) treffer søket. Hvert ord i søket må stå i
 * navnet, i hvilken som helst rekkefølge, så «Ola Nordmann» også finner
 * «Nordmann, Ola» og «Ola K. Nordmann». Et søk på bare sifre er en
 * Eventor-ID, og må være lik.
 */
export function treffer(søk: string, navn: string, eventorPerson?: string): boolean {
  const s = normaliser(søk)
  if (!s) return false
  if (/^\d+$/.test(s)) return eventorPerson === s
  const n = normaliser(navn)
  return s.split(' ').every((ord) => n.includes(ord))
}

/** Leser et utvalg fra en forespørsel, og gir `null` når det ikke er gyldig. */
export function lesUtvalg(verdi: unknown): Personvernutvalg | null {
  if (!verdi || typeof verdi !== 'object') return null
  const v = verdi as Record<string, unknown>
  const par = <A extends string, B extends string>(liste: unknown, a: A, b: B) => {
    if (!Array.isArray(liste) || liste.length > MAKS_UTVALG) return null
    const ut: Record<A | B, string>[] = []
    for (const x of liste) {
      if (!x || typeof x !== 'object') return null
      const r = x as Record<string, unknown>
      if (typeof r[a] !== 'string' || typeof r[b] !== 'string') return null
      ut.push({ [a]: r[a], [b]: r[b] } as Record<A | B, string>)
    }
    return ut
  }
  const resultater = par(v.resultater ?? [], 'løpId', 'id')
  const spor = par(v.spor ?? [], 'eventId', 'id')
  const tildelinger = par(v.tildelinger ?? [], 'løpId', 'navn')
  const løpere = par(v.løpere ?? [], 'eventId', 'id')
  if (!resultater || !spor || !tildelinger || !løpere) return null
  return { resultater, spor, tildelinger, løpere }
}
