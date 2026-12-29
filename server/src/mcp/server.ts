import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { MCP_STI } from '../../../src/lib/mcp.ts'
import type { Adgang } from '../adgang.ts'
import { HttpFeil, lesKropp, type Ruter } from '../http.ts'
import { erUtenforOpprinnelse } from '../sikkerhet.ts'
import { lagApikall } from './intern.ts'
import type { Koblingsrad, Mcplager, Mcpklient, Nøkler } from './lager.ts'
import { meldingsside, samtykkeside } from './samtykkeside.ts'
import { VERKTØY, Verktøyfeil } from './verktoy.ts'

/**
 * MCP: KI-assistenter (Claude og andre) som bruker tjenesten på vegne av en
 * bruker. Slås på med `MCP=på`, se `konfig.ts`.
 *
 * - **Innloggingen** er OAuth 2.1 med PKCE og dynamisk registrering, slik
 *   MCP-spesifikasjonen sier: assistenten finner veien fra
 *   `/.well-known/oauth-protected-resource`, brukeren logger inn i appen som
 *   vanlig og godtar assistenten på `/mcp/autoriser`, og assistenten får en
 *   tilgangsnøkkel som gjelder en time og fornyes. Bare brukere: med det
 *   felles passordet vet ikke serveren hvem som godtar.
 * - **Endepunktet** `/mcp` er «Streamable HTTP» uten strøm: hver forespørsel
 *   får ett JSON-svar, og serveren husker ingen økt mellom dem.
 * - **Tilgangen** er brukerens egen, sjekket av rutene: se `intern.ts` og
 *   `verktoy.ts`. Koblingen kan i tillegg være bare til lesing.
 *
 * Alt ligger utenfor ruteren i `api.ts`, siden assistenten ikke har kapsler
 * og sjekken mot andre nettsteder der ikke passer for en klient på en annen
 * maskin. Bare godkjenningssida bruker kapselen, og den sjekker opprinnelsen
 * selv.
 */

export interface McpOppsett {
  ruter: Ruter
  adgang: Adgang
  lager: Mcplager
  /** Adressen tjenesten nås på utenfra (`SERVER_URL`). */
  serverUrl: string
  appnavn: string
  nå?: () => number
}

/** Versjonene av protokollen vi kan, nyeste først. */
const PROTOKOLLER = ['2025-06-18', '2025-03-26', '2024-11-05']

/** Hvor lenge en godkjenningsside og en kode gjelder. */
const FORESPØRSEL_LEVETID_MS = 10 * 60 * 1000
const KODE_LEVETID_MS = 5 * 60 * 1000
/** Taket på det som venter i minnet, så åpne endepunkter ikke kan fylle det. */
const MAKS_VENTENDE = 1000

const INSTRUKSER =
  'Arrangementene til brukeren i en tjeneste for orienteringsløp: løpene, løypene, ' +
  'postene klubben setter ut og kontrollerer, resultatene fra løpene med klokka, kommentarene ' +
  'og kartarkivet. Begynn med mine_arrangementer for å finne delingsnøkkelen («kode») de ' +
  'andre verktøyene trenger. les_arrangement har løypene, poststatus oppsummerer postene, og ' +
  'les_post har alt om én av dem. ' +
  'Du har aldri mer tilgang enn brukeren har i hvert arrangement; et avslag betyr at ' +
  'brukeren mangler nivået. Spør brukeren før du skriver noe i hens navn.'

interface Ventende {
  brukerId: string
  klient: Mcpklient
  adresse: string
  utfordring: string
  state: string | null
  ressurs: string | null
  utløper: number
}

interface Kode extends Ventende {
  skrive: boolean
}

export function lagMcp(o: McpOppsett): (req: IncomingMessage, res: ServerResponse) => Promise<boolean> {
  const nå = o.nå ?? Date.now
  const base = o.serverUrl.replace(/\/+$/, '')
  const ressurs = base + MCP_STI
  const forespørsler = new Map<string, Ventende>()
  const koder = new Map<string, Kode>()
  let rydda = 0

  const legg = <V extends { utløper: number }>(kart: Map<string, V>, nøkkel: string, verdi: V) => {
    for (const [n, v] of kart) if (v.utløper <= nå()) kart.delete(n)
    while (kart.size >= MAKS_VENTENDE) kart.delete(kart.keys().next().value!)
    kart.set(nøkkel, verdi)
  }

  const metadata = {
    beskyttet: {
      resource: ressurs,
      authorization_servers: [base],
      bearer_methods_supported: ['header'],
      resource_name: o.appnavn,
    },
    server: {
      issuer: base,
      authorization_endpoint: `${base}/mcp/autoriser`,
      token_endpoint: `${base}/mcp/token`,
      registration_endpoint: `${base}/mcp/registrer`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      scopes_supported: ['les', 'skriv'],
    },
  }

  /** Assistenten bak tilgangsnøkkelen, eller `null`. */
  const hvem = (req: IncomingMessage) => {
    const nøkkel = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
    const kobling = nøkkel ? o.lager.koblingFor(nøkkel) : null
    const bruker = kobling ? o.adgang.brukere.finnBruker(kobling.brukerId) : null
    return kobling && bruker ? { kobling, bruker } : null
  }

  return async (req, res) => {
    let sti: string
    let url: URL
    try {
      url = new URL(req.url ?? '/', 'http://lokal')
      sti = url.pathname
    } catch {
      return false
    }
    const metode = req.method ?? 'GET'

    const åpne = [
      '/.well-known/oauth-protected-resource',
      `/.well-known/oauth-protected-resource${MCP_STI}`,
      '/.well-known/oauth-authorization-server',
      `/.well-known/oauth-authorization-server${MCP_STI}`,
      '/.well-known/openid-configuration',
      MCP_STI,
      '/mcp/token',
      '/mcp/registrer',
    ]
    if (!åpne.includes(sti) && sti !== '/mcp/autoriser') return false

    try {
      if (metode === 'OPTIONS' && åpne.includes(sti)) {
        res.writeHead(204, cors()).end()
        return true
      }

      if (sti.startsWith('/.well-known/oauth-protected-resource') && metode === 'GET') {
        json(res, 200, metadata.beskyttet, cors())
        return true
      }
      if (sti.startsWith('/.well-known/') && metode === 'GET') {
        json(res, 200, metadata.server, cors())
        return true
      }

      if (sti === '/mcp/registrer' && metode === 'POST') {
        await registrer(req, res)
        return true
      }
      if (sti === '/mcp/autoriser' && metode === 'GET') {
        autoriser(req, res, url)
        return true
      }
      if (sti === '/mcp/autoriser' && metode === 'POST') {
        await godta(req, res)
        return true
      }
      if (sti === '/mcp/token' && metode === 'POST') {
        await token(req, res)
        return true
      }
      if (sti === MCP_STI && metode === 'POST') {
        await mcp(req, res)
        return true
      }
      if (sti === MCP_STI) {
        // Ingen strøm fra serveren og ingen økt å avslutte.
        res.writeHead(405, { allow: 'POST', ...cors() }).end()
        return true
      }
      res.writeHead(405).end()
      return true
    } catch (feil) {
      if (res.headersSent) {
        res.destroy()
      } else if (feil instanceof HttpFeil) {
        json(res, feil.status, { error: 'invalid_request', error_description: feil.message }, cors())
      } else {
        console.error('[mcp]', feil)
        json(res, 500, { error: 'server_error' }, cors())
      }
      return true
    }
  }

  // --- Registrering (RFC 7591) ----------------------------------------------

  async function registrer(req: IncomingMessage, res: ServerResponse) {
    const kropp = (await lesObjekt(req)) as { client_name?: unknown; redirect_uris?: unknown }
    const adresser = Array.isArray(kropp.redirect_uris) ? kropp.redirect_uris : []
    if (adresser.length === 0 || adresser.length > 10 || !adresser.every(erGyldigTilbakeadresse)) {
      json(res, 400, { error: 'invalid_redirect_uri', error_description: 'Ugyldige redirect_uris.' }, cors())
      return
    }
    const navn =
      typeof kropp.client_name === 'string' && kropp.client_name.trim()
        ? kropp.client_name.trim().slice(0, 80)
        : 'Ukjent assistent'
    const klient = o.lager.registrer(navn, adresser as string[])
    json(
      res,
      201,
      {
        client_id: klient.id,
        client_name: klient.navn,
        redirect_uris: klient.adresser,
        client_id_issued_at: Math.floor(nå() / 1000),
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      },
      cors(),
    )
  }

  // --- Godkjenning ----------------------------------------------------------

  function autoriser(req: IncomingMessage, res: ServerResponse, url: URL) {
    const p = url.searchParams
    const klient = o.lager.klient(p.get('client_id') ?? '')
    const adresse = p.get('redirect_uri') ?? klient?.adresser[0] ?? ''
    // Uten en klient og en adresse vi kjenner, sendes ingenting noe sted.
    if (!klient || !klient.adresser.includes(adresse)) {
      html(
        res,
        400,
        meldingsside(o.appnavn, 'Ukjent assistent', 'Assistenten er ikke registrert, eller oppga en adresse den ikke har registrert. Prøv å koble den til på nytt.'),
      )
      return
    }
    const state = p.get('state')
    const feil = (kode: string, tekst: string) => videresend(res, adresse, { error: kode, error_description: tekst, state })
    if (p.get('response_type') !== 'code') return feil('unsupported_response_type', 'Bare «code».')
    const utfordring = p.get('code_challenge') ?? ''
    if (p.get('code_challenge_method') !== 'S256' || !/^[\w-]{43,128}$/.test(utfordring)) {
      return feil('invalid_request', 'PKCE med S256 kreves.')
    }
    const ønsket = p.get('resource')
    if (ønsket && !sammeRessurs(ønsket)) return feil('invalid_target', 'Ukjent ressurs.')

    const spør = o.adgang.hvem(req)
    if (!spør) {
      // Innloggingssida sender tilbake hit når brukeren er inne.
      res.writeHead(302, { location: `/?til=${encodeURIComponent(url.pathname + url.search)}`, 'cache-control': 'no-store' }).end()
      return
    }
    if (spør.slag !== 'bruker') {
      html(
        res,
        403,
        meldingsside(
          o.appnavn,
          'Krever en egen bruker',
          'En assistent kobles til en bruker, og denne enheten er logget inn uten. Logg inn med din egen bruker og prøv igjen.',
        ),
      )
      return
    }

    const id = randomBytes(24).toString('base64url')
    legg(forespørsler, id, {
      brukerId: spør.bruker.id,
      klient,
      adresse,
      utfordring,
      state,
      ressurs: ønsket,
      utløper: nå() + FORESPØRSEL_LEVETID_MS,
    })
    html(
      res,
      200,
      samtykkeside({
        appnavn: o.appnavn,
        brukernavn: spør.bruker.navn,
        klientnavn: klient.navn,
        mottaker: mottakernavn(adresse),
        forespørsel: id,
        skrive: (p.get('scope') ?? '').split(' ').includes('skriv'),
      }),
      adresse,
    )
  }

  async function godta(req: IncomingMessage, res: ServerResponse) {
    // Skjemaet sendes med kapselen: det må komme fra sida vår.
    if (erUtenforOpprinnelse(req, o.serverUrl)) {
      html(res, 403, meldingsside(o.appnavn, 'Avvist', 'Skjemaet kom fra et annet nettsted.'))
      return
    }
    const felt = new URLSearchParams((await lesKropp(req, 16 * 1024)).toString('utf8'))
    const id = felt.get('foresporsel') ?? ''
    const ventende = forespørsler.get(id)
    forespørsler.delete(id)
    const spør = o.adgang.hvem(req)
    if (
      !ventende ||
      ventende.utløper <= nå() ||
      spør?.slag !== 'bruker' ||
      spør.bruker.id !== ventende.brukerId
    ) {
      html(res, 400, meldingsside(o.appnavn, 'Gått ut', 'Godkjenningen er gått ut. Prøv å koble til assistenten på nytt.'))
      return
    }
    if (felt.get('svar') !== 'godta') {
      videresend(res, ventende.adresse, {
        error: 'access_denied',
        error_description: 'Brukeren avslo.',
        state: ventende.state,
      })
      return
    }
    const kode = randomBytes(32).toString('base64url')
    legg(koder, kode, { ...ventende, skrive: felt.get('valg') === 'skriv', utløper: nå() + KODE_LEVETID_MS })
    videresend(res, ventende.adresse, { code: kode, state: ventende.state, iss: base })
  }

  // --- Nøklene ----------------------------------------------------------------

  async function token(req: IncomingMessage, res: ServerResponse) {
    const p = await lesSkjema(req)
    const avvis = (feil: string, tekst: string) =>
      json(res, 400, { error: feil, error_description: tekst }, { ...cors(), 'cache-control': 'no-store' })
    if (nå() - rydda > 60 * 60 * 1000) {
      rydda = nå()
      o.lager.rydd()
    }

    const klientId = p.get('client_id') ?? ''
    let nøkler: Nøkler | null = null
    if (p.get('grant_type') === 'authorization_code') {
      const kode = koder.get(p.get('code') ?? '')
      koder.delete(p.get('code') ?? '')
      if (!kode || kode.utløper <= nå()) return avvis('invalid_grant', 'Koden er ukjent eller gått ut.')
      if (kode.klient.id !== klientId) return avvis('invalid_grant', 'Koden hører til en annen klient.')
      if ((p.get('redirect_uri') ?? kode.adresse) !== kode.adresse) {
        return avvis('invalid_grant', 'Feil redirect_uri.')
      }
      if (!riktigVerifikator(p.get('code_verifier') ?? '', kode.utfordring)) {
        return avvis('invalid_grant', 'Feil code_verifier.')
      }
      const ønsket = p.get('resource')
      if (ønsket && !sammeRessurs(ønsket)) return avvis('invalid_target', 'Ukjent ressurs.')
      if (!o.adgang.brukere.finnBruker(kode.brukerId)) return avvis('invalid_grant', 'Brukeren finnes ikke.')
      nøkler = o.lager.kobl(kode.brukerId, kode.klient, kode.skrive)
    } else if (p.get('grant_type') === 'refresh_token') {
      nøkler = o.lager.forny(p.get('refresh_token') ?? '', klientId)
      if (!nøkler) return avvis('invalid_grant', 'Fornyingsnøkkelen er ukjent eller gått ut.')
    } else {
      return avvis('unsupported_grant_type', 'Bare authorization_code og refresh_token.')
    }
    json(
      res,
      200,
      {
        access_token: nøkler.tilgang,
        token_type: 'Bearer',
        expires_in: nøkler.utløperOm,
        refresh_token: nøkler.fornyer,
        scope: nøkler.skrive ? 'les skriv' : 'les',
      },
      { ...cors(), 'cache-control': 'no-store', pragma: 'no-cache' },
    )
  }

  // --- Selve MCP ----------------------------------------------------------------

  async function mcp(req: IncomingMessage, res: ServerResponse) {
    const inne = hvem(req)
    if (!inne) {
      const hadde = /^Bearer\s+\S+$/i.test(req.headers.authorization ?? '')
      res
        .writeHead(401, {
          ...cors(),
          'content-type': 'application/json; charset=utf-8',
          'www-authenticate':
            `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"` +
            (hadde ? ', error="invalid_token"' : ''),
        })
        .end(JSON.stringify({ error: hadde ? 'invalid_token' : 'unauthorized' }))
      return
    }

    let melding: unknown
    try {
      melding = JSON.parse((await lesKropp(req, 1024 * 1024)).toString('utf8'))
    } catch (feil) {
      if (feil instanceof HttpFeil && feil.status === 413) throw feil
      json(res, 400, rpcFeil(null, -32700, 'Ugyldig JSON.'), cors())
      return
    }

    const api = lagApikall(o.ruter, o.adgang, inne.bruker)
    const svar = async (m: unknown) => behandle(m, { api, bruker: inne.bruker, kobling: inne.kobling })
    if (Array.isArray(melding)) {
      const alle = (await Promise.all(melding.map(svar))).filter((s) => s !== null)
      if (alle.length === 0) res.writeHead(202, cors()).end()
      else json(res, 200, alle, cors())
      return
    }
    const ett = await svar(melding)
    if (ett === null) res.writeHead(202, cors()).end()
    else json(res, 200, ett, cors())
  }

  async function behandle(
    m: unknown,
    k: Parameters<(typeof VERKTØY)[number]['kjør']>[1],
  ): Promise<object | null> {
    if (!m || typeof m !== 'object') return rpcFeil(null, -32600, 'Ugyldig forespørsel.')
    const { id, method, params } = m as { id?: string | number | null; method?: unknown; params?: unknown }
    // En melding uten id er en beskjed (som «notifications/initialized»), og får ikke svar.
    if (id === undefined) return null
    const p = (params && typeof params === 'object' ? params : {}) as Record<string, unknown>

    switch (method) {
      case 'initialize': {
        const ønsket = typeof p.protocolVersion === 'string' ? p.protocolVersion : ''
        return rpc(id, {
          protocolVersion: PROTOKOLLER.includes(ønsket) ? ønsket : PROTOKOLLER[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'o-loyper', title: o.appnavn, version: '1.0.0' },
          instructions: INSTRUKSER,
        })
      }
      case 'ping':
        return rpc(id, {})
      case 'tools/list':
        return rpc(id, {
          tools: tilgjengelige(k.kobling).map((v) => ({
            name: v.navn,
            title: v.tittel,
            description: v.beskrivelse,
            inputSchema: v.skjema,
            annotations: {
              title: v.tittel,
              readOnlyHint: !v.skriver,
              destructiveHint: false,
              idempotentHint: !v.skriver,
              openWorldHint: false,
            },
          })),
        })
      case 'tools/call': {
        const verktøy = VERKTØY.find((v) => v.navn === p.name)
        if (!verktøy) return rpcFeil(id, -32602, `Ukjent verktøy «${String(p.name)}».`)
        if (verktøy.skriver && !k.kobling.skrive) {
          return rpc(id, resultat('Koblingen kan bare lese. Brukeren kan koble til assistenten på nytt og velge skriving.', true))
        }
        const args = (p.arguments && typeof p.arguments === 'object' ? p.arguments : {}) as Record<string, unknown>
        try {
          const data = await verktøy.kjør(args, k)
          return rpc(id, resultat(JSON.stringify(data), false))
        } catch (feil) {
          if (feil instanceof Verktøyfeil) return rpc(id, resultat(feil.message, true))
          console.error('[mcp]', verktøy.navn, feil)
          return rpc(id, resultat('Serverfeil.', true))
        }
      }
      default:
        return rpcFeil(id, -32601, `Ukjent metode «${String(method)}».`)
    }
  }

  // --- Hjelpere -----------------------------------------------------------

  function sammeRessurs(ønsket: string): boolean {
    const r = ønsket.replace(/\/+$/, '')
    return r === ressurs || r === base
  }
}

/** Verktøyene koblingen får se: uten de som skriver, når den bare kan lese. */
export function tilgjengelige(kobling: Pick<Koblingsrad, 'skrive'>) {
  return VERKTØY.filter((v) => kobling.skrive || !v.skriver)
}

/**
 * En adresse en assistent kan sendes tilbake til: https, http bare til
 * maskinen selv (assistenter som kjører lokalt), eller et eget skjema for en
 * app på maskinen («cursor://…»). Aldri noe en nettleser kjører.
 */
export function erGyldigTilbakeadresse(verdi: unknown): boolean {
  if (typeof verdi !== 'string' || verdi.length > 500) return false
  let url: URL
  try {
    url = new URL(verdi)
  } catch {
    return false
  }
  if (url.hash) return false
  if (url.protocol === 'https:') return true
  if (url.protocol === 'http:') return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  return !['javascript:', 'data:', 'file:', 'vbscript:', 'blob:', 'about:'].includes(url.protocol)
}

function riktigVerifikator(verifikator: string, utfordring: string): boolean {
  if (!/^[\w.~-]{43,128}$/.test(verifikator)) return false
  const regnet = Buffer.from(createHash('sha256').update(verifikator).digest('base64url'))
  const ventet = Buffer.from(utfordring)
  return regnet.length === ventet.length && timingSafeEqual(regnet, ventet)
}

/** Det brukeren ser som mottaker: vertsnavnet, eller skjemaet for en lokal app. */
function mottakernavn(adresse: string): string {
  const url = new URL(adresse)
  return url.host || url.protocol.replace(/:$/, '')
}

function videresend(res: ServerResponse, adresse: string, verdier: Record<string, string | null>) {
  const url = new URL(adresse)
  for (const [navn, verdi] of Object.entries(verdier)) if (verdi !== null) url.searchParams.set(navn, verdi)
  res.writeHead(303, { location: url.toString(), 'cache-control': 'no-store' }).end()
}

function cors(): Record<string, string> {
  // Ingen kapsler her, bare nøkler i hodet, så alle opprinnelser kan spørre.
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version',
    'access-control-expose-headers': 'www-authenticate',
  }
}

function json(res: ServerResponse, status: number, kropp: unknown, hoder: Record<string, string> = {}) {
  const data = Buffer.from(JSON.stringify(kropp), 'utf8')
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': data.length,
    ...hoder,
  })
  res.end(data)
}

/**
 * En side med egen innholdspolicy: ingen skript, og skjemaet kan sendes
 * videre til assistentens adresse (uten det stopper nettleseren
 * omdirigeringen etter «Godta»).
 */
function html(res: ServerResponse, status: number, side: string, mottaker?: string) {
  let mål = ''
  if (mottaker) {
    const url = new URL(mottaker)
    mål = ' ' + (url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : url.protocol)
  }
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(side),
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'content-security-policy': [
      "default-src 'none'",
      "style-src 'unsafe-inline'",
      "img-src 'self'",
      `form-action 'self'${mål}`,
      "frame-ancestors 'none'",
      "base-uri 'none'",
    ].join('; '),
  })
  res.end(side)
}

async function lesObjekt(req: IncomingMessage): Promise<Record<string, unknown>> {
  const tekst = (await lesKropp(req, 64 * 1024)).toString('utf8')
  try {
    const verdi = JSON.parse(tekst) as unknown
    if (verdi && typeof verdi === 'object' && !Array.isArray(verdi)) return verdi as Record<string, unknown>
  } catch {
    // Faller gjennom til avvisningen.
  }
  throw new HttpFeil(400, 'Forventet et JSON-objekt.')
}

/** Skjemaet til token-endepunktet: som skjema, slik OAuth sier, eller som JSON. */
async function lesSkjema(req: IncomingMessage): Promise<URLSearchParams> {
  const tekst = (await lesKropp(req, 64 * 1024)).toString('utf8')
  if (/json/i.test(req.headers['content-type'] ?? '')) {
    try {
      const verdi = JSON.parse(tekst) as Record<string, unknown>
      return new URLSearchParams(
        Object.entries(verdi).flatMap(([n, v]) => (typeof v === 'string' ? [[n, v]] : [])),
      )
    } catch {
      throw new HttpFeil(400, 'Ugyldig JSON.')
    }
  }
  return new URLSearchParams(tekst)
}

const rpc = (id: string | number | null, result: unknown) => ({ jsonrpc: '2.0', id, result })

const rpcFeil = (id: string | number | null, code: number, message: string) => ({
  jsonrpc: '2.0',
  id,
  error: { code, message },
})

const resultat = (tekst: string, isError: boolean) => ({
  content: [{ type: 'text', text: tekst }],
  isError,
})
