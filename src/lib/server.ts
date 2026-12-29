import { type Klubbprofil, type Klubbprofilsvar, lesKlubbprofil } from './klubbprofil'
import type { Utkastspørsmål, Utkastsvar } from './kartutkastdeling'
import type { DeltTilstede, Tilstedemelding } from './tilstede'
import type { Kartrapport } from './kartrapport'
import type { Resultatendring } from './resultatretting'
import type { Personverntreff, Personvernutvalg } from './personvern'
import type { DelteUtgaver } from './trykk/delteUtgaver'
import type {
  Arkivnorm,
  Kartarkivliste,
  Kartsynlighet,
  Arkivkart,
  Mottakertreff,
  Omriss,
} from './kartarkiv'
import type { Eiendom, Grunneier, OffentligOmråde } from './grunneiere'
import { fraBase64, lesLøpssporinfo, type Løpssporinfo, pakkUt, pakkUtPuls } from './lopsspor'
import type { Pulspunkt, Sporpunkt } from './sporfil'
import type { Kartinfo } from './kartinfo'
import type { Fargejustering } from './fargejustering'
import { lesKlubbfargeliste, type Klubbfargeliste, type Klubbfargeoppsett } from './klubbfarger'
import { lesKlubblogoliste, lesSponsorlogoer, type Klubblogo, type Klubblogoliste, type Sponsorlogo } from './klubblogoer'
import type { Løperlister } from './loperliste'
import type { Modul } from './moduler'
import type { Trinnoppsett } from './trinnoppsett'
import type { Kartkropp } from './kartkropp'
import type { Postregister } from './postregister'
import type { Postmarkering } from './postmarkering'
import type { Klasseplan } from './utkast'
import type { Annotation } from './annotations'
import type { Klokkeoppsett } from './klokke'
import type { Arkivkartinfo } from './arkivkart'
import type { EgetKart, Engangsløype, Engangssporpunkt, Stemplinger } from './engangsloype'
import type { Klokkekart } from './klokkekart'
import type { Oppgave } from './oppgaver'
import type { DeltGeoref } from './georefsynk'
import type { Gjestelenke } from './gjestelenke'
import type { Klokkeløp, Løpsendring, Løpsløype, Løpsresultat, Nyttløp, Opplasting, Tildelt } from './klokkelop'
import type { Bibliotektrening, Bibliotekvalg } from './bibliotek'
import type { CourseRevision, MapRevision, Revision } from './revisions'
import type { ControlStatus } from './types'
import type { McpKobling } from './mcp'
import type { DeltPosisjon, Loggspor, Posisjonsmelding } from './posisjon'
import type {
  Arrangementsrad,
  Bruker,
  Innloggingsvalg,
  Brukerliste,
  Invitasjon,
  Lenkenivå,
  Klubbmedlem,
  MinTilgang,
  MittArrangement,
  Papirkurvrad,
  Passnøkkel,
  Nivå,
  Tilgangsforespørsel,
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
  /**
   * Hva som står ute på postene, se lib/postmarkering.ts. Mangler hos en server
   * fra før feltet fantes; `null` er at ingen har svart.
   */
  postmarkering?: Postmarkering | null
  /**
   * Serien arrangementet hører til, se lib/serie.ts. Mangler hos en server fra
   * før feltet fantes; `null` er ingen serie.
   */
  serie?: string | null
  /**
   * Løperlistene til de gaflede løypene, se lib/loperliste.ts. Mangler hos en
   * server fra før feltet fantes; `null` er at ingen er lagt inn.
   */
  løperlister?: Løperlister | null
  /**
   * Når navnet eller datoen sist ble endret på serveren. `null` er at de står
   * som da arrangementet ble lagt opp; mangler hos en server fra før feltet
   * fantes. Se `synkNavn` i lib/deltarrangement.ts.
   */
  navnEndret?: string | null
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

/** Tidsfrist for vanlige JSON-kall, så hengende mobilnett ikke låser synken. */
const STANDARD_TIMEOUT_MS = 30_000
/** Tidsfrist for opplasting/nedlasting av kartfiler, vedlegg og spor. */
const FIL_TIMEOUT_MS = 5 * 60_000
/** Hvor lenge en strømmende overføring får stå stille før den avbrytes. */
const STILLE_TIMEOUT_MS = 60_000

/**
 * Kombinerer eventuelt innsendt `AbortSignal` med en tidsfrist som ryddes opp
 * når kallet er ferdig, så timere aldri lekker eller holder synk låst.
 */
function medTimeout(
  ytre: AbortSignal | null | undefined,
  ms: number,
): { signal: AbortSignal; forny: () => void; rydd: () => void } {
  const kontroller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | null = null
  const start = () => {
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => kontroller.abort(), ms)
  }
  const vedYtre = () => kontroller.abort()
  if (ytre) {
    if (ytre.aborted) kontroller.abort()
    else ytre.addEventListener('abort', vedYtre, { once: true })
  }
  start()
  return {
    signal: kontroller.signal,
    forny: start,
    rydd: () => {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      ytre?.removeEventListener('abort', vedYtre)
    },
  }
}

async function kall<T>(
  config: ServerConfig,
  sti: string,
  init?: RequestInit,
  /** Skal en avvisning be om passordet? Av for innloggingen selv. */
  varsleAvvisning = true,
  timeoutMs?: number,
): Promise<T> {
  const adresse = `${config.url.replace(/\/$/, '')}${sti}`
  const erBinær =
    init?.body instanceof ArrayBuffer ||
    (typeof Blob !== 'undefined' && init?.body instanceof Blob)
  const frist = medTimeout(init?.signal, timeoutMs ?? (erBinær ? FIL_TIMEOUT_MS : STANDARD_TIMEOUT_MS))

  try {
    let svar: Response
    try {
      svar = await fetch(adresse, {
        // Godkjenningen er en kapsel på vår egen opprinnelse, og `same-origin` er
        // allerede standarden — den står her for å si det høyt, siden kallene
        // ellers ville sluttet å virke uten et eneste synlig hint om hvorfor.
        credentials: 'same-origin',
        ...init,
        signal: frist.signal,
        headers: {
          ...(init?.body && !erBinær
            ? { 'Content-Type': 'application/json' }
            : {}),
          ...init?.headers,
        },
      })
    } catch {
      // Typisk uten dekning, tidsavbrudd eller ved feil adresse.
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
    let tekst: string
    try {
      tekst = await svar.text()
    } catch {
      throw new Error(
        'Fikk ikke kontakt med serveren. Sjekk dekningen og at adressen er riktig.',
      )
    }
    if (!tekst) return null as T
    try {
      return JSON.parse(tekst) as T
    } catch {
      throw new Error('Serveren ga et uventet svar (ikke JSON).')
    }
  } finally {
    frist.rydd()
  }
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
const avvisningslyttere = new Set<Avvisningslytter>()

/** Melder seg på beskjeden. Returnerer en funksjon som melder av igjen. */
export function nårIkkeInnlogget(lytter: Avvisningslytter): () => void {
  avvisningslyttere.add(lytter)
  return () => {
    avvisningslyttere.delete(lytter)
  }
}

function meldAvvisning(status: number, config: ServerConfig) {
  if (status === 401) {
    for (const lytter of [...avvisningslyttere]) lytter(config)
  }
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
      kode,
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
 * arrangørsystemet er på (se `lib/arrangorsystem.ts`), og om en annen tjeneste
 * hos verten har nøkkel hit og kan hente arkivkartet (`lib/arkivkart.ts`).
 * `null` uten svar, så det appen husket sist, gjelder.
 */
export async function hentTjenesteoppsett(
  config: ServerConfig,
): Promise<{ arrangørsystem: boolean; eksternTjeneste: boolean } | null> {
  try {
    // Uten å be om passordet: dette er et oppslag i bakgrunnen, ikke noe
    // brukeren har bedt om.
    const svar = await kall<{ arrangørsystem?: boolean; eksternTjeneste?: boolean }>(
      config,
      '/api/konfig',
      undefined,
      false,
    )
    return svar && typeof svar === 'object'
      ? { arrangørsystem: svar.arrangørsystem === true, eksternTjeneste: svar.eksternTjeneste === true }
      : null
  } catch {
    return null
  }
}

const lesProfilsvar = (svar: Partial<Klubbprofilsvar> | null | undefined): Klubbprofilsvar => ({
  profil: lesKlubbprofil(svar?.profil),
  kilde: svar?.kilde === 'app' || svar?.kilde === 'mappe' ? svar.kilde : null,
  harMappe: svar?.harMappe === true,
  kanStyre: svar?.kanStyre === true,
})

/**
 * Klubbprofilen på serveren (`lib/klubbprofil.ts`), der `profil` er `null`
 * når klubben ikke har noen. `undefined` når serveren ikke svarer, så det
 * appen husker, gjelder videre.
 */
export async function hentKlubbprofil(config: ServerConfig): Promise<Klubbprofilsvar | undefined> {
  try {
    return lesProfilsvar(await kall<Partial<Klubbprofilsvar>>(config, '/api/klubbprofil', undefined, false))
  } catch {
    return undefined
  }
}

/** Lagrer klubbprofilen for alle på tjenesten. Bare for den som kan styre den. */
export async function lagreKlubbprofil(config: ServerConfig, profil: Klubbprofil): Promise<Klubbprofilsvar> {
  return lesProfilsvar(await kall(config, '/api/klubbprofil', { method: 'PUT', body: JSON.stringify(profil) }))
}

/** Tar bort profilen lagret i appen, så den i mappa på serveren gjelder igjen. */
export async function slettKlubbprofil(config: ServerConfig): Promise<Klubbprofilsvar> {
  return lesProfilsvar(await kall(config, '/api/klubbprofil', { method: 'DELETE' }))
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
  /**
   * Om kartfilene til kart fra kartarkivet kan lastes ned og lagres på
   * enheten, se `Bruker.kartfiler` og `lib/kartfilrett.ts`.
   */
  kartfiler: boolean
  /**
   * Adressen KI-assistenter kobles til (MCP), når verten har slått det på.
   * `null` ellers. Se `server/src/mcp/server.ts`.
   */
  mcp: { adresse: string } | null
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
      kartfiler: svar?.kartfiler === true,
      mcp: typeof svar?.mcp?.adresse === 'string' ? { adresse: svar.mcp.adresse } : null,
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

// --- Brukerne på tjenesten -----------------------------------------------------
//
// Se `server/src/ruter/brukere.ts`. Alt unntatt passordbyttet er for en
// administrator. Rollene og kartarkivet gjelder alle brukerne; invitasjonene
// og det å fjerne en bruker bare de lokale (`server/src/lokale.ts`).

export type { Brukerliste }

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
  valg: { rolle: 'admin' | 'medlem' } | { brukerId: string },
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

/** Gir eller tar administratorrollen, eller tilgangen til kartarkivet. */
export function endreBruker(
  config: ServerConfig,
  id: string,
  endring: { rolle?: 'admin' | 'medlem'; kartarkiv?: boolean; kartfiler?: boolean },
): Promise<Brukerliste> {
  return kall(config, `/api/brukere/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(endring),
  })
}

/**
 * Legger inn et medlem fra klubbens medlemsliste som ikke har logget inn ennå,
 * så rollen og kartarkivet kan settes på forhånd.
 */
export function leggTilMedlem(config: ServerConfig, eksternId: string): Promise<Brukerliste> {
  return kall(config, '/api/brukere', { method: 'POST', body: JSON.stringify({ eksternId }) })
}

// --- Administratorenes oversikt over arrangementene ---------------------------
//
// Se `server/src/ruter/tilgang.ts`: at arrangementene finnes og hvem som har
// tilgang, aldri innholdet.

/** Det en administrator ser i «Arrangementer på serveren». */
export interface Arrangementsoversikt {
  arrangementer: Arrangementsrad[]
  /** Det som er slettet, og kan gjenopprettes til fristen er ute. */
  papirkurv: Papirkurvrad[]
  /** Om et arrangørsystem får beskjed når noe slettes. */
  arrangørsystem: boolean
}

const lesOversikt = (svar: Partial<Arrangementsoversikt> | null): Arrangementsoversikt => ({
  arrangementer: Array.isArray(svar?.arrangementer) ? svar.arrangementer : [],
  papirkurv: Array.isArray(svar?.papirkurv) ? svar.papirkurv : [],
  arrangørsystem: svar?.arrangørsystem === true,
})

const oversiktskall = async (
  config: ServerConfig,
  sti: string,
  init?: RequestInit,
): Promise<Arrangementsoversikt> =>
  lesOversikt(await kall<Partial<Arrangementsoversikt>>(config, `/api/arrangementer${sti}`, init))

export function hentArrangementsoversikt(config: ServerConfig): Promise<Arrangementsoversikt> {
  return oversiktskall(config, '')
}

/** Ber eierne om tilgang til arrangementet. De får spørsmålet neste gang de er inne. */
export function beOmTilgang(
  config: ServerConfig,
  id: string,
  melding: string,
): Promise<Arrangementsoversikt> {
  return oversiktskall(config, `/${encodeURIComponent(id)}/foresporsel`, {
    method: 'POST',
    body: JSON.stringify({ melding }),
  })
}

export function trekkForespørsel(config: ServerConfig, id: string): Promise<Arrangementsoversikt> {
  return oversiktskall(config, `/${encodeURIComponent(id)}/foresporsel`, { method: 'DELETE' })
}

/**
 * Sletter arrangementet: det legges i papirkurven på serveren, og kan
 * gjenopprettes derfra til fristen er ute.
 */
export function slettArrangementPåServeren(
  config: ServerConfig,
  id: string,
): Promise<Arrangementsoversikt> {
  return oversiktskall(config, `/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** Tar arrangementet ut av papirkurven, slik det var. */
export function gjenopprettArrangement(
  config: ServerConfig,
  id: string,
): Promise<Arrangementsoversikt> {
  return oversiktskall(config, `/${encodeURIComponent(id)}/gjenopprett`, { method: 'POST' })
}

/** Forespørslene om tilgang den som er inne, skal svare på som eier. */
export async function hentForespørsler(config: ServerConfig): Promise<Tilgangsforespørsel[]> {
  const svar = await kall<{ forespørsler?: Tilgangsforespørsel[] }>(
    config,
    '/api/tilgangsforesporsler',
    undefined,
    false,
  )
  return Array.isArray(svar?.forespørsler) ? svar.forespørsler : []
}

/** Gir tilgangen med nivået, eller avslår med `null`. */
export async function svarPåForespørsel(
  config: ServerConfig,
  forespørsel: Pick<Tilgangsforespørsel, 'shareCode' | 'brukerId'>,
  nivå: Nivå | null,
): Promise<Tilgangsforespørsel[]> {
  const svar = await kall<{ forespørsler: Tilgangsforespørsel[] }>(
    config,
    `/api/events/${encodeURIComponent(forespørsel.shareCode)}/tilgangsforesporsler/${encodeURIComponent(forespørsel.brukerId)}`,
    { method: 'POST', body: JSON.stringify({ nivå }) },
  )
  return svar.forespørsler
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
    /** `null` for et kart som ikke er georeferert: det er da bare for administratorene. */
    omriss: Omriss | null
    kartinfo?: Kartinfo | null
    utsnittAv?: string | null
    annenEier?: boolean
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
  })
  if (felt.omriss) q.set('omriss', JSON.stringify(felt.omriss))
  if (felt.kartinfo) q.set('kartinfo', JSON.stringify(felt.kartinfo))
  if (felt.utsnittAv) q.set('utsnittAv', felt.utsnittAv)
  if (felt.annenEier) q.set('annenEier', '1')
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
    annenEier?: boolean
    bruksavtale?: boolean
    merknader?: string
    norm?: Arkivnorm | null
    normAnnet?: string
    målestokk?: number | null
    /** Klubbens fargeoppsett som er anbefalt for kartet, se `lib/klubbfarger.ts`. */
    fargeoppsett?: string[]
    /** Eiendommene og eierne, se `lib/grunneiere.ts`. */
    grunneiere?: Grunneier[]
  },
): Promise<Kartarkivliste> {
  return kall<Kartarkivliste>(config, `/api/kartarkiv/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(felt),
  })
}

/**
 * Eiendommene innenfor omrisset, fra Matrikkelen hos Kartverket (serveren
 * spør, se `server/src/eiendommer.ts`).
 */
export function hentEiendommer(
  config: ServerConfig,
  omriss: Omriss,
): Promise<{
  eiendommer: Eiendom[]
  avkortet: boolean
  områder: OffentligOmråde[]
  områdefeil: string[]
}> {
  return kall(config, '/api/kartarkiv/eiendommer', {
    method: 'POST',
    body: JSON.stringify({ omriss }),
  }, true, 90_000)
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
  omriss: Omriss | null,
  fraFila: { målestokk: number | null; norm: Arkivnorm | null } = { målestokk: null, norm: null },
): Promise<Kartarkivliste> {
  const q = new URLSearchParams({ filnavn: fil.name })
  if (omriss) q.set('omriss', JSON.stringify(omriss))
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

/** Søker etter noen å gi et kart i arkivet. */
export async function søkKartmottakere(
  config: ServerConfig,
  tekst: string,
): Promise<Mottakertreff[]> {
  const svar = await kall<{ treff: Mottakertreff[] }>(
    config,
    `/api/kartarkiv/mottakere?q=${encodeURIComponent(tekst)}`,
  )
  return svar.treff
}

/** Gir kartet til enkelte brukere (`gi`), eller tar det fra dem (`ta`, bruker-id-er). */
export function endreKartmottakere(
  config: ServerConfig,
  id: string,
  endring: { gi?: ({ brukerId: string } | { eksternId: string })[]; ta?: string[] },
): Promise<Kartarkivliste> {
  return kall<Kartarkivliste>(config, `/api/kartarkiv/${encodeURIComponent(id)}/mottakere`, {
    method: 'PUT',
    body: JSON.stringify(endring),
  })
}

/** Henter kartfila fra arkivet. */
export async function hentFraKartarkiv(
  config: ServerConfig,
  id: string,
): Promise<ArrayBuffer> {
  const adresse = `${config.url.replace(/\/$/, '')}/api/kartarkiv/${encodeURIComponent(id)}/fil`
  const frist = medTimeout(undefined, FIL_TIMEOUT_MS)
  try {
    const svar = await fetch(adresse, { credentials: 'same-origin', signal: frist.signal }).catch(() => {
      throw new Error('Fikk ikke kontakt med serveren.')
    })
    if (!svar.ok) {
      meldAvvisning(svar.status, config)
      throw await feil(svar)
    }
    return await svar.arrayBuffer().catch(() => {
      throw new Error('Fikk ikke kontakt med serveren.')
    })
  } finally {
    frist.rydd()
  }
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

/** Assistentene brukeren har koblet til gjennom MCP, se `lib/mcp.ts`. */
export async function hentMcpKoblinger(config: ServerConfig): Promise<McpKobling[]> {
  const svar = await kall<{ koblinger: McpKobling[] }>(config, '/api/mcp/koblinger')
  return svar.koblinger
}

/** Kobler fra en assistent: nøklene den har, slutter å gjelde med en gang. */
export async function koblFraMcp(config: ServerConfig, id: string): Promise<void> {
  await kall<{ ok: boolean }>(config, `/api/mcp/koblinger/${encodeURIComponent(id)}`, {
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

/** Det `endreKlokkeløp` kan endre ved et løp. Et felt som ikke er med, står. */
export interface Klokkeløpendring extends Løpsendring {
  /** Når (ms) kartet og sporene kan ses fra. `null`: når koden går ut. */
  visningFra?: number | null
  /** Hvem som kan laste opp spor. */
  opplasting?: Opplasting
  offentlig?: boolean
  /** Treningsbiblioteket (lib/bibliotek.ts). `null` tar løpet ut. */
  bibliotek?: Bibliotekvalg | null
  /** Hvilken gafling hver løper skal ha; hele lista hver gang. */
  tildeling?: Tildelt[]
  /** Løypene med postene der de står nå, når noen er flyttet siden løpet ble laget. */
  løyper?: Løpsløype[]
}

/** Endrer ett eller flere valg ved et løp, og svarer med løpet uten resultatene. */
export function endreKlokkeløp(
  config: ServerConfig,
  kode: string,
  id: string,
  endring: Klokkeløpendring,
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

/** Adressen til ett resultat i et klokkeløp. */
const resultatsti = (kode: string, id: string, resultat: string) =>
  `/api/events/${encodeURIComponent(kode)}/klokkelop/${encodeURIComponent(id)}/resultater/${encodeURIComponent(resultat)}`

/** Retter et resultat i et klokkeløp, se `lib/resultatretting.ts`. Gir løpet med resultatene. */
export function rettResultat(
  config: ServerConfig,
  kode: string,
  id: string,
  resultat: string,
  endring: Resultatendring,
): Promise<KlokkeløpMedResultater> {
  return kall<KlokkeløpMedResultater>(config, resultatsti(kode, id, resultat), {
    method: 'PATCH',
    body: JSON.stringify(endring),
  })
}

/** Sletter et resultat i et klokkeløp, med sporet. Gir løpet med resultatene som er igjen. */
export function slettResultat(
  config: ServerConfig,
  kode: string,
  id: string,
  resultat: string,
): Promise<KlokkeløpMedResultater> {
  return kall<KlokkeløpMedResultater>(config, resultatsti(kode, id, resultat), { method: 'DELETE' })
}

export async function slettKlokkeløp(config: ServerConfig, kode: string, id: string): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/klokkelop/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  )
}

/** Treningene i treningsbiblioteket, for den som er logget inn. Se lib/bibliotek.ts. */
export async function hentBibliotek(config: ServerConfig): Promise<Bibliotektrening[]> {
  // Uten å be om passordet: en gjest eller en eldre server har ikke biblioteket.
  const svar = await kall<{ treninger?: Bibliotektrening[] }>(config, '/api/bibliotek', undefined, false)
  return Array.isArray(svar?.treninger) ? svar.treninger : []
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
 * Sletter arrangementet fra serveren (for eieren, med brukere): det legges i
 * papirkurven, der en administrator kan gjenopprette det i 30 dager.
 */
export function slettFraServeren(config: ServerConfig, kode: string): Promise<{ slettet: boolean }> {
  return kall(config, `/api/events/${encodeURIComponent(kode)}`, { method: 'DELETE' })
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
      | 'postmarkering'
      | 'kartkropp'
      | 'utskriftsutgaver'
      | 'serie'
      | 'løperlister'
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

/** Koden serveren svarer med når arrangementet ikke har noe arkivkart. */
export const INGEN_ARKIVKART = 'ingen-arkivkart'

/**
 * Merket til arkivkartet serveren har (`fv`), eller `null` når det ikke har
 * noe. Se lib/arkivkart.ts.
 */
export async function hentArkivkartmerke(config: ServerConfig, kode: string): Promise<string | null> {
  try {
    const svar = await kall<{ fv?: unknown }>(
      config,
      `/api/events/${encodeURIComponent(kode)}/arkivkart`,
    )
    return typeof svar?.fv === 'string' ? svar.fv : null
  } catch (feil) {
    if (feil instanceof ServerFeil && feil.kode === INGEN_ARKIVKART) return null
    throw feil
  }
}

/**
 * Merkene til løypebildene serveren har, etter løype (lib/loypebilder.ts).
 */
export async function hentLøypebildemerker(config: ServerConfig, kode: string): Promise<Map<string, string>> {
  const svar = await kall<{ loyper?: unknown }>(config, `/api/events/${encodeURIComponent(kode)}/loypebilder`)
  const ut = new Map<string, string>()
  if (svar?.loyper && typeof svar.loyper === 'object') {
    for (const [id, fv] of Object.entries(svar.loyper)) if (typeof fv === 'string') ut.set(id, fv)
  }
  return ut
}

/** Laster opp bildet av én løype som rått JPEG, med merket og hjørnene i adressen. */
export async function sendLøypebilde(
  config: ServerConfig,
  kode: string,
  løype: string,
  bilde: { fv: string; hjørner: Arkivkartinfo['hjørner'] },
  jpeg: Uint8Array,
): Promise<void> {
  const q = new URLSearchParams({ fv: bilde.fv, hjorner: JSON.stringify(bilde.hjørner) })
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/loypebilder/${encodeURIComponent(løype)}?${q}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
    },
    true,
    FIL_TIMEOUT_MS,
  )
}

/** Sletter bildet av en løype som ikke finnes lenger. */
export async function slettLøypebilde(config: ServerConfig, kode: string, løype: string): Promise<void> {
  await kall(config, `/api/events/${encodeURIComponent(kode)}/loypebilder/${encodeURIComponent(løype)}`, {
    method: 'DELETE',
  })
}

/** Laster opp arkivkartet, se lib/arkivkart.ts. */
export async function sendArkivkart(
  config: ServerConfig,
  kode: string,
  kart: Arkivkartinfo,
  jpeg: Uint8Array,
): Promise<void> {
  let tekst = ''
  for (let i = 0; i < jpeg.length; i += 0x8000) {
    tekst += String.fromCharCode(...jpeg.subarray(i, i + 0x8000))
  }
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/arkivkart`,
    {
      method: 'PUT',
      body: JSON.stringify({
        fv: kart.fv,
        bredde: kart.bredde,
        hoyde: kart.høyde,
        omrade: kart.område,
        hjorner: kart.hjørner,
        jpeg: btoa(tekst),
      }),
    },
    true,
    // Noen megabyte over mobilnettet: tiden en fil får, ikke et vanlig kall.
    FIL_TIMEOUT_MS,
  )
}

/** En engangsløype slik personen den er bestilt for, ser den. Se lib/engangsloype.ts. */
export interface Engangsbestilling {
  id: string
  /** Kartet i kartarkivet. Tom på eget kart. */
  kart: string
  tittel: string
  /** Adressen kartarkivet vil ha personen tilbake til. */
  tilbake: string
  /** Navnet på løypa arrangementet lages med (løypa eller klassen fra Eventor). */
  loypenavn?: string
  sendt: boolean
  /** Eget kart fra kartarkivet utenfor, se lib/engangsloype.ts. */
  egetKart?: EgetKart
  /** Om kartfila er lastet opp (alltid for MapAnt, som ikke har noen). */
  harKart?: boolean
  spor?: Engangssporpunkt[] | null
  stemplinger?: Stemplinger | null
  /**
   * Kartarkivet ba om at løypa legges og sendes av seg selv: appen legger
   * postene på merkene og sender løypa uten at personen trykker noe.
   */
  auto?: boolean
}

/** Kartfila til en engangsløype på eget kart. */
export async function hentEngangskart(config: ServerConfig, id: string): Promise<ArrayBuffer> {
  const adresse = `${config.url.replace(/\/$/, '')}/api/engangsloyper/${encodeURIComponent(id)}/kart`
  const frist = medTimeout(undefined, FIL_TIMEOUT_MS)
  try {
    const svar = await fetch(adresse, { credentials: 'same-origin', signal: frist.signal }).catch(() => {
      throw new Error('Fikk ikke kontakt med serveren.')
    })
    if (!svar.ok) {
      meldAvvisning(svar.status, config)
      throw await feil(svar)
    }
    return await svar.arrayBuffer().catch(() => {
      throw new Error('Fikk ikke kontakt med serveren.')
    })
  } finally {
    frist.rydd()
  }
}

export function hentEngangsbestilling(config: ServerConfig, id: string): Promise<Engangsbestilling> {
  return kall<Engangsbestilling>(config, `/api/engangsloyper/${encodeURIComponent(id)}`)
}

/**
 * Laster opp bildet av én løype (eller hele kartet, `HELE_KARTET`) som rått
 * JPEG. Gir størrelsen serveren leste av fila.
 */
export async function sendEngangsbilde(
  config: ServerConfig,
  id: string,
  løype: string,
  jpeg: Uint8Array,
): Promise<{ bredde: number; hoyde: number }> {
  return kall(
    config,
    `/api/engangsloyper/${encodeURIComponent(id)}/bilder/${encodeURIComponent(løype)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      body: new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }),
    },
    true,
    FIL_TIMEOUT_MS,
  )
}

/**
 * Sender løypene til kartarkivet, med bildene lastet opp først
 * (`sendEngangsbilde`). Et nytt sending erstatter det forrige.
 */
export async function sendEngangsløyper(
  config: ServerConfig,
  id: string,
  løyper: Engangsløype[],
  /** Klokkeavviket løperen endte på, på eget kart med stemplinger. */
  klokkeavvik?: number,
): Promise<void> {
  await kall(config, `/api/engangsloyper/${encodeURIComponent(id)}/loyper`, {
    method: 'PUT',
    body: JSON.stringify({ loyper: løyper, ...(klokkeavvik !== undefined ? { klokkeavvik } : {}) }),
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

/**
 * Alle punktene i et løpsspor, eller bare de som er kommet til etter `etter`
 * (ms). Pulsen er med når sporet har den og den som spør, skal ha den.
 */
export async function hentLøpssporpunkter(
  config: ServerConfig,
  kode: string,
  id: string,
  etter?: number,
): Promise<{ punkter: Sporpunkt[]; puls?: Pulspunkt[] }> {
  const qs = etter !== undefined && Number.isFinite(etter) ? `?etter=${Math.floor(etter)}` : ''
  const svar = await kall<{ punkter?: unknown; puls?: unknown }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/lopsspor/${encodeURIComponent(id)}${qs}`,
  )
  if (typeof svar?.punkter !== 'string') throw new Error('Serveren sendte ikke sporet.')
  const punkter = pakkUt(fraBase64(svar.punkter))
  if (typeof svar.puls !== 'string') return { punkter }
  try {
    return { punkter, puls: pakkUtPuls(fraBase64(svar.puls)) }
  } catch {
    // Et format appen ikke kjenner ennå: sporet kan spilles av uten.
    return { punkter }
  }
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
    { method: 'PUT', body: JSON.stringify({ navn }) },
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
    { method: 'PUT', body: JSON.stringify({ skjult }) },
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

/** Sender endringene i det felles kartutkastet, og henter de andres. Se lib/kartutkastkobling.ts. */
export async function synkKartutkast(
  config: ServerConfig,
  kode: string,
  revId: string,
  spm: Utkastspørsmål,
): Promise<Utkastsvar> {
  return kall<Utkastsvar>(
    config,
    `/api/events/${encodeURIComponent(kode)}/kartutkast/${encodeURIComponent(revId)}`,
    { method: 'POST', body: JSON.stringify(spm) },
  )
}

/** Lukker utkastet mens det skrives inn i en kartversjon. `false` når noen kom imellom. */
export async function lukkKartutkast(
  config: ServerConfig,
  kode: string,
  revId: string,
  kropp: { enhet: string; navn: string } & ({ seq: number } | { åpne: true }),
): Promise<boolean> {
  const svar = await kall<{ ok: boolean }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/kartutkast/${encodeURIComponent(revId)}/lukk`,
    { method: 'POST', body: JSON.stringify(kropp) },
  )
  return svar.ok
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
  return `${config.url.replace(/\/$/, '')}/api/events/${encodeURIComponent(kode)}/vedlegg/${encodeURIComponent(id)}`
}

/** Laster opp fila til et vedlegg. Kan gjentas: samme id er samme fil. */
export async function sendVedlegg(
  config: ServerConfig,
  kode: string,
  id: string,
  fil: Blob,
): Promise<void> {
  await kall(
    config,
    `/api/events/${encodeURIComponent(kode)}/vedlegg/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: fil,
      headers: { 'Content-Type': fil.type || 'application/octet-stream' },
    },
  )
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
 * Ber serveren la kartversjonen vise til fila til et kart i kartarkivet,
 * framfor at fila lastes opp. `sha256` er av fila appen har: serveren
 * lenker bare når den er lik arkivfila. Svarer om det ble gjort.
 */
export async function lenkTilKartarkiv(
  config: ServerConfig,
  kode: string,
  revisjonId: string,
  kart: string,
  sha256: string,
): Promise<boolean> {
  const svar = await kall<{ lenket?: boolean }>(
    config,
    `/api/events/${encodeURIComponent(kode)}/revisions/${encodeURIComponent(revisjonId)}/arkivkart`,
    { method: 'PUT', body: JSON.stringify({ kart, sha256 }) },
  )
  return svar?.lenket === true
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
  return `${config.url.replace(/\/$/, '')}/api/events/${encodeURIComponent(kode)}/revisions/${encodeURIComponent(revisjonId)}/file`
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

    // Avbryt bare når opplastingen har stått helt stille: en stor kartfil på
    // svakt mobilnett får bruke den tiden den trenger så lenge den flytter seg.
    let stilleTimer: ReturnType<typeof setTimeout> | null = null
    let tidsavbrutt = false
    const rydd = () => {
      if (stilleTimer !== null) {
        clearTimeout(stilleTimer)
        stilleTimer = null
      }
    }
    const forny = () => {
      rydd()
      stilleTimer = setTimeout(() => {
        tidsavbrutt = true
        xhr.abort()
      }, STILLE_TIMEOUT_MS)
    }
    forny()

    xhr.upload.onprogress = (e) => {
      forny()
      framdrift?.(e.lengthComputable ? e.loaded / e.total : null, e.loaded)
    }
    xhr.onerror = () => {
      rydd()
      avvis(
        new Error(
          'Fikk ikke kontakt med serveren. Sjekk dekningen og at adressen er riktig.',
        ),
      )
    }
    xhr.onabort = () => {
      rydd()
      avvis(
        new Error(
          tidsavbrutt
            ? 'Opplastingen stoppet opp. Sjekk dekningen og prøv igjen.'
            : 'Opplastingen ble avbrutt.',
        ),
      )
    }
    xhr.onload = () => {
      rydd()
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
  const frist = medTimeout(undefined, framdrift ? STILLE_TIMEOUT_MS : FIL_TIMEOUT_MS)
  try {
    const svar = await fetch(filadresse(config, kode, revisjonId), {
      credentials: 'same-origin',
      signal: frist.signal,
    }).catch(() => {
      throw new Error('Fikk ikke kontakt med serveren.')
    })
    if (!svar.ok) {
      meldAvvisning(svar.status, config)
      throw await feil(svar)
    }
    if (!svar.body || !framdrift) {
      return await svar.arrayBuffer().catch(() => {
        throw new Error('Fikk ikke kontakt med serveren.')
      })
    }

    // En komprimert fil har ikke lengden sin i `content-length`.
    const oppgitt = Number(svar.headers.get('x-filstorrelse') ?? svar.headers.get('content-length'))
    const total = Number.isFinite(oppgitt) && oppgitt > 0 ? oppgitt : null

    const leser = svar.body.getReader()
    const biter: Uint8Array[] = []
    let lest = 0

    try {
      for (;;) {
        const { done, value } = await leser.read()
        if (done) break
        frist.forny()
        biter.push(value)
        lest += value.byteLength
        framdrift(total ? Math.min(lest / total, 1) : null, lest)
      }
    } catch {
      throw new Error('Nedlastingen ble avbrutt. Sjekk dekningen og prøv igjen.')
    } finally {
      leser.releaseLock()
    }

    const samlet = new Uint8Array(lest)
    let plass = 0
    for (const bit of biter) {
      samlet.set(bit, plass)
      plass += bit.byteLength
    }
    return samlet.buffer
  } finally {
    frist.rydd()
  }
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
): Promise<{ resultater: number; spor: number; tildelinger: number; løpere: number }> {
  return kall(config, '/api/personvern/slett', { method: 'POST', body: JSON.stringify(utvalg) })
}
