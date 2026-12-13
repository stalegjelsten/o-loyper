import { type Klubbprofil, lesKlubbprofil } from './klubbprofil'
import type { DeltTilstede, Tilstedemelding } from './tilstede'
import type { Kartrapport } from './kartrapport'
import type { Personverntreff, Personvernutvalg } from './personvern'
import type { DelteUtgaver } from './trykk/delteUtgaver'
import type { Arkivnorm, Kartarkivliste, Kartsynlighet, Arkivkart, Omriss } from './kartarkiv'
import { fraBase64, lesLøpssporinfo, type Løpssporinfo, pakkUt } from './lopsspor'
import type { Sporpunkt } from './sporfil'
import type { Kartinfo } from './kartinfo'
import type { Fargejustering } from './fargejustering'
import { lesKlubbfargeliste, type Klubbfargeliste, type Klubbfargeoppsett } from './klubbfarger'
import { lesKlubblogoliste, lesSponsorlogoer, type Klubblogo, type Klubblogoliste, type Sponsorlogo } from './klubblogoer'
import type { Modul } from './moduler'
import type { Trinnoppsett } from './trinnoppsett'
import type { Kartkropp } from './kartkropp'
import type { Postregister } from './postregister'
import type { Klasseplan } from './utkast'
import type { Annotation } from './annotations'
import type { Klokkeoppsett } from './klokke'
import type { Klokkekart } from './klokkekart'
import type { Oppgave } from './oppgaver'
import type { DeltGeoref } from './georefsynk'
import type { Gjestelenke } from './gjestelenke'
import type { Klokkeløp, Løpsresultat, Nyttløp, Opplasting } from './klokkelop'
import type { CourseRevision, MapRevision, Revision } from './revisions'
import type { ControlStatus } from './types'
import type { DeltPosisjon, Loggspor, Posisjonsmelding } from './posisjon'
import type {
  Bruker,
  Innloggingsvalg,
  Invitasjon,
  Lenkenivå,
  Lokalbruker,
  Klubbmedlem,
  MinTilgang,
  MittArrangement,
  Passnøkkel,
  Tilgangsliste,
  Tilgangsnivå,
} from './tilgang'
import { type Brukvalg, brukPassnøkkel, lagPassnøkkel, type Opprettvalg } from './passkey'

/**
 * Klient mot vår egen server (se server/).
 *
 * Adressen er alt oppsettet som trengs. Godkjenningen av enheten ligger i en
 * informasjonskapsel serveren satte da passordet ble skrevet inn, og den følger
 * med av seg selv på hvert kall — ingenting her trenger å holde orden på den.
 * Se `server/src/auth.ts`.
 *
 * Innenfor passordet er delingskoden fortsatt adgangskontrollen til det enkelte
 * arrangementet, og den ligger i stien til hvert kall.
 */

export interface ServerConfig {
  /** Adressen til serveren, uten skråstrek på slutten. */
  url: string
}

export interface DeltArrangement {
  id: string
  shareCode: string
  title: string
  eventDate: string
  courseRevId: string | null
  mapRevId: string | null
  controlCount: number
  updatedAt: string
  /** Klasseplanen fra arrangørsystemet. Mangler hos en server fra før den fantes. */
  plan?: Klasseplan | null
  /** Postregisteret fra arrangørsystemet. Mangler hos en server fra før det fantes. */
  postregister?: Postregister | null
  /**
   * Kartnavn, år, ekvidistanse og karteier, se lib/kartinfo.ts. Mangler hos en
   * server fra før de ble delt; `null` er at ingen har fylt dem inn.
   */
  kartinfo?: Kartinfo | null
  /**
   * Endringene i fargene i OCAD-kartet til utskrift, se lib/fargejustering.ts.
   * Mangler hos en server fra før de ble delt; `null` er kartfilas farger.
   */
  kartfarger?: Fargejustering | null
  /**
   * Modulene løpet bruker, se lib/moduler.ts. Mangler hos en server fra før
   * de ble delt; `null` er at ingen har valgt, og da gjelder alle.
   */
  moduler?: Modul[] | null
  /**
   * Trinnene, kravet om en annen kontrollør og streng modus for alle, se
   * lib/trinnoppsett.ts. Mangler hos en server fra før de ble delt; `null` er
   * at ingen har sendt noe, og da gjelder det enheten har.
   */
  trinnoppsett?: Trinnoppsett | null
  /**
   * Arbeidsområdet på kartet, se lib/kartkropp.ts. Mangler hos en server fra
   * før feltet fantes; `null` er hele kartet.
   */
  kartkropp?: Kartkropp | null
  /**
   * Utgavene av hver løype og de lagrede utskriftsinnstillingene, se
   * lib/trykk/delteUtgaver.ts. Mangler hos en server fra før de ble delt;
   * `null` er at ingen har sendt noe.
   */
  utskriftsutgaver?: DelteUtgaver | null
}

/** En revisjon slik serveren rapporterer den, med om det finnes en fil. */
export type FjernRevisjon = Revision & { hasFile: boolean }

/**
 * En revisjon slik den står i lista: uten den tolkede løypa.
 *
 * Resten er små felter som sier alt lista trenger — hvem, når, hvilket nummer,
 * og om det finnes en fil å laste ned. Se `hentRevisjonsliste`.
 */
export type SlankRevisjon = (Omit<CourseRevision, 'event'> | MapRevision) & {
  hasFile: boolean
}

async function kall<T>(
  config: ServerConfig,
  sti: string,
  init?: RequestInit,
  /** Skal en avvisning be om passordet? Av for innloggingen selv. */
  varsleAvvisning = true,
): Promise<T> {
  const adresse = `${config.url.replace(/\/$/, '')}${sti}`

  let svar: Response
  try {
    svar = await fetch(adresse, {
      // Godkjenningen er en kapsel på vår egen opprinnelse, og `same-origin` er
      // allerede standarden — den står her for å si det høyt, siden kallene
      // ellers ville sluttet å virke uten et eneste synlig hint om hvorfor.
      credentials: 'same-origin',
      ...init,
      headers: {
        ...(init?.body && !(init.body instanceof ArrayBuffer)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...init?.headers,
      },
    })
  } catch {
    // Typisk uten dekning, eller ved feil adresse.
    throw new Error(
      'Fikk ikke kontakt med serveren. Sjekk dekningen og at adressen er riktig.',
    )
  }

  if (!svar.ok) {
    if (varsleAvvisning) meldAvvisning(svar.status, config)
    throw await feil(svar)
  }
  // Kroppen er tom ved 204; ingen av kallene våre gjør det i dag, men en
  // JSON-parsing som kaster på tom streng er en vond feil å lete etter.
  const tekst = await svar.text()
  return (tekst ? JSON.parse(tekst) : null) as T
}

/** Koden serveren bruker for «nøkkelen finnes ikke». Se server/src/api.ts. */
const UKJENT_NØKKEL = 'ukjent-nøkkel'

/** Koden serveren bruker for «denne enheten er ikke godkjent». */
export const IKKE_INNLOGGET = 'ikke-innlogget'

/** Feilen serveren sendte, med den maskinlesbare koden bevart. */
export class ServerFeil extends Error {
  kode?: string
  constructor(melding: string, kode?: string) {
    super(melding)
    this.kode = kode
  }
}

/**
 * Sier fra når serveren avviser enheten, slik at appen kan be om passordet.
 *
 * En beskjed på siden av kallene, ikke en feil hvert kallested må ta stilling
 * til: en avvisning kan komme fra hvilken som helst synkronisering, når som
 * helst, og svaret er alltid det samme — spør om passordet og la brukeren prøve
 * igjen. Se `PassordPort` i `src/main.tsx`.
 *
 * Dette skjer bare når appen er lastet fra før: serveren serverer ikke selve
 * appen til en enhet som ikke er godkjent. I praksis er det altså en installert
 * app som har vært lenge borte, eller `npm run dev`, der Vite serverer appen og
 * bare API-kallene går videre til serveren.
 */
type Avvisningslytter = (config: ServerConfig) => void
let avvisningslytter: Avvisningslytter | null = null

/** Melder seg på beskjeden. Returnerer en funksjon som melder av igjen. */
export function nårIkkeInnlogget(lytter: Avvisningslytter): () => void {
  avvisningslytter = lytter
  return () => {
    if (avvisningslytter === lytter) avvisningslytter = null
  }
}

function meldAvvisning(status: number, config: ServerConfig) {
  if (status === 401) avvisningslytter?.(config)
}

async function feil(svar: Response): Promise<ServerFeil> {
  let detalj = ''
  let kode: string | undefined
  try {
    const kropp = (await svar.json()) as { error?: string; code?: string }
    detalj = kropp.error ?? ''
    kode = kropp.code
  } catch {
    // Ikke JSON — typisk en proxy som svarer for serveren.
  }

  if (kode === UKJENT_NØKKEL) {
    return new ServerFeil('Fant ingen arrangement med den nøkkelen.', kode)
  }
  if (svar.status === 401) {
    return new ServerFeil(
      detalj || 'Denne enheten er ikke godkjent. Skriv inn passordet.',
      kode ?? IKKE_INNLOGGET,
    )
  }
  if (svar.status === 404) {
    return new ServerFeil(
      'Serveren svarte at adressen ikke finnes. Peker adressen på riktig sted?',
    )
  }
  if (svar.status === 413) {
    return new ServerFeil('Fila er for stor for serveren.')
  }
  return new ServerFeil(detalj || `Serveren svarte ${svar.status}.`, kode)
}

/**
 * Serveren appen selv kommer fra.
 *
 * Den er standardvalget, og grunnen er at appen og API-et er én prosess: se
 * `server/src/index.ts`, som både svarer på `/api/*` og serverer den bygde
 * appen. Da trenger ingen å skrive inn en adresse for å dele, og en delelenke
 * virker rett fra kassa. Er appen lagt på en ren statisk vert i stedet, må
 * adressen til serveren settes for hånd — og da sier helsesjekken under fra.
 */
export function sammeOpprinnelse(): ServerConfig {
  return { url: location.origin }
}

/**
 * Adressen verten har satt opp, om den finnes.
 *
 * Serveren kan oppgi hvor den bor utenfra (`SERVER_URL` i `docker-compose.yml`),
 * og da slipper hver enhet å få adressen skrevet inn for hånd. Det er også det
 * eneste som gjør delelenker riktige når appen er åpnet på en annen adresse enn
 * den offentlige — `127.0.0.1:8297` fra verten, eller en IP på lokalnettet.
 *
 * `null` når serveren ikke oppgir noe, eller ikke svarer: appen skal starte i
 * skogen uten dekning like godt som hjemme, og faller da tilbake på adressen den
 * selv ble hentet fra.
 */
export async function hentStandardServer(): Promise<ServerConfig | null> {
  try {
    const svar = await kall<{ serverUrl?: string | null }>(
      sammeOpprinnelse(),
      '/api/konfig',
    )
    const url = svar?.serverUrl?.trim().replace(/\/$/, '')
    return url ? { url } : null
  } catch {
    // En ren statisk vert svarer på ukjente adresser med app-skallet sitt, og
    // det havner her som en JSON-feil. Ingenting å melde: uten svar er det
    // ingen adresse å bruke.
    return null
  }
}

/**
 * Det serveren sier om seg selv utover adressen: om koblingen til
 * arrangørsystemet er på (se `lib/arrangorsystem.ts`). `null` uten svar, så det appen
 * husket sist, gjelder.
 */
export async function hentTjenesteoppsett(
  config: ServerConfig,
): Promise<{ arrangørsystem: boolean } | null> {
  try {
    // Uten å be om passordet: dette er et oppslag i bakgrunnen, ikke noe
    // brukeren har bedt om.
    const svar = await kall<{ arrangørsystem?: boolean }>(config, '/api/konfig', undefined, false)
    return svar && typeof svar === 'object' ? { arrangørsystem: svar.arrangørsystem === true } : null
  } catch {
    return null
  }
}

/**
 * Klubbprofilen på serveren (`lib/klubbprofil.ts`): `{ profil }`, der
 * profilen er `null` når verten ikke har lagt inn noen. `undefined` når
 * serveren ikke svarer, så det appen husker, gjelder videre.
 */
export async function hentKlubbprofil(config: ServerConfig): Promise<{ profil: Klubbprofil | null } | undefined> {
  try {
    const svar = await kall<{ profil?: unknown }>(config, '/api/klubbprofil', undefined, false)
    return { profil: lesKlubbprofil(svar?.profil) }
  } catch {
    return undefined
  }
}

/**
 * Klubbens fargeoppsett (`lib/klubbfarger.ts`). `undefined` når serveren ikke
 * svarer, eller ikke har dem, så det enheten husker, gjelder videre.
 */
export async function hentKlubbfarger(config: ServerConfig): Promise<Klubbfargeliste | undefined> {
  try {
    const svar = await kall<{ oppsett?: unknown; kanStyre?: unknown }>(
      config,
      '/api/klubbfarger',
      undefined,
      false,
    )
    const oppsett = lesKlubbfargeliste(svar?.oppsett)
    return oppsett ? { oppsett, kanStyre: svar.kanStyre === true } : undefined
  } catch {
    return undefined
  }
}

type Klubbfargefelt = Partial<
  Pick<Klubbfargeoppsett, 'navn' | 'beskrivelse' | 'justering' | 'fargenavn' | 'kart'>
>

/** Klubbens logoer, se `lib/klubblogoer.ts`. `undefined` uten svar. */
export async function hentKlubblogoer(config: ServerConfig): Promise<Klubblogoliste | undefined> {
  try {
    const svar = await kall<{ logoer?: unknown; kanStyre?: unknown }>(config, '/api/klubblogoer', undefined, false)
    const logoer = lesKlubblogoliste(svar?.logoer)
    return logoer ? { logoer, kanStyre: svar.kanStyre === true } : undefined
  } catch {
    return undefined
  }
}

async function logosvar(svar: Promise<{ logoer?: unknown; kanStyre?: unknown }>): Promise<Klubblogoliste> {
  const s = await svar
  return { logoer: lesKlubblogoliste(s?.logoer) ?? [], kanStyre: s?.kanStyre === true }
}

/** Legger en logo i klubbens logoer. Bare for den som kan styre dem. */
export function lagreKlubblogo(
  config: ServerConfig,
  logo: Pick<Klubblogo, 'navn' | 'slag' | 'format' | 'data' | 'forhold'>,
): Promise<Klubblogoliste> {
  return logosvar(kall(config, '/api/klubblogoer', { method: 'POST', body: JSON.stringify(logo) }))
}

export function endreKlubblogo(
  config: ServerConfig,
  id: string,
  felt: Partial<Pick<Klubblogo, 'navn' | 'slag'>>,
): Promise<Klubblogoliste> {
  return logosvar(
    kall(config, `/api/klubblogoer/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(felt) }),
  )
}

export function slettKlubblogo(config: ServerConfig, id: string): Promise<Klubblogoliste> {
  return logosvar(kall(config, `/api/klubblogoer/${encodeURIComponent(id)}`, { method: 'DELETE' }))
}

/**
 * Sponsorene fra arrangørsystemet: til arrangementet med `kode`, ellers alle
 * klubbenes. `null` uten koblingen, `{ feil }` når arrangørsystemet sier hva
 * som mangler. Kaster uten svar.
 */
export async function hentSponsorer(
  config: ServerConfig,
  kode: string | null,
): Promise<{ sponsorer: Sponsorlogo[] } | { feil: string } | null> {
  const svar = await kall<{ sponsorer?: unknown; feil?: unknown } | null>(
    config,
    kode ? `/api/events/${encodeURIComponent(kode)}/sponsorer` : '/api/sponsorer',
  )
  if (!svar) return null
  if (typeof svar.feil === 'string') return { feil: svar.feil }
  return { sponsorer: lesSponsorlogoer(svar) }
}

/** Lagrer et nytt fargeoppsett for klubben. Bare for en administrator. */
export function lagreKlubbfarger(
  config: ServerConfig,
  felt: Klubbfargefelt & Pick<Klubbfargeoppsett, 'navn' | 'justering'>,
): Promise<Klubbfargeliste & { id: string }> {
  return kall(config, '/api/klubbfarger', { method: 'POST', body: JSON.stringify(felt) })
}

export function endreKlubbfarger(
  config: ServerConfig,
  id: string,
  felt: Klubbfargefelt,
): Promise<Klubbfargeliste> {
  return kall(config, `/api/klubbfarger/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(felt),
  })
}

export function slettKlubbfarger(config: ServerConfig, id: string): Promise<Klubbfargeliste> {
  return kall(config, `/api/klubbfarger/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/**
 * Sjekker at det faktisk er en løypeleggingsserver på adressen.
 *
 * Verdt et eget kall fordi den vanlige feilen ikke ser ut som en feil: en
 * statisk vert svarer på `/api/helse` med app-skallet sitt, altså 200 og HTML.
 * Uten denne sjekken ville den første delingen strandet et vilkårlig sted med
 * en uforståelig melding om ugyldig JSON.
 */
export async function serverSvarer(config: ServerConfig): Promise<boolean> {
  try {
    const svar = await kall<{ ok?: boolean }>(config, '/api/helse')
    return svar?.ok === true
  } catch {
    return false
  }
}

// --- Innlogging ------------------------------------------------------------

/**
 * Logger inn på serveren, med måten verten har valgt.
 *
 * `svar` er det måten ber om — `{ måte: 'eventor', brukernavn, passord }` — eller
 * bare det felles passordet som en tekst. Serveren svarer med en kapsel som
 * blir liggende i nettleseren, og etter dette går kallene som før. Kaster med
 * serverens egen tekst når det ikke gikk, eller når det er prøvd for mange
 * ganger.
 */
export async function loggInn(
  config: ServerConfig,
  svar: string | Record<string, string>,
): Promise<void> {
  await kall<{ ok: boolean }>(
    config,
    '/api/logg-inn',
    {
      method: 'POST',
      body: JSON.stringify(typeof svar === 'string' ? { passord: svar } : svar),
    },
    // Et feil passord skal ikke be om passordet på nytt gjennom lytteren:
    // dialogen står allerede åpen og viser feilen selv.
    false,
  )
}

/** Tar innloggingen fra denne enheten. */
export async function loggUt(config: ServerConfig): Promise<void> {
  await kall<{ ok: boolean }>(config, '/api/logg-ut', { method: 'POST' }, false)
}

/** Det serveren sier om innloggingen: om enheten er inne, som hvem, og måtene. */
export interface Økt {
  innlogget: boolean
  /** `null` med det felles passordet: da vet ikke serveren hvem som holder enheten. */
  bruker: Bruker | null
  måter: Innloggingsvalg[]
  /** Har verten slått på passnøkler? Se `server/src/passkey.ts`. */
  passkey: boolean
  /** Har serveren egne brukere med brukernavn og passord? Se `server/src/lokale.ts`. */
  lokale: boolean
  /** Er den som er inne, en slik bruker — og kan dermed bytte passordet sitt her? */
  egetPassord: boolean
  /**
   * Superadmin-modus: `kan` for en administrator, og `til` er når modusen går
   * ut om den står på i denne økta (ellers `null`). Se `settSuperadmin`.
   */
  superadmin: { kan: boolean; til: number | null }
}

/** Økta slik serveren ser den, eller `null` når serveren ikke svarer. */
export async function hentØkt(config: ServerConfig): Promise<Økt | null> {
  try {
    const svar = await kall<Partial<Økt>>(config, '/api/okt', undefined, false)
    return {
      innlogget: svar?.innlogget === true,
      bruker: svar?.bruker ?? null,
      måter: Array.isArray(svar?.måter) ? svar.måter : [],
      passkey: svar?.passkey === true,
      lokale: svar?.lokale === true,
      egetPassord: svar?.egetPassord === true,
      superadmin: {
        kan: svar?.superadmin?.kan === true,
        til: typeof svar?.superadmin?.til === 'number' ? svar.superadmin.til : null,
      },
    }
  } catch {
    return null
  }
}

/**
 * Slår superadmin-modus på eller av i økta, og gir når den går ut (`null` for
 * av). Bare for en administrator: i modusen er hen eier i alle arrangementer
 * på serveren, og appen viser en ramme rundt skjermen (`SuperadminVarsel`).
 */
export async function settSuperadmin(config: ServerConfig, på: boolean): Promise<number | null> {
  const svar = await kall<{ til: number | null }>(config, '/api/superadmin', {
    method: 'POST',
    body: JSON.stringify({ på }),
  })
  return svar?.til ?? null
}

// --- Lokale brukere ----------------------------------------------------------
//
// Se `server/src/lokale.ts`. Alt unntatt passordbyttet er for en administrator.

/** Brukerne på serveren og invitasjonene som ikke er brukt ennå. */
export interface Brukerliste {
  brukere: Lokalbruker[]
  invitasjoner: Invitasjon[]
}

export function hentBrukere(config: ServerConfig): Promise<Brukerliste> {
  return kall(config, '/api/brukere')
}

/**
 * Lager en invitasjonslenke: for en ny bruker med rollen, eller — med
 * `brukerId` — for at en bruker som finnes, skal sette et nytt passord. Koden
 * i svaret vises bare denne ene gangen.
 */
export function lagInvitasjon(
  config: ServerConfig,
  valg: { rolle: Bruker['rolle'] } | { brukerId: string },
): Promise<{ invitasjon: Invitasjon; kode: string }> {
  return kall(config, '/api/brukere/invitasjoner', {
    method: 'POST',
    body: JSON.stringify(valg),
  })
}

export function trekkInvitasjon(config: ServerConfig, id: string): Promise<Brukerliste> {
  return kall(config, `/api/brukere/invitasjoner/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export function settBrukerrolle(
  config: ServerConfig,
  id: string,
  rolle: Bruker['rolle'],
): Promise<Brukerliste> {
  return kall(config, `/api/brukere/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ rolle }),
  })
}

export function fjernBruker(config: ServerConfig, id: string): Promise<Brukerliste> {
  return kall(config, `/api/brukere/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export async function byttPassord(
  config: ServerConfig,
  gammelt: string,
  nytt: string,
): Promise<void> {
  await kall<{ ok: boolean }>(config, '/api/passord', {
    method: 'POST',
    body: JSON.stringify({ gammelt, nytt }),
  })
}

/** Adressen en invitasjonskode åpnes på. */
export function invitasjonslenke(config: ServerConfig, kode: string): string {
  return `${config.url.replace(/\/$/, '')}/invitasjon/${encodeURIComponent(kode)}`
}

// --- Kartarkivet --------------------------------------------------------------
//
// Bakgrunnskart verten har lagt ut på tjenesten, se `src/lib/kartarkiv.ts` og
// `server/src/kartarkiv.ts`.

/** Kartene den som er inne, ser i arkivet, og om hen kan styre det. */
export function hentKartarkiv(config: ServerConfig): Promise<Kartarkivliste> {
  return kall<Kartarkivliste>(config, '/api/kartarkiv')
}

/**
 * Legger en fil i arkivet. Kartet er bare for administratorene til det endres.
 * Omrisset regnes av georefereringen i fila først, se `lib/kartarkivOmriss.ts`.
 */
export async function leggIKartarkiv(
  config: ServerConfig,
  fil: File,
  felt: {
    navn: string
    filnavn?: string
    beskrivelse?: string
    synlig?: Kartsynlighet
    omriss: Omriss
    kartinfo?: Kartinfo | null
    utsnittAv?: string | null
    bruksavtale?: boolean
    merknader?: string
    norm?: Arkivnorm | null
    normAnnet?: string
    målestokk?: number | null
  },
): Promise<Arkivkart> {
  const q = new URLSearchParams({
    navn: felt.navn,
    filnavn: felt.filnavn || fil.name,
    beskrivelse: felt.beskrivelse ?? '',
    synlig: felt.synlig ?? 'admin',
    omriss: JSON.stringify(felt.omriss),
  })
  if (felt.kartinfo) q.set('kartinfo', JSON.stringify(felt.kartinfo))
  if (felt.utsnittAv) q.set('utsnittAv', felt.utsnittAv)
  if (felt.bruksavtale) q.set('bruksavtale', '1')
  if (felt.norm) q.set('norm', felt.norm)
  if (felt.normAnnet?.trim()) q.set('normAnnet', felt.normAnnet.trim())
  if (felt.målestokk) q.set('malestokk', String(felt.målestokk))
  const kart = await kall<Arkivkart>(config, `/api/kartarkiv?${q}`, {
    method: 'POST',
    body: fil,
    headers: { 'Content-Type': 'application/octet-stream' },
  })
  // Merknadene kan være for lange til adressen, og settes for seg.
  const merknader = felt.merknader?.trim()
  if (!merknader) return kart
  await endreKartIArkiv(config, kart.id, { merknader })
  return { ...kart, merknader }
}

export function endreKartIArkiv(
  config: ServerConfig,
  id: string,
  felt: {
    navn?: string
    filnavn?: string
    beskrivelse?: string
    synlig?: Kartsynlighet
    kartinfo?: Kartinfo | null
    omriss?: Omriss
    utsnittAv?: string | null
    bruksavtale?: boolean
    merknader?: string
    norm?: Arkivnorm | null
    normAnnet?: string
    målestokk?: number | null
    /** Klubbens fargeoppsett som er anbefalt for kartet, se `lib/klubbfarger.ts`. */
    fargeoppsett?: string[]
  },
): Promise<Kartarkivliste> {
  return kall<Kartarkivliste>(config, `/api/kartarkiv/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(felt),
  })
}

/**
 * Bytter fila til et kart i arkivet, med omrisset den nye fila gir, og
 * målestokken og normen lest av den (normen settes bare når kartet ikke har
 * noen fra før).
 */
export function byttFilIKartarkiv(
  config: ServerConfig,
  id: string,
  fil: File,
  omriss: Omriss,
  fraFila: { målestokk: number | null; norm: Arkivnorm | null } = { målestokk: null, norm: null },
): Promise<Kartarkivliste> {
  const q = new URLSearchParams({ filnavn: fil.name, omriss: JSON.stringify(omriss) })
  if (fraFila.målestokk) q.set('malestokk', String(fraFila.målestokk))
  if (fraFila.norm) q.set('norm', fraFila.norm)
  return kall<Kartarkivliste>(config, `/api/kartarkiv/${encodeURIComponent(id)}/fil?${q}`, {
    method: 'PUT',
    body: fil,
    headers: { 'Content-Type': 'application/octet-stream' },
  })
}

export function slettFraKartarkiv(config: ServerConfig, id: string): Promise<Kartarkivliste> {
  return kall<Kartarkivliste>(config, `/api/kartarkiv/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

/** Henter kartfila fra arkivet. */
export async function hentFraKartarkiv(
  config: ServerConfig,
  id: string,
): Promise<ArrayBuffer> {
  const adresse = `${config.url.replace(/\/$/, '')}/api/kartarkiv/${encodeURIComponent(id)}/fil`
  const svar = await fetch(adresse, { credentials: 'same-origin' }).catch(() => {
    throw new Error('Fikk ikke kontakt med serveren.')
  })
  if (!svar.ok) {
    meldAvvisning(svar.status, config)
    throw await feil(svar)
  }
  return svar.arrayBuffer()
}

// --- Passnøkler --------------------------------------------------------------
//
// Se `server/src/passkey.ts`. Hver av de to flytene er to kall med enheten
// imellom: serveren gir en utfordring, enheten signerer, serveren sjekker.

/** Logger inn med en passnøkkel enheten har for denne adressen. */
export async function loggInnMedPassnøkkel(config: ServerConfig): Promise<void> {
  const start = await kall<{ flyt: string; valg: Brukvalg }>(
    config,
    '/api/passkey/logg-inn/valg',
    { method: 'POST', body: '{}' },
    false,
  )
  const svar = await brukPassnøkkel(start.valg)
  await kall<{ ok: boolean }>(
    config,
    '/api/passkey/logg-inn',
    { method: 'POST', body: JSON.stringify({ flyt: start.flyt, svar }) },
    false,
  )
}

/** Passnøklene til den som er logget inn. */
export async function hentPassnøkler(config: ServerConfig): Promise<Passnøkkel[]> {
  const svar = await kall<{ nøkler: Passnøkkel[] }>(config, '/api/passkey')
  return svar.nøkler
}

/** Lager en passnøkkel på denne enheten, og legger den til brukeren. */
export async function leggTilPassnøkkel(config: ServerConfig, navn: string): Promise<Passnøkkel> {
  const start = await kall<{ flyt: string; valg: Opprettvalg }>(
    config,
    '/api/passkey/registrer/valg',
    { method: 'POST', body: '{}' },
  )
  const svar = await lagPassnøkkel(start.valg)
  const lagret = await kall<{ nøkkel: Passnøkkel }>(config, '/api/passkey/registrer', {
    method: 'POST',
    body: JSON.stringify({ flyt: start.flyt, svar, navn }),
  })
  return lagret.nøkkel
}

export async function fjernPassnøkkel(config: ServerConfig, id: string): Promise<void> {
  await kall<{ ok: boolean }>(config, `/api/passkey/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

/** Nivået denne brukeren har i arrangementet, se `src/lib/tilgang.ts`. */
export function hentMinTilgang(config: ServerConfig, kode: string): Promise<MinTilgang> {
  return kall<MinTilgang>(config, `/api/events/${encodeURIComponent(kode)}/tilgang`)
}

/** Tilgangslista til arrangementet. Bare for eieren. */
export function hentTilganger(config: ServerConfig, kode: string): Promise<Tilgangsliste> {
  return kall<Tilgangsliste>(config, `/api/events/${encodeURIComponent(kode)}/tilganger`)
}

/** Endrer nivået til dem som er nevnt, og hva delelenka gir. Svarer med lista etterpå. */
export function lagreTilganger(
  config: ServerConfig,
  kode: string,
  endring: {
    lenkenivå?: Lenkenivå
    /**
     * Folk som står i lista (`brukerId`), eller et medlem fra medlemslista til
     * klubben (`eksternId`) som kanskje ikke har vært innom ennå.
     */
    folk?: (({ brukerId: string } | { eksternId: string }) & { nivå: Tilgangsnivå })[]
  },
): Promise<Tilgangsliste> {
  return kall<Tilgangsliste>(config, `/api/events/${encodeURIComponent(kode)}/tilganger`, {
    method: 'PUT',
    body: JSON.stringify(endring),
  })
}
// --- Klokkeløp: løpe en løype med klokka -----------------------------------

export type KlokkeløpMedResultater = Klokkeløp & { resultater: Løpsresultat[] }

/** Klokkeløpene i arrangementet, med resultatene. Bare for eieren. */
export function hentKlokkeløp(config: ServerConfig, kode: string): Promise<KlokkeløpMedResultater[]> {
  return kall<KlokkeløpMedResultater[]>(config, `/api/events/${encodeURIComponent(kode)}/klokkelop`)
}

export function lagKlokkeløp(config: ServerConfig, kode: string, løp: Nyttløp): Promise<Klokkeløp> {
  return kall<Klokkeløp>(config, `/api/events/${encodeURIComponent(kode)}/klokkelop`, {
    method: 'POST',
    body: JSON.stringify(løp),
  })
}

/** Flytter tidspunktet kartet og sporene kan ses fra. `null`: når koden går ut. */
export function settVisningFra(
  config: ServerConfig,
  kode: string,
  id: string,
  visningFra: number | null,
): Promise<Klokkeløp> {
  return kall<Klokkeløp>(
    config,
    `/api/events/${encodeURIComponent(kode)}/klokkelop/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify({ visningFra }) },
  )
}

/** Endrer hvem som kan laste opp spor (`Opplasting`) eller om løpet er offentlig. */
export function endreKlokkeløp(
  config: ServerConfig,
  kode: string,
  id: string,
  endring: { opplasting?: Opplasting; offentlig?: boolean },
): Promise<Klokkeløp> {
  return kall<Klokkeløp>(
    config,
    `/api/events/${encodeURIComponent(kode)}/klokkelop/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(endring) },
  )
}

/** Løpet i Eventor som arrangørsystemet har for arrangementet (`Arrangørløp` på serveren). */
export type Arrangørløp = { eventorId: string; url: string | null; løp: string; dato: string | null } | { feil: string }

/**
 * Løpet i Eventor arrangementet er koblet til i arrangørsystemet, før
 * brikketidene hentes. `null`: serveren er ikke koblet til arrangørsystemet.
 */
export function hentArrangørløp(config: ServerConfig, kode: string): Promise<Arrangørløp | null> {
  return kall<Arrangørløp | null>(config, `/api/events/${encodeURIComponent(kode)}/klokkelop/arrangor`)
}

/**
 * Henter brikketidene fra Eventor inn i løpet. `eventorId` (lenka til løpet
 * i Eventor, eller tomt for løpet som er koblet i arrangørsystemet) huskes først,
 * når den er med.
 */
export function hentBrikketider(
  config: ServerConfig,
  kode: string,
  id: string,
  eventorId?: string | null,
): Promise<KlokkeløpMedResultater> {
  return kall<KlokkeløpMedResultater>(
    config,
    `/api/events/${encodeURIComponent(kode)}/klokkelop/${encodeURIComponent(id)}/brikketider`,
    { method: 'POST', body: JSON.stringify(eventorId === undefined ? {} : { eventorId }) },
  )
}

export async function slettKlokkeløp(config: ServerConfig, kode: string, id: string): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/klokkelop/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

// --- Rapporter til karttegneren, se lib/kartrapport.ts ---------------------

/** Koden serveren svarer med når noen andre har lagret rapporten i mellomtiden. */
export const ENDRET_AV_ANDRE = 'endret-av-andre'

export function hentKartrapporter(config: ServerConfig, kode: string): Promise<Kartrapport[]> {
  return kall<Kartrapport[]>(config, `/api/events/${encodeURIComponent(kode)}/kartrapporter`)
}

/**
 * Lagrer rapporten. `forrige` er `endret` på utgaven den bygger på (ingen for
 * en ny). Har andre lagret siden, kastes en `ServerFeil` med `ENDRET_AV_ANDRE`.
 * `av` er navnet på den som lagrer, når serveren ikke kjenner brukeren.
 */
export function lagreKartrapport(
  config: ServerConfig,
  kode: string,
  rapport: Kartrapport,
  forrige: string | undefined,
  av?: string,
): Promise<Kartrapport> {
  return kall<Kartrapport>(
    config,
    `/api/events/${encodeURIComponent(kode)}/kartrapporter/${encodeURIComponent(rapport.id)}`,
    { method: 'PUT', body: JSON.stringify({ rapport, forrige, av }) },
  )
}

export async function slettKartrapport(config: ServerConfig, kode: string, id: string): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/kartrapporter/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

// --- Gjestelenker: enkelte løyper til en kontrollør ------------------------

/** Lenkene til enkelte løyper i arrangementet. Bare for eieren. */
export function hentGjestelenker(config: ServerConfig, kode: string): Promise<Gjestelenke[]> {
  return kall<Gjestelenke[]>(config, `/api/events/${encodeURIComponent(kode)}/gjestelenker`)
}

export type Gjestelenkefelt = Pick<Gjestelenke, 'navn' | 'modus' | 'løyper'>

export function lagGjestelenke(
  config: ServerConfig,
  kode: string,
  felt: Gjestelenkefelt,
): Promise<Gjestelenke> {
  return kall<Gjestelenke>(config, `/api/events/${encodeURIComponent(kode)}/gjestelenker`, {
    method: 'POST',
    body: JSON.stringify(felt),
  })
}

export function endreGjestelenke(
  config: ServerConfig,
  kode: string,
  id: string,
  felt: Gjestelenkefelt,
): Promise<Gjestelenke> {
  return kall<Gjestelenke>(
    config,
    `/api/events/${encodeURIComponent(kode)}/gjestelenker/${encodeURIComponent(id)}`,
    { method: 'PUT', body: JSON.stringify(felt) },
  )
}

export async function slettGjestelenke(config: ServerConfig, kode: string, id: string): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/gjestelenker/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

/**
 * Arrangementene den innloggede brukeren har tilgang til på serveren. `styrt`
 * er usann med det felles passordet: da følger arrangementene bare nøkkelen.
 */
export function hentMineArrangementer(
  config: ServerConfig,
): Promise<{ styrt: boolean; arrangementer: MittArrangement[] }> {
  return kall(config, '/api/mine-arrangementer')
}

/**
 * Søker i medlemslista til klubben. `tilgjengelig` er usann når verten ikke
 * har en (innloggingen er ikke Eventor).
 */
export function søkMedlemmer(
  config: ServerConfig,
  tekst: string,
): Promise<{ tilgjengelig: boolean; medlemmer: Klubbmedlem[] }> {
  return kall(config, `/api/medlemmer?q=${encodeURIComponent(tekst)}`)
}

// --- Arrangement -----------------------------------------------------------

export async function opprettArrangement(
  config: ServerConfig,
  felt: {
    id: string
    shareCode: string
    title: string
    eventDate: string
    /** Lagret for eieren, ikke delt: nøkkelen slipper ingen inn. */
    privat?: boolean
  },
): Promise<DeltArrangement> {
  return kall(config, '/api/events', {
    method: 'POST',
    body: JSON.stringify(felt),
  })
}

export async function finnArrangement(
  config: ServerConfig,
  kode: string,
): Promise<DeltArrangement | null> {
  try {
    return await kall<DeltArrangement>(
      config,
      `/api/events/${encodeURIComponent(kode)}`,
    )
  } catch (err) {
    // Ukjent nøkkel er et svar, ikke en feil å vise som en krasj. Skilles på
    // koden, ikke på teksten: teksten skal kunne skrives om uten å bryte dette.
    if (err instanceof ServerFeil && err.kode === UKJENT_NØKKEL) return null
    throw err
  }
}

export async function oppdaterArrangement(
  config: ServerConfig,
  kode: string,
  felt: Partial<
    Pick<
      DeltArrangement,
      | 'title'
      | 'eventDate'
      | 'courseRevId'
      | 'mapRevId'
      | 'controlCount'
      | 'kartinfo'
      | 'kartfarger'
      | 'moduler'
      | 'trinnoppsett'
      | 'kartkropp'
      | 'utskriftsutgaver'
    >
  >,
): Promise<DeltArrangement> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}`, {
    method: 'PUT',
    body: JSON.stringify(felt),
  })
}

// --- Klokke ----------------------------------------------------------------

/**
 * Ber om en engangskode som kobler en Garmin-klokke til arrangementet.
 *
 * Koden tastes på klokka og gjelder i ti minutter. `navn` er signaturen som
 * settes på det klokka krysser av. Se `server/src/klokke.ts`.
 */
export async function hentKoblingskode(
  config: ServerConfig,
  kode: string,
  navn: string | undefined,
): Promise<{ kode: string; utløper: string }> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/klokke/koblingskode`, {
    method: 'POST',
    body: JSON.stringify({ navn }),
  })
}

/** Laster opp postenes posisjoner og trinnene, se lib/klokke.ts. */
export async function sendKlokkeoppsett(
  config: ServerConfig,
  kode: string,
  oppsett: Klokkeoppsett,
): Promise<void> {
  await kall(config, `/api/events/${encodeURIComponent(kode)}/klokke/oppsett`, {
    method: 'PUT',
    body: JSON.stringify(oppsett),
  })
}

/**
 * Laster opp kartbildene rundt postene, se lib/klokkekart.ts. Erstatter hele
 * settet på serveren.
 */
/**
 * Merket til klokkekartet serveren har, og om det store bildesettet er med.
 * `v` er null når ingen har lastet opp noe.
 */
export async function hentKlokkekartmerke(
  config: ServerConfig,
  kode: string,
): Promise<{ v: string | null; stor: boolean; fv: string | null }> {
  const svar = await kall<{ v?: unknown; stor?: unknown; fv?: unknown }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/klokke/kart`,
  )
  return {
    v: typeof svar?.v === 'string' ? svar.v : null,
    stor: svar?.stor === true,
    fv: typeof svar?.fv === 'string' ? svar.fv : null,
  }
}

/** Så mange store kartbilder sendes i én forespørsel, se `sendKlokkekart`. */
const STORE_PER_SENDING = 15

/** Så mange kartfliser sendes i én forespørsel; en flis er sjelden over 15 kB. */
const FLISER_PER_SENDING = 40

export async function sendKlokkekart(
  config: ServerConfig,
  kode: string,
  kart: Klokkekart,
  bilder: Map<string, Uint8Array>,
  store: Map<string, Uint8Array> | null = null,
  fliser: Map<string, Uint8Array> | null = null,
): Promise<void> {
  const tilBase64 = (data: Uint8Array) => {
    let tekst = ''
    for (let i = 0; i < data.length; i += 0x8000) {
      tekst += String.fromCharCode(...data.subarray(i, i + 0x8000))
    }
    return btoa(tekst)
  }
  const somTekst = (sett: [string, Uint8Array][]) =>
    Object.fromEntries(sett.map(([id, png]) => [id, tilBase64(png)]))
  // Det store settet først, noen bilder om gangen: alle i én sending ville
  // sprengt det serveren tar imot. Det venter på serveren under kartets
  // merke, og tas i bruk når kartet under kommer.
  if (store && kart.stor) {
    const alle = [...store]
    for (let i = 0; i < alle.length; i += STORE_PER_SENDING) {
      await kall(config, `/api/events/${encodeURIComponent(kode)}/klokke/kart/stor`, {
        method: 'PUT',
        body: JSON.stringify({ v: kart.v, bilder: somTekst(alle.slice(i, i + STORE_PER_SENDING)) }),
      })
    }
  }
  // Kartflisene på samme måte, under sitt eget merke. Er de ikke med, har
  // serveren dem fra før (eller de lot seg ikke tegne).
  if (fliser && kart.fv) {
    const alle = [...fliser]
    for (let i = 0; i < alle.length; i += FLISER_PER_SENDING) {
      await kall(config, `/api/events/${encodeURIComponent(kode)}/klokke/kart/fliser`, {
        method: 'PUT',
        body: JSON.stringify({
          fv: kart.fv,
          fliser: somTekst(alle.slice(i, i + FLISER_PER_SENDING)),
          // Den siste sendingen sier hvor mange det er, så serveren vet at
          // settet er helt.
          ...(i + FLISER_PER_SENDING >= alle.length ? { antall: alle.length } : {}),
        }),
      })
    }
  }
  await kall(config, `/api/events/${encodeURIComponent(kode)}/klokke/kart`, {
    method: 'PUT',
    body: JSON.stringify({
      kart,
      bilder: Object.fromEntries([...bilder].map(([id, png]) => [id, tilBase64(png)])),
    }),
  })
}

// --- Feltstatus ------------------------------------------------------------

export async function hentStatuser(
  config: ServerConfig,
  kode: string,
): Promise<ControlStatus[]> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/status`)
}

export async function sendStatuser(
  config: ServerConfig,
  kode: string,
  statuser: ControlStatus[],
): Promise<number> {
  if (statuser.length === 0) return 0
  const svar = await kall<{ written: number }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/status`,
    { method: 'POST', body: JSON.stringify(statuser) },
  )
  return svar.written
}

// --- Posisjoner ------------------------------------------------------------

/** Posisjonene laget deler i dette arrangementet. Se lib/posisjon.ts. */
export async function hentPosisjoner(
  config: ServerConfig,
  kode: string,
): Promise<DeltPosisjon[]> {
  const svar = await kall<DeltPosisjon[]>(
    config,
    `/api/events/${encodeURIComponent(kode)}/posisjoner`,
  )
  return Array.isArray(svar) ? svar : []
}

export async function hentSpor(
  config: ServerConfig,
  kode: string,
): Promise<Loggspor[]> {
  const svar = await kall<Loggspor[]>(
    config,
    `/api/events/${encodeURIComponent(kode)}/spor`,
  )
  return Array.isArray(svar) ? svar : []
}

export async function fjernSpor(
  config: ServerConfig,
  kode: string,
  enhet: string,
): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/spor/${encodeURIComponent(enhet)}`,
    { method: 'DELETE' },
  )
}

// --- Løpssporene: spor i full oppløsning til avspilling ---------------------

/** Løpssporene i arrangementet, uten punktene. Se lib/lopsspor.ts. */
export async function hentLøpsspor(config: ServerConfig, kode: string): Promise<Løpssporinfo[]> {
  const svar = await kall<unknown>(config, `/api/events/${encodeURIComponent(kode)}/lopsspor`)
  return Array.isArray(svar)
    ? svar.map(lesLøpssporinfo).filter((s): s is Løpssporinfo => s !== null)
    : []
}

/** Alle punktene i et løpsspor, eller bare de som er kommet til etter `etter` (ms). */
export async function hentLøpssporpunkter(
  config: ServerConfig,
  kode: string,
  id: string,
  etter?: number,
): Promise<Sporpunkt[]> {
  const qs = etter !== undefined && Number.isFinite(etter) ? `?etter=${Math.floor(etter)}` : ''
  const svar = await kall<{ punkter?: unknown }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/lopsspor/${encodeURIComponent(id)}${qs}`,
  )
  if (typeof svar?.punkter !== 'string') throw new Error('Serveren sendte ikke sporet.')
  return pakkUt(fraBase64(svar.punkter))
}

/** Svaret på «Se sporene», se `hentLøpsvisning`. */
export interface Løpsvisning {
  /** Gjestenøkkelen til sporene i løpet. */
  nøkkel: string
}

/** Henter gjestenøkkelen til avspillingen for et klokkeløp (`/lop/<kode>/kart`). */
export async function hentLøpsvisning(config: ServerConfig, kode: string): Promise<Løpsvisning> {
  const svar = await kall<{ nøkkel?: unknown }>(
    config,
    `/api/lop/${encodeURIComponent(kode)}/visning`,
    { method: 'POST' },
  )
  if (typeof svar?.nøkkel !== 'string') throw new Error('Fikk ikke åpnet sporene for løpet.')
  return { nøkkel: svar.nøkkel }
}

/** Laster opp en GPX- eller FIT-fil som den er. Serveren leser den selv. */
export async function lastOppLøpsspor(
  config: ServerConfig,
  kode: string,
  fil: File,
): Promise<Løpssporinfo> {
  const svar = await kall<unknown>(
    config,
    `/api/events/${encodeURIComponent(kode)}/lopsspor?filnavn=${encodeURIComponent(fil.name)}`,
    {
      method: 'POST',
      body: await fil.arrayBuffer(),
      headers: { 'Content-Type': 'application/octet-stream' },
    },
  )
  const info = lesLøpssporinfo(svar)
  if (!info) throw new Error('Serveren svarte ikke med sporet.')
  return info
}

/** Gir løperen bak et løpsspor nytt navn (og resultatet i klokkeløpet det hører til). */
export async function giLøpssporNavn(
  config: ServerConfig,
  kode: string,
  id: string,
  navn: string,
): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/lopsspor/${encodeURIComponent(id)}/navn`,
    { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ navn }) },
  )
}

/** Skjuler et løpsspor for alle, eller tar det fram igjen. */
export async function skjulLøpsspor(
  config: ServerConfig,
  kode: string,
  id: string,
  skjult: boolean,
): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/lopsspor/${encodeURIComponent(id)}/skjult`,
    { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ skjult }) },
  )
}

export async function slettLøpsspor(config: ServerConfig, kode: string, id: string): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/lopsspor/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

/** Adressen til fila bak et løpsspor, til nedlasting. */
export function løpssporfilAdresse(config: ServerConfig, kode: string, id: string): string {
  return `${config.url.replace(/\/$/, '')}/api/events/${encodeURIComponent(kode)}/lopsspor/${encodeURIComponent(id)}/fil`
}

export async function sendPosisjon(
  config: ServerConfig,
  kode: string,
  enhet: string,
  melding: Posisjonsmelding,
): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/posisjoner/${encodeURIComponent(enhet)}`,
    { method: 'PUT', body: JSON.stringify(melding) },
  )
}

/**
 * Sier fra om denne enheten i arrangementet, og får de andre tilbake. Se
 * lib/tilstede.ts. `keepalive` så meldingen om at man går, kommer fram også
 * når siden lukkes.
 */
export async function sendTilstede(
  config: ServerConfig,
  kode: string,
  enhet: string,
  melding: Tilstedemelding,
  keepalive = false,
): Promise<DeltTilstede[]> {
  return kall<DeltTilstede[]>(
    config,
    `/api/events/${encodeURIComponent(kode)}/tilstede/${encodeURIComponent(enhet)}`,
    { method: 'PUT', body: JSON.stringify(melding), ...(keepalive ? { keepalive: true } : {}) },
  )
}

/** Tar posisjonen bort med en gang, framfor å la den stå til den blir gammel. */
export async function fjernPosisjon(
  config: ServerConfig,
  kode: string,
  enhet: string,
): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/posisjoner/${encodeURIComponent(enhet)}`,
    { method: 'DELETE' },
  )
}

// --- Kommentarer -----------------------------------------------------------

export async function hentAnnotasjoner(
  config: ServerConfig,
  kode: string,
): Promise<Annotation[]> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/annotations`)
}

export async function sendAnnotasjoner(
  config: ServerConfig,
  kode: string,
  annotasjoner: Annotation[],
): Promise<number> {
  if (annotasjoner.length === 0) return 0
  const svar = await kall<{ written: number }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/annotations`,
    { method: 'POST', body: JSON.stringify(annotasjoner) },
  )
  return svar.written
}

// --- Vedlegg ---------------------------------------------------------------

/** Adressen til et vedlegg på serveren, for `<img>` og `<audio>`. */
export function vedleggsadresse(config: ServerConfig, kode: string, id: string): string {
  return `${config.url.replace(/\/$/, '')}/api/events/${encodeURIComponent(kode)}/vedlegg/${id}`
}

/** Laster opp fila til et vedlegg. Kan gjentas: samme id er samme fil. */
export async function sendVedlegg(
  config: ServerConfig,
  kode: string,
  id: string,
  fil: Blob,
): Promise<void> {
  await kall(config, `/api/events/${encodeURIComponent(kode)}/vedlegg/${id}`, {
    method: 'PUT',
    body: fil,
    headers: { 'Content-Type': fil.type || 'application/octet-stream' },
  })
}

// --- Oppgaver --------------------------------------------------------------

export async function hentOppgaver(
  config: ServerConfig,
  kode: string,
): Promise<Oppgave[]> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/oppgaver`)
}

export async function sendOppgaver(
  config: ServerConfig,
  kode: string,
  oppgaver: Oppgave[],
): Promise<number> {
  if (oppgaver.length === 0) return 0
  const svar = await kall<{ written: number }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/oppgaver`,
    { method: 'POST', body: JSON.stringify(oppgaver) },
  )
  return svar.written
}

// --- Georeferering ---------------------------------------------------------

/** Den delte georefereringen, se lib/georefsynk.ts. `null` når ingen er lagret. */
export async function hentGeoref(
  config: ServerConfig,
  kode: string,
): Promise<DeltGeoref | null> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/georef`)
}

/** Sender georefereringen, og får tilbake den som gjelder etterpå. */
export async function sendGeoref(
  config: ServerConfig,
  kode: string,
  delt: DeltGeoref,
): Promise<DeltGeoref> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/georef`, {
    method: 'PUT',
    body: JSON.stringify(delt),
  })
}

// --- Revisjoner ------------------------------------------------------------

/**
 * Lista over versjoner, uten den tolkede løypa i hver løyperevisjon.
 *
 * Appen spør om denne hvert halve minutt for å se om noen har lagt ut noe nytt,
 * og da må den være billig. Med løypene med — alle poster, beskrivelser og
 * strekk, i hver utgave som finnes — ville hver spørring kostet hundrevis av
 * kilobyte på en telefon som står i skogkanten. Løypa hentes med
 * `hentRevisjon`, én gang, når versjonen skal tas i bruk.
 */
export async function hentRevisjonsliste(
  config: ServerConfig,
  kode: string,
): Promise<SlankRevisjon[]> {
  return kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/revisions?slank=1`,
  )
}

/**
 * Én versjon i sin helhet, med løypa når det er en løyperevisjon.
 *
 * Serveren svarer fortsatt med full liste uten `?slank=1`, for appen kan ligge
 * installert i en eldre utgave enn serveren. Appen selv spør bare slankt, og
 * henter løypene her.
 */
export async function hentRevisjon(
  config: ServerConfig,
  kode: string,
  revisjonId: string,
): Promise<FjernRevisjon> {
  return kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/revisions/${encodeURIComponent(revisjonId)}`,
  )
}

export async function sendRevisjon(
  config: ServerConfig,
  kode: string,
  revisjon: Revision,
): Promise<Revision> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}/revisions`, {
    method: 'POST',
    body: JSON.stringify(revisjon),
  })
}

/**
 * Hvor langt en filoverføring er kommet, som et tall mellom 0 og 1.
 *
 * `null` betyr at vi ikke vet: en nedlasting uten `content-length` kan ikke
 * regne ut noen andel, og da er det ærligere å si det enn å finne på et tall.
 */
export type Framdrift = (andel: number | null, overført: number) => void

function filadresse(
  config: ServerConfig,
  kode: string,
  revisjonId: string,
): string {
  return `${config.url.replace(/\/$/, '')}/api/events/${encodeURIComponent(kode)}/revisions/${revisjonId}/file`
}

/**
 * Laster opp fila for en revisjon.
 *
 * Egen forespørsel, ikke multipart sammen med metadataene: da kan opplastingen
 * gjentas alene til den går gjennom. Et kart på åtte megabyte over halv dekning
 * trenger den muligheten.
 *
 * Her, og bare her, brukes `XMLHttpRequest` framfor `fetch`. Grunnen er
 * framdriften: `fetch` kan ikke si hvor langt en opplasting er kommet, og et
 * kart på åtte megabyte over mobilnett tar lang nok tid til at en app uten
 * framdriftsvisning ser ut til å ha hengt seg.
 */
export function sendRevisjonsfil(
  config: ServerConfig,
  kode: string,
  revisjonId: string,
  buffer: ArrayBuffer,
  framdrift?: Framdrift,
): Promise<void> {
  return new Promise((løs, avvis) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', filadresse(config, kode, revisjonId))
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')

    xhr.upload.onprogress = (e) => {
      framdrift?.(e.lengthComputable ? e.loaded / e.total : null, e.loaded)
    }
    xhr.onerror = () =>
      avvis(
        new Error(
          'Fikk ikke kontakt med serveren. Sjekk dekningen og at adressen er riktig.',
        ),
      )
    xhr.onabort = () => avvis(new Error('Opplastingen ble avbrutt.'))
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        løs()
        return
      }
      if (xhr.status === 401) {
        meldAvvisning(xhr.status, config)
        avvis(
          new ServerFeil(
            'Denne enheten er ikke godkjent. Skriv inn passordet.',
            IKKE_INNLOGGET,
          ),
        )
        return
      }
      if (xhr.status === 413) {
        avvis(new Error('Fila er for stor for serveren.'))
        return
      }
      let detalj = ''
      try {
        detalj = (JSON.parse(xhr.responseText) as { error?: string }).error ?? ''
      } catch {
        // Ikke JSON — typisk en proxy som svarer for serveren.
      }
      avvis(new Error(detalj || `Serveren svarte ${xhr.status}.`))
    }

    xhr.send(buffer)
  })
}

/**
 * Henter fila for en revisjon.
 *
 * Leses bit for bit framfor med `arrayBuffer()`, slik at framdriften kan vises
 * mens den kommer inn. Uten det står den som skal ut i skogen og ser på en app
 * som ikke gjør noe, i det minuttet et kart bruker på å komme ned.
 */
export async function hentRevisjonsfil(
  config: ServerConfig,
  kode: string,
  revisjonId: string,
  framdrift?: Framdrift,
): Promise<ArrayBuffer> {
  const svar = await fetch(filadresse(config, kode, revisjonId), {
    credentials: 'same-origin',
  }).catch(() => {
    throw new Error('Fikk ikke kontakt med serveren.')
  })
  if (!svar.ok) {
    meldAvvisning(svar.status, config)
    throw await feil(svar)
  }
  if (!svar.body || !framdrift) return svar.arrayBuffer()

  const oppgitt = Number(svar.headers.get('content-length'))
  const total = Number.isFinite(oppgitt) && oppgitt > 0 ? oppgitt : null

  const leser = svar.body.getReader()
  const biter: Uint8Array[] = []
  let lest = 0

  for (;;) {
    const { done, value } = await leser.read()
    if (done) break
    biter.push(value)
    lest += value.byteLength
    framdrift(total ? Math.min(lest / total, 1) : null, lest)
  }

  const samlet = new Uint8Array(lest)
  let plass = 0
  for (const bit of biter) {
    samlet.set(bit, plass)
    plass += bit.byteLength
  }
  return samlet.buffer
}

/** Søker etter en løper på navnet eller Eventor-ID-en, se `lib/personvern.ts`. */
export async function søkPersonvern(config: ServerConfig, søk: string): Promise<Personverntreff[]> {
  const svar = await kall<{ treff: Personverntreff[] }>(
    config,
    `/api/personvern/sok?q=${encodeURIComponent(søk)}`,
  )
  return svar.treff
}

/** Et utdrag av det som er valgt, som løperen kan få: JSON med sporene som GPX. */
export function personvernutdrag(config: ServerConfig, utvalg: Personvernutvalg): Promise<unknown> {
  return kall<unknown>(config, '/api/personvern/utdrag', { method: 'POST', body: JSON.stringify(utvalg) })
}

/** Sletter det som er valgt. Et resultat tar sporet sitt med seg. */
export function slettPersonvern(
  config: ServerConfig,
  utvalg: Personvernutvalg,
): Promise<{ resultater: number; spor: number }> {
  return kall(config, '/api/personvern/slett', { method: 'POST', body: JSON.stringify(utvalg) })
}
