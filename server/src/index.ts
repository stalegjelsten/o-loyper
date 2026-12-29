import { createServer, type IncomingMessage } from 'node:http'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { basename, extname, join, normalize } from 'node:path'
import { createGzip } from 'node:zlib'
import { byggRuter } from './api.ts'
import { Mcplager } from './mcp/lager.ts'
import { lagMcp } from './mcp/server.ts'
import { Adgang } from './adgang.ts'
import { lesCookie, Portvakt } from './auth.ts'
import { Brukerlager } from './brukere.ts'
import { GJEST_COOKIE, Gjestelager } from './gjester.ts'
import { innloggingsside } from './innlogging.ts'
import { FILER_MED_APPNAVN, medAppnavn, STANDARD_APPNAVN } from './appnavn.ts'
import { erServiceWorkerOppslag, UTLOGGET_SERVICE_WORKER } from './utlogget.ts'
import { eventormåte, type Innloggingsmåte, lokalmåte, passordmåte, somValg } from './innloggingsmater.ts'
import { type Konfig, lesKonfig } from './konfig.ts'
import { Løpssporlager } from './lopsspor.ts'
import { lesProfilmappe } from './klubbprofil.ts'
import { autentiserMotEventor, hentMedlemmer } from './eventor.ts'
import { lagBrikkehenter, lagArrangørløpoppslag } from './brikketider.ts'
import { lagSponsorhenter } from './sponsorer.ts'
import { invitasjonsside } from './invitasjonsside.ts'
import { KILDE as LOKAL_KILDE, Lokalbrukere } from './lokale.ts'
import { Medlemsliste } from './medlemmer.ts'
import { Engangsløypelager } from './engangsloyper.ts'
import { Kartutkastlager } from './kartutkast.ts'
import { Passnøkler, passkeyOppsett } from './passkey.ts'
import { cacheControlFor, erBygdFil, erÅpenStatiskFil, medSkriptNonce, settSikkerhetshoder } from './sikkerhet.ts'
import { Store } from './store.ts'
import { Kartarkivdata } from './kartarkiv.ts'
import { lagArrangementsvarsler, lagStatusvarsler, lagVarsler } from './varsel.ts'

/**
 * Serveren for delt løypelegging.
 *
 * Én prosess som gjør to ting: svarer på `/api/*` og serverer den bygde appen.
 * Å dele det i to containere med en nginx foran ville vært mer å holde i live på
 * en Raspberry Pi, og gitt lite tilbake.
 *
 * TLS termineres utenfor — appen bor bak en omvendt proxy på et eget
 * underdomene. Innenfor er HTTP greit, og det holder oppsettet her fritt for
 * sertifikater som skal fornyes.
 *
 * Alt er bak innlogging, både API-et og appfila. Verten velger måten i
 * `INNLOGGING`, se `innloggingsmater.ts`; uten den gjelder ett felles passord,
 * se `auth.ts`.
 */

// `.env` leses før variablene under: passordet hører hjemme der, ikke i git.
// Fila er valgfri — i containeren sender compose dem inn fra `.env`,
// og da finnes den ikke.
try {
  process.loadEnvFile(join(import.meta.dirname, '../../.env'))
} catch {
  // Ingen `.env` her. Helt i orden; da må variablene komme fra miljøet.
}

/** Stanser oppstarten med en beskjed verten kan gjøre noe med. */
function stans(melding: string): never {
  console.error(`[server] ${melding}`)
  process.exit(1)
}

/** Oppsettet fra miljøet, se `konfig.ts`. Henger det ikke sammen, starter ikke serveren. */
function lesOppsett(): Konfig {
  try {
    const { konfig, advarsler } = lesKonfig(process.env)
    for (const advarsel of advarsler) console.error(`[server] ${advarsel}`)
    return konfig
  } catch (feil) {
    stans(feil instanceof Error ? feil.message : String(feil))
  }
}

const konfig = lesOppsett()
/** Navnet brukerne ser: `INSTANSNAVN`, ellers O-løyper. Se `appnavn.ts`. */
const APPNAVN = konfig.instansnavn?.trim().slice(0, 40) || STANDARD_APPNAVN
const PORT = konfig.port
const DATA = konfig.dataDir
const KLIENT = konfig.klientDir
const SERVER_URL = konfig.serverUrl
const MÅTENAVN = konfig.måter

const store = new Store(DATA)
const brukere = new Brukerlager(store.db)
const gjester = new Gjestelager(store.db)
/**
 * Portvakta signerer klokkenøklene med en nøkkel avledet av passordet. Finnes
 * det et passord, brukes det også når innloggingen er en annen: da overlever
 * klokkene som alt er koblet, at verten bytter innloggingsmåte. Uten passord
 * lages en hemmelighet som følger basen.
 */
const portvakt = new Portvakt(konfig.appPassord ?? brukere.hemmelighet(), {
  bareSignering: !MÅTENAVN.includes('passord'),
})

/** De lokale brukerne, når verten har `lokal` i `INNLOGGING`, se `lokale.ts`. */
const lokale = MÅTENAVN.includes('lokal') ? new Lokalbrukere(store.db, brukere) : undefined

/** Passnøkkelen er ikke et skjema på innloggingssida, se under. */
const måter: Innloggingsmåte[] = MÅTENAVN.filter((navn) => navn !== 'passkey').map((navn) =>
  navn === 'eventor' && konfig.eventorInnlogging
    ? eventormåte(konfig.eventorInnlogging)
    : navn === 'lokal' && lokale
      ? lokalmåte(lokale)
      : passordmåte(portvakt),
)

const adgang = new Adgang(portvakt, brukere, {
  måter,
  tjenestenøkkel: konfig.tjenestenøkkel,
})

/**
 * Passnøklene, når verten har `passkey` i `INNLOGGING`, se `passkey.ts`.
 * `lesKonfig` har alt sjekket at det står en måte som gir brukere ved siden
 * av, og at `SERVER_URL` er satt.
 */
async function byggPasskey(): Promise<Passnøkler | undefined> {
  if (!MÅTENAVN.includes('passkey') || !SERVER_URL) return undefined
  const nøkler = new Passnøkler(brukere, passkeyOppsett(SERVER_URL))
  try {
    await nøkler.lastInn()
  } catch {
    stans(
      'INNLOGGING: «passkey» trenger pakka @simplewebauthn/server. ' +
        'Kjør «npm ci» i rota, eller i «server» når bare serveren skal kjøres.',
    )
  }
  return nøkler
}

const passkey = await byggPasskey()
console.log(`[server] innlogging: ${MÅTENAVN.join(', ')}`)
if (konfig.arrangørsystem) console.log('[server] koblingen til arrangørsystemet er på')
{
  // Klubbprofilen leses ved hver henting; her bare for å si fra i loggen.
  const { profil, feil } = lesProfilmappe(konfig.klubbprofil)
  if (profil) console.log(`[server] klubbprofil «${profil.kortnavn}» fra ${konfig.klubbprofil}`)
  for (const f of feil) console.warn(`[server] klubbprofilen: ${f}`)
}

/**
 * Pinget til arrangørsystemet når en ny løypeversjon tas i bruk, og når laget
 * fører noe på postene, se `varsel.ts`.
 *
 * Valgfritt: uten `VARSEL_URL` sendes ingenting, og mottakeren får spørre selv.
 */
const varselOppsett = konfig.varsel
const varsler = varselOppsett ? lagVarsler(varselOppsett) : undefined

/**
 * Medlemslista til klubben, så en eier kan gi et medlem tilgang før hen har
 * vært innom. Med Eventor er det klubbens medlemmer der; ellers de lokale
 * brukerne, som er et oppslag i basen og derfor ikke huskes mellom søkene.
 */
const eventorInnlogging = konfig.eventorInnlogging
const medlemmer = eventorInnlogging
  ? new Medlemsliste('eventor', () => hentMedlemmer(eventorInnlogging))
  : lokale
    ? new Medlemsliste(LOKAL_KILDE, () => Promise.resolve(lokale.medlemmer()), Date.now, 0)
    : undefined

/**
 * Eventor-brukere fra hvilken som helst klubb, til opplasting av spor i et
 * klokkeløp som slipper dem til (`Klokkeløp.opplasting === 'eventor'`). De
 * logges ikke inn i appen, se `POST /api/lop/:kode/eventor`.
 */
const eventorperson = eventorInnlogging
  ? async (brukernavn: string, passord: string) => {
      const person = await autentiserMotEventor(eventorInnlogging, brukernavn, passord)
      return person ? { personId: person.personId, navn: person.navn || brukernavn } : null
    }
  : undefined

/**
 * Brikketidene til klokkeløpene: fra arrangørsystemet, ved siden av pinget
 * (samme adresse og hemmelighet), og rett fra Eventor når klubbens nøkkel er
 * satt. Se `brikketider.ts`.
 */
const brikkeoppsett = {
  arrangør: konfig.arrangørsystem && varselOppsett?.hemmelighet
    ? { varselUrl: varselOppsett.url, hemmelighet: varselOppsett.hemmelighet }
    : undefined,
  eventor: konfig.eventorApi,
}
const brikketider = lagBrikkehenter(brikkeoppsett)
const arrangørløp = lagArrangørløpoppslag(brikkeoppsett)
/** Sponsorene til arrangementet, fra arrangørsystemet. Se `sponsorer.ts`. */
const sponsorer = lagSponsorhenter(brikkeoppsett)

/** Koblingene til KI-assistenter, når verten har `MCP=på`, se `mcp/server.ts`. */
const mcplager = konfig.mcp ? new Mcplager(store.db) : undefined

const ruter = byggRuter(store, portvakt, {
  adgang,
  mcp: mcplager,
  passkey,
  gjester,
  medlemmer,
  eventorperson,
  brikketider,
  arrangørløp,
  sponsorer,
  instansnavn: konfig.instansnavn,
  arrangørsystem: konfig.arrangørsystem,
  klubbprofil: konfig.klubbprofil,
  personvern: {
    ansvarlig: konfig.personvernAnsvarlig,
    kontakt: konfig.personvernKontakt,
    måter: MÅTENAVN,
    sporLevetidDager: konfig.sporLevetidDager,
    eventorApi: konfig.eventorApi !== undefined,
    tjenestenøkkel: konfig.tjenestenøkkel !== undefined,
    mcp: konfig.mcp,
  },
  kildekode: konfig.kildekode,
  løpsspor: new Løpssporlager(store.db, { levetidDager: konfig.sporLevetidDager }),
  lokale,
  serverUrl: SERVER_URL,
  antallProxier: konfig.antallProxier,
  varsle: varsler ? (varsel) => void varsler(varsel) : undefined,
  // Og når laget fører noe på postene, så oppgavene der følger skogen.
  varsleStatus: varselOppsett ? lagStatusvarsler(varselOppsett) : undefined,
  // Og når et arrangement slettes eller gjenopprettes, så koblingen der ryddes.
  varsleArrangement: varselOppsett
    ? (hendelse, eventId) => void lagArrangementsvarsler(varselOppsett)(hendelse, eventId)
    : undefined,
  serverApp: (req, res) => serverKlient(req, res),
})

/**
 * MCP-endepunktet og innloggingen for assistentene. Ligger foran ruteren:
 * assistenten har ingen kapsel, og spør fra en annen maskin.
 */
const mcp =
  mcplager && SERVER_URL
    ? lagMcp({ ruter, adgang, lager: mcplager, serverUrl: SERVER_URL, appnavn: APPNAVN })
    : undefined
if (mcp) console.log(`[server] MCP for KI-assistenter på ${SERVER_URL}/mcp`)

const KOMPRIMERBARE = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.webmanifest',
  '.svg',
])

const KLIENT_ROT = normalize(KLIENT)

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

const server = createServer((req, res) => {
  settSikkerhetshoder(res)
  void (async () => {
    if (mcp && (await mcp(req, res))) return
    if (await ruter.håndter(req, res)) return
    // Et api-kall ingen rute tok, skal ikke besvares med app-skallet: en app
    // som venter JSON ville fått 200 og HTML, og strandet på en melding om
    // ugyldig JSON framfor «adressen finnes ikke».
    if ((req.url ?? '').startsWith('/api/')) {
      svarJson(res, 404, { error: 'Ukjent adresse.', code: 'ukjent-adresse' }, req)
      return
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end()
      return
    }
    const sti = new URL(req.url ?? '/', 'http://lokal').pathname
    // En invitasjonslenke åpner sin egen side, foran innloggingen: den som har
    // fått den, har ingen bruker å logge inn med ennå. Se `lokale.ts`.
    const invitasjon = /^\/invitasjon\/([\w-]{1,128})$/.exec(sti)?.[1]
    if (invitasjon && lokale) {
      const { html, csp } = medSkriptNonce(
        invitasjonsside(invitasjon, lokale.invitasjon(invitasjon), APPNAVN),
      )
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'content-length': Buffer.byteLength(html),
        // Koden står i adressen: sida skal ikke ligge igjen noe sted.
        'cache-control': 'no-store',
        'referrer-policy': 'no-referrer',
        'content-security-policy': csp,
      })
      res.end(req.method === 'HEAD' ? undefined : html)
      return
    }
    if (erÅpenStatiskFil(sti)) {
      serverKlient(req, res, false)
      return
    }
    // Også appfila er bak passordet. Å slippe ut skallet og bare stenge API-et
    // ville gitt en app som lar seg bruke lokalt av hvem som helst — den lagrer
    // arrangementer i nettleseren og virker uten dekning med vilje.
    // En gjestelenke slipper også inn til appen, se `POST /api/gjest`. Hva den
    // får ut av API-et, avgjøres der, av nøkkelen i adressen.
    const gjest = gjester.finn(lesCookie(req.headers.cookie, GJEST_COOKIE) ?? '')
    if (!adgang.erGodkjent(req) && !gjest) {
      // Unntaket: en installert app som er logget ut, må kunne slippe den
      // lagrede utgaven for å komme til innloggingen. Se `utlogget.ts`.
      if (erServiceWorkerOppslag(req)) {
        res.writeHead(200, {
          'content-type': 'text/javascript; charset=utf-8',
          'content-length': Buffer.byteLength(UTLOGGET_SERVICE_WORKER),
          'cache-control': 'no-store',
        })
        res.end(req.method === 'HEAD' ? undefined : UTLOGGET_SERVICE_WORKER)
        return
      }
      svarInnlogging(req, res)
      return
    }
    serverKlient(req, res)
  })().catch((feil: unknown) => {
    // Siste skanse. En feil som slipper ut hit ville ellers vært en ubehandlet
    // avvisning, og den tar Node hele prosessen ned for — én forespørsel skal
    // ikke kunne koste alle de andre tjenesten.
    console.error('[server]', feil)
    if (res.headersSent) res.destroy()
    else svarJson(res, 500, { error: 'Serverfeil.' }, req)
  })
})

function svarJson(
  res: import('node:http').ServerResponse,
  status: number,
  kropp: unknown,
  req?: IncomingMessage,
) {
  const tekst = JSON.stringify(kropp)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(tekst),
    'cache-control': 'no-store',
  })
  res.end(req?.method === 'HEAD' ? undefined : tekst)
}

/**
 * Svarer en enhet som ikke er godkjent.
 *
 * En nettleser som ber om et dokument, får innloggingssida å se på. Alt annet —
 * skript, stilark, ikoner, et kall fra en service worker — får 401: en HTML-side
 * servert i stedet for JavaScript ville bare kommet ut som en syntaksfeil i
 * konsollen, og skjult hva som egentlig var i veien.
 *
 * `no-store` på begge: verken innloggingssida eller avvisningen skal bli
 * liggende i en cache og møte enheten igjen etter at passordet er skrevet.
 */
function svarInnlogging(
  req: IncomingMessage,
  res: import('node:http').ServerResponse,
) {
  if (!(req.headers.accept ?? '').includes('text/html')) {
    svarJson(
      res,
      401,
      {
        error: 'Denne enheten er ikke godkjent. Logg inn.',
        code: 'ikke-innlogget',
      },
      req,
    )
    return
  }

  const { html, csp } = medSkriptNonce(
    innloggingsside(adgang.måter.map(somValg), passkey !== undefined, APPNAVN),
  )
  res.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(html),
    'cache-control': 'no-store',
    'content-security-policy': csp,
  })
  res.end(req.method === 'HEAD' ? undefined : html)
}

/**
 * Serverer den bygde appen.
 *
 * Ukjente adresser får `index.html`, slik at appen kan åpnes på en hvilken som
 * helst sti. `index.html` settes uten cache med vilje: filnavnene til skript og
 * stilark får ny hash ved hver bygging, og en cachet index kan peke på filer som
 * ikke finnes lenger — da blir appen blank uten en eneste feilmelding.
 *
 * En fil under `assets/` som ikke finnes, er fra en eldre versjon og får 404.
 * Appen laster seg da på nytt (`src/lib/nyversjon.ts`).
 */
function serverKlient(
  req: IncomingMessage,
  res: import('node:http').ServerResponse,
  fallTilbake = true,
) {
  const sti = new URL(req.url ?? '/', 'http://lokal').pathname
  // `normalize` etter at ledende skilletegn er strippet: uten dette kunne
  // `../../etc/passwd` tatt seg ut av mappa.
  const trygg = normalize(sti).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '')
  let fil = join(KLIENT, trygg)
  let info = fil.startsWith(KLIENT_ROT) ? statFil(fil) : null

  const skall = fallTilbake && !erBygdFil(trygg)
  if (!info && skall) {
    fil = join(KLIENT, 'index.html')
    info = statFil(fil)
  }
  if (!info) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' })
    res.end(skall ? 'Appen er ikke bygget. Kjør «npm run build».' : 'Ikke funnet.')
    return
  }

  const endelse = extname(fil)
  const type = MIME[endelse] ?? 'application/octet-stream'
  const cacheControl = cacheControlFor(fil, KLIENT_ROT)

  // Med et eget navn hos verten skrives det inn i index.html og manifestet
  // (`appnavn.ts`). Filene er små, og leses da hele.
  if (APPNAVN !== STANDARD_APPNAVN && FILER_MED_APPNAVN.has(basename(fil))) {
    let innhold: string
    try {
      innhold = medAppnavn(readFileSync(fil, 'utf8'), fil, APPNAVN)
    } catch (feil) {
      console.error('[server] kunne ikke lese', fil, feil)
      res.writeHead(500).end()
      return
    }
    res.writeHead(200, {
      'content-type': type,
      'content-length': Buffer.byteLength(innhold),
      'cache-control': 'no-cache',
    })
    res.end(req.method === 'HEAD' ? undefined : innhold)
    return
  }

  // Proxyen foran komprimerer gjerne selv (`encode` i Caddyfile), men rører
  // ikke et svar som alt har `content-encoding`, så det blir aldri to lag.
  const vilGzip =
    info.size >= 1024 &&
    KOMPRIMERBARE.has(endelse) &&
    /\bgzip\b/i.test(String(req.headers['accept-encoding'] ?? ''))

  // En sterk etag står for bestemte byte: det komprimerte svaret får sin egen,
  // så en mellomlagring ikke tar det for å være det samme som det rå.
  const grunn = `${info.size}-${Math.trunc(info.mtimeMs)}`
  const etag = vilGzip ? `"${grunn}-gz"` : `"${grunn}"`
  if (
    req.headers['if-none-match'] &&
    req.headers['if-none-match']
      .split(',')
      .map((m) => m.trim().replace(/^W\//, ''))
      .includes(etag)
  ) {
    res
      .writeHead(304, {
        etag,
        'cache-control': cacheControl,
        ...(KOMPRIMERBARE.has(endelse) ? { vary: 'accept-encoding' } : {}),
      })
      .end()
    return
  }

  if (vilGzip) {
    res.writeHead(200, {
      'content-type': type,
      'content-encoding': 'gzip',
      vary: 'accept-encoding',
      etag,
      'cache-control': cacheControl,
    })
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    const les = createReadStream(fil)
    const gzip = createGzip({ level: 4 })
    const vedFeil = (feil: unknown) => {
      console.error('[server] kunne ikke lese', fil, feil)
      les.destroy()
      gzip.destroy()
      res.destroy()
    }
    les.on('error', vedFeil)
    gzip.on('error', vedFeil)
    res.on('close', () => {
      if (!res.writableEnded) {
        les.destroy()
        gzip.destroy()
      }
    })
    les.pipe(gzip).pipe(res)
    return
  }

  res.writeHead(200, {
    'content-type': type,
    'content-length': info.size,
    etag,
    'cache-control': cacheControl,
    ...(KOMPRIMERBARE.has(endelse) ? { vary: 'accept-encoding' } : {}),
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  const les = createReadStream(fil)
  // Fila kan forsvinne mellom oppslaget og lesingen — en ny bygging bytter ut
  // mappa. Uten en lytter er en feil i strømmen en krasj.
  les.on('error', (feil) => {
    console.error('[server] kunne ikke lese', fil, feil)
    res.destroy()
  })
  res.on('close', () => {
    if (!res.writableEnded) les.destroy()
  })
  les.pipe(res)
}

function statFil(sti: string): { size: number; mtimeMs: number } | null {
  try {
    const s = statSync(sti)
    return s.isFile() ? { size: s.size, mtimeMs: s.mtimeMs } : null
  } catch {
    return null
  }
}

// Node kutter som standard en forespørsel som ikke er ferdig mottatt etter fem
// minutter. Et kart på noen titalls MB over svak dekning i skogkanten bruker
// lenger, og opplastingen kan ikke gjenopptas — neste forsøk ville startet på
// null og røket likt. En halvtime holder; hodene har fortsatt sin egen frist.
server.requestTimeout = 30 * 60_000

server.listen(PORT, () => {
  console.info(`[server] lytter på ${PORT}, data i ${DATA}, app fra ${KLIENT}`)
  if (SERVER_URL) console.info(`[server] oppgir ${SERVER_URL} som adresse til appen`)
  if (varselOppsett) {
    console.info(`[server] sier fra til ${new URL(varselOppsett.url).origin} om nye løypeversjoner`)
  }
  // Uten en administrator kommer ingen inn for å invitere noen. Lenka under
  // lager den første, og skrives på nytt ved hver oppstart til den er brukt.
  const oppstart = lokale?.oppstartslenke()
  if (oppstart) {
    console.info(
      '[server] ingen administrator ennå. Lag den første med denne lenka (gjelder i 14 dager):\n' +
        `         ${SERVER_URL ?? `http://localhost:${PORT}`}/invitasjon/${oppstart}`,
    )
  }
})

const OPPRYDDING_MS = 24 * 60 * 60 * 1000

/**
 * Rydder bort filer fra arrangementer som er over et år gamle.
 *
 * Kjøres ved oppstart og deretter en gang i døgnet. En Raspberry Pi kan stå i
 * måneder uten omstart, så oppstarten alene ville ikke vært nok — og en cron-jobb
 * ved siden av containeren ville vært en ting mer å sette opp, og en ting mer å
 * glemme. Se `Store.ryddGamleFiler` for hva som slettes.
 */
function ryddOpp() {
  try {
    const ryddet = store.ryddGamleFiler()
    if (ryddet.filer > 0) {
      console.info(
        `[opprydding] slettet ${antall(ryddet.filer, 'fil', 'filer')} ` +
          `(${(ryddet.bytes / 1e6).toFixed(1)} MB) i ` +
          antall(
            ryddet.arrangementer,
            'arrangement som er over et år gammelt',
            'arrangementer som er over et år gamle',
          ),
      )
    }
  } catch (feil) {
    // Oppryddingen er husholdning, ikke tjenesten. Går den ikke, skal serveren
    // stå like fullt — den prøver igjen i morgen.
    console.error('[opprydding] gikk ikke', feil)
  }
  ryddRester()
}

/**
 * Det som blir liggende etter noe som aldri ble ferdig eller er gått ut:
 * midlertidige filer fra avbrutte opplastinger, kart i kartarkivet som aldri
 * fikk fila si, og økter og invitasjoner som er utløpt. Hver for seg, så én
 * som ikke går, ikke stopper de andre.
 */
function ryddRester() {
  const steg: [string, () => number][] = [
    ['midlertidige filer', () => store.ryddMidlertidigeFiler()],
    ['arrangementer fra papirkurven', () => store.tømPapirkurven()],
    [
      'uferdige kart i kartarkivet',
      () => {
        const ider = new Kartarkivdata(store.db).ryddUferdige()
        for (const id of ider) store.slettKartarkivfil(id)
        return ider.length
      },
    ],
    ['utløpte engangsløyper', () => new Engangsløypelager(store.db).rydd()],
    ['poster i gamle kartutkast', () => new Kartutkastlager(store.db).rydd()],
    ['utløpte økter', () => brukere.ryddØkter()],
    ['utløpte invitasjoner', () => lokale?.ryddInvitasjoner() ?? 0],
  ]
  for (const [hva, kjør] of steg) {
    try {
      const n = kjør()
      if (n > 0) console.info(`[opprydding] slettet ${n} ${hva}`)
    } catch (feil) {
      console.error(`[opprydding] ${hva} gikk ikke`, feil)
    }
  }
}

/** «1 fil», «3 filer» — logglinja skal ikke si «1 filer». */
function antall(n: number, ental: string, flertall: string): string {
  return `${n} ${n === 1 ? ental : flertall}`
}

ryddOpp()
const oppryddingsur = setInterval(ryddOpp, OPPRYDDING_MS)

// Uten dette blir SQLite-basen stående med en skrivelogg som ikke er skrevet
// tilbake, og Docker sender SIGTERM ved hver omstart.
let stenger = false
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stenger) return
    stenger = true
    console.info(`[server] ${signal}, stenger`)
    clearInterval(oppryddingsur)
    let lukket = false
    const avslutt = () => {
      if (lukket) return
      lukket = true
      store.close()
      process.exit(0)
    }
    // Docker gir 10 sekunder før SIGKILL: tving stenging før fristen så SQLite
    // alltid rekker å skrive ferdig WAL-loggen, også ved hengende opplastinger.
    const frist = setTimeout(() => {
      server.closeAllConnections?.()
      avslutt()
    }, 8_000)
    frist.unref()
    server.close(() => {
      clearTimeout(frist)
      avslutt()
    })
    // Lukk inaktive keep-alive-forbindelser så Docker-omstart på Pi-en ikke henger.
    server.closeIdleConnections?.()
  })
}
