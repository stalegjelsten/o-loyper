import { LEVETID_DAGER } from '../../src/lib/lopsspor.ts'
import { normaliserServerUrl } from './api.ts'
import { EVENTOR_URL, type EventorOppsett } from './eventor.ts'
import { GIR_BRUKERE, lesEventorOppsett, lesMåtenavn, type Måtenavn } from './innloggingsmater.ts'
import { normaliserVarselUrl } from './varsel.ts'

/**
 * Alt verten stiller inn, lest fra miljøet på ett sted.
 *
 * Hver variabel står beskrevet i `.env.eksempel`; compose-filene sender hele
 * `.env` inn i containeren (`SERVER_URL` settes av `DOMENE` med Caddy). Resten av serveren leser aldri
 * `process.env` selv: den får `Konfig`, så en ny variabel er en linje her og en
 * i `.env.eksempel`, og testene kan prøve oppsettet uten å røre miljøet.
 *
 * Et oppsett som ikke henger sammen, gir `Konfigfeil`, og serveren starter
 * ikke. Å falle tilbake på noe som virker, ville gitt en tjeneste med en annen
 * innlogging enn verten trodde hen hadde satt opp. Det som bare gjør en
 * valgfri ting umulig (en adresse som ikke er en adresse), blir en advarsel i
 * loggen.
 */

export type Miljø = Record<string, string | undefined>

export interface Konfig {
  /** Porten serveren lytter på inne i containeren. */
  port: number
  /** Basen og de opplastede filene. */
  dataDir: string
  /** Mappa med klubbprofilen (`KLUBBPROFIL`), standard `klubbprofil` i datamappa. */
  klubbprofil: string
  /** Den bygde appen (`dist`). */
  klientDir: string
  /** Adressen tjenesten nås på utenfra (bare opprinnelsen), om den er satt. */
  serverUrl: string | undefined
  /** Innloggingsmåtene i `INNLOGGING`, se `innloggingsmater.ts`. */
  måter: Måtenavn[]
  /** Det felles passordet; påkrevd når `måter` har `passord`. */
  appPassord: string | undefined
  /** Nøkkelen en annen tjeneste hos verten slipper inn med. */
  tjenestenøkkel: string | undefined
  /** Pinget når en ny løypeversjon tas i bruk, se `varsel.ts`. */
  varsel: { url: string; hemmelighet: string | undefined } | undefined
  /** Eventor som innloggingsmåte, når `måter` har `eventor`. */
  eventorInnlogging: EventorOppsett | undefined
  /** Klubbens API-nøkkel i Eventor alene, til brikketidene. */
  eventorApi: { nøkkel: string; url: string } | undefined
  /** Navnet på tjenesten slik løperne kjenner den. */
  instansnavn: string | undefined
  /** Hvor mange dager løpssporene tas vare på. */
  sporLevetidDager: number
  /**
   * Koblingen til arrangørsystemet (`ARRANGORSYSTEM`), av som standard: klasseplanen
   * og postregisteret derfra, utkastene av klasseplanen og brikketidene fra
   * løpet arrangementet er koblet til. Det som ikke er laget for arrangørsystemet —
   * tjenestenøkkelen, varslene, IOF XML-fila og tilgangene en tjeneste setter —
   * virker uten.
   */
  arrangørsystem: boolean
  /** Hvem som er behandlingsansvarlig, til `/personvern` (`PERSONVERN_ANSVARLIG`). */
  personvernAnsvarlig: string | undefined
  /** Hvor man spør om personvern (`PERSONVERN_KONTAKT`), helst en e-postadresse. */
  personvernKontakt: string | undefined
  /**
   * Hvor kildekoden ligger, til `/kildekode` (AGPL-3.0-or-later krever at den
   * tilbys alle som bruker tjenesten): en lenke (`KILDEKODE_URL`) og fila
   * bildet bygger av `git archive` (`KILDEKODE_FIL`, standard
   * `./kildekode.tar.gz`).
   */
  kildekode: { url: string | undefined; fil: string }
  /**
   * Antall betrodde omvendte proxier foran serveren (`ANTALL_PROXIER`, standard 1).
   * Brukes for å lese riktig ledd fra høyre i `X-Forwarded-For` uten at en klient
   * kan forfalske avsenderadressen. `0` stoler ikke på videresendte hoder.
   */
  antallProxier: number
  /**
   * MCP for KI-assistenter (`MCP`), av som standard: `/mcp` og innloggingen
   * med OAuth, se `mcp/server.ts`. Krever brukere og `SERVER_URL`.
   */
  mcp: boolean
}

/** Et oppsett serveren ikke kan starte med. Meldingen er til verten. */
export class Konfigfeil extends Error {}

/** Minste lengde på `TJENESTE_NOKKEL`: den som har den, er eier av alt. */
export const MINSTE_TJENESTENØKKEL = 24

function tekst(miljø: Miljø, navn: string): string | undefined {
  return miljø[navn]?.trim() || undefined
}

function port(rå: string | undefined): number {
  if (!rå) return 8080
  const n = Number(rå)
  if (!Number.isInteger(n) || n < 1 || n > 65535) {
    throw new Konfigfeil(`PORT «${rå}» er ikke et portnummer.`)
  }
  return n
}

function antallProxier(rå: string | undefined): number {
  if (!rå) return 1
  const n = Number(rå)
  if (!Number.isInteger(n) || n < 0 || n > 10) {
    throw new Konfigfeil(`ANTALL_PROXIER «${rå}» må være et heltall mellom 0 og 10.`)
  }
  return n
}

const PÅ = new Set(['på', 'pa', 'ja', 'true', '1', 'on', 'yes'])
const AV = new Set(['av', 'nei', 'false', '0', 'off', 'no'])

/** En bryter i miljøet: tom er av, og et ord den ikke kjenner, stanser oppstarten. */
function bryter(navn: string, rå: string | undefined): boolean {
  if (!rå) return false
  const ord = rå.toLowerCase()
  if (PÅ.has(ord)) return true
  if (AV.has(ord)) return false
  throw new Konfigfeil(`${navn} «${rå}» er verken på eller av. Skriv «${navn}=på» eller la den stå tom.`)
}

function sporLevetid(rå: string | undefined, advarsler: string[]): number {
  if (!rå) return LEVETID_DAGER
  const n = Number(rå)
  if (!Number.isFinite(n) || n < 1) {
    advarsler.push(
      `SPOR_LEVETID_DAGER «${rå}» er ikke et antall dager, og sporene tas vare på i ${LEVETID_DAGER} dager`,
    )
    return LEVETID_DAGER
  }
  return Math.floor(n)
}

/**
 * Leser oppsettet fra miljøet. Kaster `Konfigfeil` når serveren ikke kan
 * starte med det, og gir advarslene som skal i loggen ved siden av.
 */
export function lesKonfig(miljø: Miljø): { konfig: Konfig; advarsler: string[] } {
  const advarsler: string[] = []

  let måter: Måtenavn[]
  try {
    måter = lesMåtenavn(miljø.INNLOGGING)
  } catch (feil) {
    throw new Konfigfeil(feil instanceof Error ? feil.message : String(feil))
  }

  const appPassord = tekst(miljø, 'APP_PASSORD')
  if (måter.includes('passord') && !appPassord) {
    // Et innebygd standardpassord som slår inn når variabelen mangler, ville gitt
    // en tjeneste som så beskyttet ut, og var det for alle som hadde lest
    // kildekoden. Å stanse med en beskjed er den eneste feilen som ikke kan overses.
    throw new Konfigfeil(
      'APP_PASSORD er ikke satt. Skriv passordet i en «.env»-fil i rota\n' +
        '         (APP_PASSORD=…), eller sett variabelen i miljøet.\n' +
        '         Se «.env.eksempel».',
    )
  }

  const tjenestenøkkel = tekst(miljø, 'TJENESTE_NOKKEL')
  if (tjenestenøkkel && tjenestenøkkel.length < MINSTE_TJENESTENØKKEL) {
    throw new Konfigfeil(
      `TJENESTE_NOKKEL må være minst ${MINSTE_TJENESTENØKKEL} tegn. Lag en med «openssl rand -base64 32».`,
    )
  }

  const råServerUrl = tekst(miljø, 'SERVER_URL')
  const serverUrl = normaliserServerUrl(råServerUrl)
  if (råServerUrl && !serverUrl) {
    // Ingen grunn til å nekte å starte: uten en brukbar adresse bruker appen
    // adressen den selv ble hentet fra.
    advarsler.push(`SERVER_URL «${råServerUrl}» er ikke en http- eller https-adresse, og oppgis ikke til appen`)
  }

  if (måter.includes('passkey')) {
    // En nøkkel er en snarvei til en bruker, og det felles passordet har ingen.
    if (!måter.some((navn) => GIR_BRUKERE.includes(navn))) {
      throw new Konfigfeil(
        'INNLOGGING: «passkey» trenger en måte som gir brukere ved siden av seg, ' +
          `for eksempel «eventor,passkey». Måter som gir brukere: ${GIR_BRUKERE.join(', ')}.`,
      )
    }
    // Nøkkelen bindes til vertsnavnet, og det må serveren vite uten å stole på
    // hva forespørselen påstår.
    if (!serverUrl) {
      throw new Konfigfeil('INNLOGGING: «passkey» trenger SERVER_URL, adressen tjenesten nås på.')
    }
  }

  const mcp = bryter('MCP', tekst(miljø, 'MCP'))
  if (mcp) {
    // En assistent kobles til en bruker; det felles passordet har ingen.
    if (!måter.some((navn) => GIR_BRUKERE.includes(navn))) {
      throw new Konfigfeil(
        `MCP trenger en innloggingsmåte som gir brukere. Måter som gir brukere: ${GIR_BRUKERE.join(', ')}.`,
      )
    }
    // Adressen står i nøklene og i det assistenten finner om tjenesten.
    if (!serverUrl) throw new Konfigfeil('MCP trenger SERVER_URL, adressen tjenesten nås på.')
  }

  let eventorInnlogging: EventorOppsett | undefined
  if (måter.includes('eventor')) {
    try {
      eventorInnlogging = lesEventorOppsett(miljø)
    } catch (feil) {
      throw new Konfigfeil(feil instanceof Error ? feil.message : String(feil))
    }
  }

  const råVarselUrl = tekst(miljø, 'VARSEL_URL')
  const varselUrl = normaliserVarselUrl(råVarselUrl)
  if (råVarselUrl && !varselUrl) {
    advarsler.push(
      `VARSEL_URL «${råVarselUrl}» er ikke en http- eller https-adresse, og ingen får beskjed om nye løypeversjoner`,
    )
  }

  const eventornøkkel = tekst(miljø, 'EVENTOR_API_KEY')

  const arrangørsystem = bryter('ARRANGORSYSTEM', tekst(miljø, 'ARRANGORSYSTEM'))
  if (!arrangørsystem && varselUrl && tekst(miljø, 'VARSEL_HEMMELIGHET')) {
    // Slik var en server koblet til arrangørsystemet satt opp før bryteren fantes.
    // Varslene sendes fortsatt, men resten av koblingen er av til verten slår
    // den på.
    advarsler.push(
      'VARSEL_URL og VARSEL_HEMMELIGHET er satt, men ARRANGORSYSTEM er av: klasseplanen, ' +
        'postregisteret og brikketidene fra arrangørsystemet er slått av. Sett ARRANGORSYSTEM=på for å bruke dem.',
    )
  }

  return {
    konfig: {
      port: port(tekst(miljø, 'PORT')),
      dataDir: tekst(miljø, 'DATA_DIR') ?? './data',
      klubbprofil: tekst(miljø, 'KLUBBPROFIL') ?? `${tekst(miljø, 'DATA_DIR') ?? './data'}/klubbprofil`,
      klientDir: tekst(miljø, 'CLIENT_DIR') ?? './dist',
      serverUrl,
      måter,
      appPassord,
      tjenestenøkkel,
      varsel: varselUrl ? { url: varselUrl, hemmelighet: tekst(miljø, 'VARSEL_HEMMELIGHET') } : undefined,
      eventorInnlogging,
      eventorApi: eventornøkkel
        ? { nøkkel: eventornøkkel, url: tekst(miljø, 'EVENTOR_URL')?.replace(/\/+$/, '') || EVENTOR_URL }
        : undefined,
      instansnavn: tekst(miljø, 'INSTANSNAVN'),
      sporLevetidDager: sporLevetid(tekst(miljø, 'SPOR_LEVETID_DAGER'), advarsler),
      arrangørsystem,
      personvernAnsvarlig: tekst(miljø, 'PERSONVERN_ANSVARLIG'),
      personvernKontakt: tekst(miljø, 'PERSONVERN_KONTAKT'),
      kildekode: {
        url: tekst(miljø, 'KILDEKODE_URL'),
        fil: tekst(miljø, 'KILDEKODE_FIL') ?? './kildekode.tar.gz',
      },
      antallProxier: antallProxier(tekst(miljø, 'ANTALL_PROXIER')),
      mcp,
    },
    advarsler,
  }
}
