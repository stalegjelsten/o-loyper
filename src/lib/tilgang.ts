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
  /**
   * Rollen på tjenesten, se `ROLLER`. Den sier ingenting om nivået i et
   * arrangement: det står i tilgangslista der.
   */
  rolle: Rolle
  /**
   * Om brukeren ser kartene i kartarkivet. En administrator gjør det alltid;
   * andre bare når en administrator har gitt dem det.
   */
  kartarkiv: boolean
  /**
   * Om brukeren kan laste ned kartfilene (OCAD-fila) til kartene fra
   * kartarkivet — også når kartet er tatt inn i et løp. Uten retten kan
   * brukeren legge løyper på kartet og skrive ut PDF-er, men appen tilbyr
   * ikke fila og lagrer den ikke på enheten: den holdes i minnet og hentes
   * fra serveren igjen (`lib/kartfilrett.ts`). En administrator kan alltid.
   */
  kartfiler: boolean
}

/**
 * Rollene på tjenesten, fra den som kan minst.
 *
 * - `medlem`: logger inn, lager egne kart og løp, og ser det hen har fått
 *   tilgang til. Ikke kartarkivet, uten at en administrator har gitt det.
 * - `admin`: styrer brukerne (roller, kartarkivtilgang), kartarkivet, klubbens
 *   logoer og fargeoppsett og personvernet, og kan slå på superadmin-modus.
 *   Utnevnes i appen av en administrator, eller kommer fra rollen i Eventor.
 * - `superadmin`: den som eier tjenesten. Som en administrator, men rollen
 *   kommer fra oppsettet på serveren og kan ikke endres eller fjernes i appen.
 */
export const ROLLER = ['medlem', 'admin', 'superadmin'] as const
export type Rolle = (typeof ROLLER)[number]

export const ROLLENAVN: Record<Rolle, string> = {
  medlem: 'Bruker',
  admin: 'Administrator',
  superadmin: 'Superadministrator',
}

export function lesRolle(verdi: unknown): Rolle {
  return verdi === 'admin' || verdi === 'superadmin' ? verdi : 'medlem'
}

/** Om rollen gir det en administrator kan. En superadministrator er også det. */
export function erAdmin(bruker: Pick<Bruker, 'rolle'> | null | undefined): boolean {
  return bruker?.rolle === 'admin' || bruker?.rolle === 'superadmin'
}

/** Den høyeste av to roller. */
export function høyesteRolle(a: Rolle, b: Rolle): Rolle {
  return ROLLER.indexOf(a) >= ROLLER.indexOf(b) ? a : b
}

/**
 * Én bruker i lista en administrator styrer («Brukere» i `InnloggingDialog`).
 */
export interface Brukerrad {
  id: string
  navn: string
  /** Hvor brukeren kommer fra: `eventor`, `lokal` … */
  kilde: string
  /** Brukernavnet på denne serveren, for en lokal bruker. */
  brukernavn: string | null
  /** Rollen som gjelder. */
  rolle: Rolle
  /**
   * Rollen innloggingen gir (Eventor eller oppsettet på serveren). Er den
   * `admin` eller `superadmin`, kan den ikke tas bort i appen.
   */
  fraKilde: Rolle
  /** Om en administrator har gitt tilgang til kartarkivet. */
  kartarkiv: boolean
  /**
   * Om kartfilene kan lastes ned, når brukeren har kartarkivet. Uten er det
   * «Bare bruke kartene», se `Bruker.kartfiler`.
   */
  kartfiler: boolean
  /** `null` for en som aldri har logget inn. */
  sistInne: number | null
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
  /**
   * Satt for eieren når ingen andre kommer inn: løpet er bare lagret på
   * serveren, uten at det er delt. Nøkkelen (`shareCode`) finnes da likevel.
   */
  privat?: true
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
   * En trening: trinnoppsettet laget deler, er bare satt ut og hentet inn
   * (`erTreningstrinn` i lib/trinnoppsett.ts). Startsida siler på det.
   */
  trening?: true
  /** Serien arrangementet hører til, se lib/serie.ts. */
  serie?: string
  /**
   * Når navnet eller datoen sist ble endret på serveren. Mangler når de står
   * som da arrangementet ble lagt opp. Se `taImotNavn` i lib/deltarrangement.ts.
   */
  navnEndret?: string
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

/**
 * Et arrangement på serveren slik en administrator ser det i oversikten: at
 * det finnes, og hvem som har tilgang. Aldri innholdet, og aldri
 * delingsnøkkelen.
 */
export interface Arrangementsrad {
  id: string
  title: string
  eventDate: string
  updatedAt: string
  folk: Tilgangsrad[]
  /** Nivået administratoren selv har der, eller `null` uten tilgang. */
  nivå: Nivå | null
  /** Om administratoren har bedt om tilgang og venter på svar. */
  bedt: boolean
}

/** Et slettet arrangement i papirkurven, slik en administrator ser det. */
export interface Papirkurvrad {
  id: string
  title: string
  eventDate: string
  /** Når det ble slettet, og navnet på den som gjorde det. */
  slettet: number
  slettetAv: string
  /** Når det slettes for godt. */
  slettes: number
}

/** En administrator som ber om tilgang, slik eieren av arrangementet får det. */
export interface Tilgangsforespørsel {
  shareCode: string
  title: string
  eventDate: string
  brukerId: string
  navn: string
  melding: string
  opprettet: number
}

/** Det en administrator ser under «Brukere». */
export interface Brukerliste {
  brukere: Brukerrad[]
  /** Lenkene som ikke er brukt. Bare med lokale brukere. */
  invitasjoner: Invitasjon[]
  /** Har serveren egne brukere med brukernavn og passord? */
  lokale: boolean
  /** Kan medlemmer fra klubbens medlemsliste legges inn før de har logget inn? */
  medlemsliste: boolean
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
