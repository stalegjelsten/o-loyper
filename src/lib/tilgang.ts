/**
 * Tilgangsnivåene i et arrangement, felles for appen og serveren.
 *
 * Et nivå er det mennesker velger mellom; en rett er det koden spør om. Serveren
 * sjekker aldri nivået direkte, bare retten en rute krever, så et nivå kan få
 * en rett til eller fra — eller kart kan skilles fra løyper — uten at en eneste
 * rute må skrives om.
 *
 * Nivåene gjelder bare der serveren kjenner brukerne (se
 * `server/src/innloggingsmater.ts`). Med ett felles passord er alle som er
 * inne, eiere, slik det alltid har vært.
 *
 * Ikke det samme som rollen i `rolle.ts`: rollen sier hva man holder på med i
 * skogen og siler lister, nivået sier hva man har lov til.
 */

import type { Løpsstatus } from './lopsstatus'
import type { Gjestetilgang } from './gjestelenke'

/** Nivåene, fra minst til mest. Rekkefølgen brukes i menyer. */
export const NIVÅER = ['innsyn', 'felt', 'løypelegger', 'eier'] as const

export type Nivå = (typeof NIVÅER)[number]

/**
 * Det en rute eller et verktøy kan kreve.
 *
 * - `se`: kartet, løypene, poststatus og kommentarer
 * - `felt`: føre status på postene, kommentere, oppgaver, spor og klokke
 * - `løyper`: løypeversjoner, klasser, navn og dato, fargene til utskrift
 * - `kart`: kartversjoner, georeferering, kartopplysninger og arbeidsområde
 * - `styre`: hvem som har tilgang
 */
export type Rett = 'se' | 'felt' | 'løyper' | 'kart' | 'styre'

const RETTER: Record<Nivå, readonly Rett[]> = {
  innsyn: ['se'],
  felt: ['se', 'felt'],
  løypelegger: ['se', 'felt', 'løyper', 'kart'],
  eier: ['se', 'felt', 'løyper', 'kart', 'styre'],
}

/** Har nivået retten? `null` er ingen tilgang i det hele tatt. */
export function harRett(nivå: Nivå | null | undefined, rett: Rett): boolean {
  return nivå ? RETTER[nivå].includes(rett) : false
}

/** Rettene et nivå gir. */
export function retterFor(nivå: Nivå): readonly Rett[] {
  return RETTER[nivå]
}

/** Stengt ute: står i tilgangslista for at delelenka ikke skal slippe en inn igjen. */
export const INGEN = 'ingen'

/** Det som kan stå på en person i tilgangslista. */
export type Tilgangsnivå = Nivå | typeof INGEN

/**
 * Nivået den som åpner delelenka, får. Aldri eier: den som styrer tilgangene,
 * skal være valgt av noen, ikke av en lenke som er sendt videre.
 */
export type Lenkenivå = Exclude<Nivå, 'eier'> | typeof INGEN

export const LENKENIVÅER: readonly Lenkenivå[] = ['ingen', 'innsyn', 'felt', 'løypelegger']

/** Lenkenivået et arrangement får når ingen har valgt noe. */
export const STANDARD_LENKENIVÅ: Lenkenivå = 'felt'

export const NIVÅNAVN: Record<Tilgangsnivå, string> = {
  ingen: 'Ingen tilgang',
  innsyn: 'Innsyn',
  felt: 'Felt',
  løypelegger: 'Løypelegger',
  eier: 'Eier',
}

export const NIVÅFORKLARING: Record<Tilgangsnivå, string> = {
  ingen: 'Slipper ikke inn i arrangementet.',
  innsyn: 'Ser kartet, løypene og hvordan det står til med postene.',
  felt: 'Setter ut og kontrollerer poster, kommenterer og bruker klokka.',
  løypelegger: 'Endrer løypene og kartet, og skriver ut.',
  eier: 'Alt, og bestemmer hvem som har tilgang.',
}

export function lesNivå(verdi: unknown): Nivå | null {
  return typeof verdi === 'string' && (NIVÅER as readonly string[]).includes(verdi)
    ? (verdi as Nivå)
    : null
}

export function lesTilgangsnivå(verdi: unknown): Tilgangsnivå | null {
  return verdi === INGEN ? INGEN : lesNivå(verdi)
}

export function lesLenkenivå(verdi: unknown): Lenkenivå | null {
  return typeof verdi === 'string' && (LENKENIVÅER as readonly string[]).includes(verdi)
    ? (verdi as Lenkenivå)
    : null
}

/** En bruker slik serveren kjenner dem. Bare der innloggingen gir brukere. */
export interface Bruker {
  id: string
  navn: string
  /** Administratoren er eier i alle arrangementene på serveren. */
  rolle: 'admin' | 'medlem'
}

/** Én linje i tilgangslista til et arrangement. */
export interface Tilgangsrad {
  brukerId: string
  navn: string
  nivå: Tilgangsnivå
}

/** Det appen får vite om sin egen tilgang til et arrangement. */
export interface MinTilgang {
  nivå: Nivå
  /**
   * Om serveren skiller mellom folk. `false` med felles passord: da er alle
   * eiere, og det er ingen tilgangsliste å vise.
   */
  styrt: boolean
  bruker: Bruker | null
  /**
   * Satt når man er inne med en gjestelenke til enkelte løyper, se
   * `lib/gjestelenke.ts`. Nivået er da `felt` (løypekontroll) eller `innsyn`
   * (visning), men serveren slipper bare gjennom det lenka gir, og bare for
   * løypene i den.
   */
  gjest?: Gjestetilgang
}

/** Tilgangslista slik eieren ser og endrer den. */
export interface Tilgangsliste {
  lenkenivå: Lenkenivå
  folk: Tilgangsrad[]
}

/** En innloggingsmåte, slik innloggingssida trenger den. */
export interface Innloggingsvalg {
  id: string
  navn: string
  hjelp: string
  felt: {
    navn: string
    etikett: string
    type: 'text' | 'password'
    autocomplete: string
  }[]
}

/** En passnøkkel (passkey) brukeren har lagt til, slik lista i appen viser den. */
export interface Passnøkkel {
  id: string
  /** Navnet brukeren ga den, gjerne enheten: «iPhone», «Jobb-Mac». */
  navn: string
  opprettet: number
  sistBrukt: number | null
}

/**
 * Et arrangement på serveren som brukeren har tilgang til, slik startsida
 * viser det på en enhet som ikke har det ennå.
 */
export interface MittArrangement {
  id: string
  shareCode: string
  title: string
  eventDate: string
  updatedAt: string
  nivå: Nivå
  /**
   * Om delingsnøkkelen slipper noen inn. `false` er et arrangement som bare er
   * lagret på serveren: bare de som står i tilgangslista, kommer inn.
   */
  delt: boolean
  /**
   * Hvor langt utsettingen er kommet, og hva som står ute, regnet av statusene
   * på serveren (`lib/lopsstatus.ts`). Mangler når løpet ikke har poster eller
   * ikke bruker Postutsetting.
   */
  status?: Løpsstatus
}

/** Et medlem i klubben, slik søket i medlemslista gir dem. */
export interface Klubbmedlem {
  eksternId: string
  navn: string
}

/** En bruker med brukernavn og passord på denne serveren, se `server/src/lokale.ts`. */
export interface Lokalbruker {
  id: string
  navn: string
  brukernavn: string
  rolle: Bruker['rolle']
  /** `null` for en som aldri har logget inn. */
  sistInne: number | null
}

/**
 * En invitasjonslenke som ikke er brukt ennå. Selve koden står ikke her: den
 * finnes bare i svaret da lenka ble laget.
 */
export interface Invitasjon {
  id: string
  rolle: Bruker['rolle']
  /** Satt når lenka gir et nytt passord til en bruker som finnes. */
  brukerId: string | null
  /** Navnet på den brukeren. */
  navn: string | null
  opprettet: number
  utløper: number
}
