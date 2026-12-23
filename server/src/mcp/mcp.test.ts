// @vitest-environment node
//
// MCP prøves mot en ekte HTTP-server, med hele innloggingen: registrering,
// godkjenning med kapselen fra appen, nøkler og verktøy. Det viktigste er
// at assistenten aldri får mer enn brukeren har i hvert arrangement.
import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Adgang } from '../adgang.ts'
import { byggRuter } from '../api.ts'
import { Portvakt } from '../auth.ts'
import { Brukerlager } from '../brukere.ts'
import type { Innloggingsmåte } from '../innloggingsmater.ts'
import { Store } from '../store.ts'
import { Mcplager, TOKEN_LEVETID_MS } from './lager.ts'
import { erGyldigTilbakeadresse, lagMcp } from './server.ts'

const KODE = 'ABCD-EFGH'
const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const REV_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const TILBAKE = 'https://claude.ai/api/mcp/auth_callback'

let mappe: string
let store: Store
let server: Server
let base: string
let framover = 0

const prøvemåte: Innloggingsmåte = {
  id: 'prøve',
  navn: 'Prøve',
  hjelp: '',
  felt: [],
  loggInn: (svar) =>
    Promise.resolve(
      svar.passord === 'riktig'
        ? {
            slag: 'bruker' as const,
            person: {
              kilde: 'prøve',
              eksternId: svar.brukernavn,
              navn: svar.brukernavn,
              epost: null,
              rolle: svar.brukernavn === 'sjef' ? ('superadmin' as const) : ('medlem' as const),
            },
          }
        : { slag: 'avvist' as const, status: 401, melding: 'Feil.', kode: 'feil-passord' },
    ),
}

beforeEach(async () => {
  framover = 0
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-mcp-'))
  store = new Store(mappe)
  const portvakt = new Portvakt('et-passord-til-testene', { bareSignering: true })
  const brukere = new Brukerlager(store.db)
  const adgang = new Adgang(portvakt, brukere, { måter: [prøvemåte] })
  const lager = new Mcplager(store.db, { nå: () => Date.now() + framover })
  let ruter: ReturnType<typeof byggRuter> | undefined
  let mcp: ReturnType<typeof lagMcp> | undefined
  server = createServer((req, res) => {
    void (async () => {
      if (mcp && (await mcp(req, res))) return
      if (!(await ruter!.håndter(req, res))) res.writeHead(404).end()
    })()
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const adresse = server.address()
  base = `http://127.0.0.1:${typeof adresse === 'object' && adresse ? adresse.port : 0}`
  ruter = byggRuter(store, portvakt, { adgang, mcp: lager, serverUrl: base })
  mcp = lagMcp({ ruter, adgang, lager, serverUrl: base, appnavn: 'O-løyper' })
})

afterEach(async () => {
  await new Promise<void>((ok) => server.close(() => ok()))
  store.close()
  rmSync(mappe, { recursive: true, force: true })
})

type Hoder = Record<string, string>

async function be(hoder: Hoder, metode: string, sti: string, kropp?: unknown) {
  const svar = await fetch(`${base}${sti}`, {
    method: metode,
    headers: { ...hoder, ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(kropp !== undefined ? { body: JSON.stringify(kropp) } : {}),
    redirect: 'manual',
  })
  const tekst = await svar.text()
  let body: any = tekst
  try {
    body = tekst ? JSON.parse(tekst) : null
  } catch {
    // HTML
  }
  return { status: svar.status, body, hoder: svar.headers }
}

async function somBruker(navn: string): Promise<Hoder> {
  const svar = await fetch(`${base}/api/logg-inn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ måte: 'prøve', brukernavn: navn, passord: 'riktig' }),
  })
  expect(svar.status).toBe(200)
  return { cookie: svar.headers.get('set-cookie')!.split(';')[0] }
}

const skjema = (verdier: Record<string, string>) => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(verdier).toString(),
  redirect: 'manual' as const,
})

async function registrer(navn = 'Claude', adresser = [TILBAKE]): Promise<string> {
  const svar = await be({}, 'POST', '/mcp/registrer', { client_name: navn, redirect_uris: adresser })
  expect(svar.status).toBe(201)
  return svar.body.client_id
}

/** Godkjenningssida fram til koden, som en nettleser med kapselen. */
async function godkjenn(kapsel: Hoder, klientId: string, valg: 'les' | 'skriv', utfordring: string) {
  const spørring = new URLSearchParams({
    response_type: 'code',
    client_id: klientId,
    redirect_uri: TILBAKE,
    code_challenge: utfordring,
    code_challenge_method: 'S256',
    state: 'tilstand',
    resource: `${base}/mcp`,
  })
  const side = await be(kapsel, 'GET', `/mcp/autoriser?${spørring}`)
  expect(side.status).toBe(200)
  const forespørsel = /name="foresporsel" value="([^"]+)"/.exec(side.body)![1]
  const svar = await fetch(`${base}/mcp/autoriser`, {
    ...skjema({ foresporsel: forespørsel, valg, svar: 'godta' }),
    headers: { ...kapsel, 'content-type': 'application/x-www-form-urlencoded' },
  })
  expect(svar.status).toBe(303)
  const tilbake = new URL(svar.headers.get('location')!)
  expect(tilbake.origin + tilbake.pathname).toBe(TILBAKE)
  expect(tilbake.searchParams.get('state')).toBe('tilstand')
  return tilbake.searchParams.get('code')!
}

const pkce = () => {
  const verifikator = randomBytes(48).toString('base64url')
  return { verifikator, utfordring: createHash('sha256').update(verifikator).digest('base64url') }
}

/** Kobler en assistent til brukeren, og gir nøklene. */
async function kobl(navn: string, valg: 'les' | 'skriv' = 'skriv', kapsel?: Hoder) {
  const klientId = await registrer()
  const { verifikator, utfordring } = pkce()
  const kode = await godkjenn(kapsel ?? (await somBruker(navn)), klientId, valg, utfordring)
  const svar = await fetch(
    `${base}/mcp/token`,
    skjema({
      grant_type: 'authorization_code',
      code: kode,
      client_id: klientId,
      redirect_uri: TILBAKE,
      code_verifier: verifikator,
    }),
  )
  expect(svar.status).toBe(200)
  const nøkler = (await svar.json()) as { access_token: string; refresh_token: string; scope: string }
  return { klientId, tilgang: nøkler.access_token, fornyer: nøkler.refresh_token, scope: nøkler.scope }
}

let rpcId = 0
async function rpc(tilgang: string, method: string, params: unknown = {}) {
  return be({ authorization: `Bearer ${tilgang}` }, 'POST', '/mcp', {
    jsonrpc: '2.0',
    id: ++rpcId,
    method,
    params,
  })
}

/** Kaller et verktøy og gir svaret: dataene, eller feilmeldingen. */
async function verktøy(tilgang: string, name: string, args: Record<string, unknown> = {}) {
  const svar = await rpc(tilgang, 'tools/call', { name, arguments: args })
  expect(svar.status).toBe(200)
  const { content, isError } = svar.body.result as { content: { text: string }[]; isError: boolean }
  return isError ? { feil: content[0].text } : { data: JSON.parse(content[0].text) }
}

/** Kari eier et arrangement med en løypefil i bruk. */
async function lagArrangement(kari: Hoder) {
  expect(
    (await be(kari, 'POST', '/api/events', { id: EVENT_ID, shareCode: KODE, title: 'Sommercup', eventDate: '2026-07-01' }))
      .status,
  ).toBe(201)
  const rev = {
    id: REV_ID,
    eventId: EVENT_ID,
    kind: 'løype',
    n: 1,
    fileName: 'sommercup.ppen',
    at: '2026-07-01T10:00:00.000Z',
    event: {
      title: 'Sommercup',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      controls: [
        { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
        { id: 'c1', kind: 'normal', code: '31', x: 30, y: 0, descriptions: [] },
        { id: 'm', kind: 'finish', x: 30, y: 40, descriptions: [] },
      ],
      courses: [{ id: 'a', name: 'A', controlIds: ['s', 'c1', 'm'], lengthM: 700, klasser: ['H21'] }],
      legs: [],
    },
  }
  expect((await be(kari, 'POST', `/api/events/${KODE}/revisions`, rev)).status).toBe(201)
  expect((await be(kari, 'PUT', `/api/events/${KODE}`, { courseRevId: REV_ID })).status).toBe(200)
}

/** Setter nivået til en som alt står i tilgangslista. */
async function settNivå(kari: Hoder, navn: string, nivå: string) {
  const liste = await be(kari, 'GET', `/api/events/${KODE}/tilganger`)
  const rad = liste.body.folk.find((f: { navn: string }) => f.navn === navn)
  expect(
    (await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, { folk: [{ brukerId: rad.brukerId, nivå }] })).status,
  ).toBe(200)
}

describe('oppdagelse og innlogging', () => {
  it('sier hvor assistenten logger inn', async () => {
    const ressurs = await be({}, 'GET', '/.well-known/oauth-protected-resource')
    expect(ressurs.body).toMatchObject({ resource: `${base}/mcp`, authorization_servers: [base] })
    const server = await be({}, 'GET', '/.well-known/oauth-authorization-server')
    expect(server.body).toMatchObject({
      issuer: base,
      authorization_endpoint: `${base}/mcp/autoriser`,
      token_endpoint: `${base}/mcp/token`,
      registration_endpoint: `${base}/mcp/registrer`,
      code_challenge_methods_supported: ['S256'],
    })
  })

  it('avviser /mcp uten nøkkel, og peker på innloggingen', async () => {
    const svar = await be({}, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })
    expect(svar.status).toBe(401)
    expect(svar.hoder.get('www-authenticate')).toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource"`)
    const feil = await be({ authorization: 'Bearer mcp_tull' }, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'ping' })
    expect(feil.status).toBe(401)
    expect(feil.hoder.get('www-authenticate')).toContain('invalid_token')
  })

  it('sender den som ikke er logget inn, til innloggingen og tilbake', async () => {
    const klientId = await registrer()
    const { utfordring } = pkce()
    const sti = `/mcp/autoriser?response_type=code&client_id=${klientId}&redirect_uri=${encodeURIComponent(TILBAKE)}&code_challenge=${utfordring}&code_challenge_method=S256`
    const svar = await be({}, 'GET', sti)
    expect(svar.status).toBe(302)
    expect(svar.hoder.get('location')).toBe(`/?til=${encodeURIComponent(sti)}`)
  })

  it('sender aldri noe til en adresse klienten ikke har registrert', async () => {
    const klientId = await registrer()
    const kari = await somBruker('kari')
    const { utfordring } = pkce()
    const svar = await be(
      kari,
      'GET',
      `/mcp/autoriser?response_type=code&client_id=${klientId}&redirect_uri=${encodeURIComponent('https://ond.example/')}&code_challenge=${utfordring}&code_challenge_method=S256`,
    )
    expect(svar.status).toBe(400)
    expect(svar.hoder.get('location')).toBeNull()
  })

  it('tar ikke imot godkjenningen fra et annet nettsted', async () => {
    const kari = await somBruker('kari')
    const svar = await fetch(`${base}/mcp/autoriser`, {
      ...skjema({ foresporsel: 'x', valg: 'skriv', svar: 'godta' }),
      headers: { ...kari, 'content-type': 'application/x-www-form-urlencoded', 'sec-fetch-site': 'cross-site' },
    })
    expect(svar.status).toBe(403)
  })

  it('krever riktig PKCE, og en kode gjelder bare én gang', async () => {
    const klientId = await registrer()
    const { verifikator, utfordring } = pkce()
    const kode = await godkjenn(await somBruker('kari'), klientId, 'les', utfordring)
    const bytt = (v: string) =>
      fetch(`${base}/mcp/token`, skjema({ grant_type: 'authorization_code', code: kode, client_id: klientId, redirect_uri: TILBAKE, code_verifier: v }))
    expect((await bytt(pkce().verifikator)).status).toBe(400)
    // Koden er brukt opp av forsøket over.
    expect((await bytt(verifikator)).status).toBe(400)
  })

  it('fornyer nøklene én gang per fornyingsnøkkel, og en tilgangsnøkkel går ut', async () => {
    const { klientId, tilgang, fornyer } = await kobl('kari')
    const forny = (f: string) => fetch(`${base}/mcp/token`, skjema({ grant_type: 'refresh_token', refresh_token: f, client_id: klientId }))
    const ny = await forny(fornyer)
    expect(ny.status).toBe(200)
    const nøkler = (await ny.json()) as { access_token: string }
    expect((await forny(fornyer)).status).toBe(400)
    // Den gamle tilgangsnøkkelen gikk ut med fornyingen.
    expect((await rpc(tilgang, 'ping')).status).toBe(401)
    expect((await rpc(nøkler.access_token, 'ping')).status).toBe(200)
    framover = TOKEN_LEVETID_MS + 1000
    expect((await rpc(nøkler.access_token, 'ping')).status).toBe(401)
  })

  it('godtar bare trygge tilbakeadresser', () => {
    expect(erGyldigTilbakeadresse(TILBAKE)).toBe(true)
    expect(erGyldigTilbakeadresse('http://localhost:6274/oauth/callback')).toBe(true)
    expect(erGyldigTilbakeadresse('cursor://anysphere.cursor-mcp/oauth/callback')).toBe(true)
    expect(erGyldigTilbakeadresse('http://ond.example/')).toBe(false)
    expect(erGyldigTilbakeadresse('javascript:alert(1)')).toBe(false)
  })
})

describe('verktøyene følger tilgangen', () => {
  let kari: Hoder

  beforeEach(async () => {
    kari = await somBruker('kari')
    await lagArrangement(kari)
  })

  it('svarer på initialize, og viser ikke skriveverktøy til en kobling som bare leser', async () => {
    const { tilgang, scope } = await kobl('kari', 'les', kari)
    expect(scope).toBe('les')
    const init = await rpc(tilgang, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })
    expect(init.body.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} } })
    const beskjed = await be({ authorization: `Bearer ${tilgang}` }, 'POST', '/mcp', { jsonrpc: '2.0', method: 'notifications/initialized' })
    expect(beskjed.status).toBe(202)

    const navn = (await rpc(tilgang, 'tools/list')).body.result.tools.map((t: { name: string }) => t.name)
    expect(navn).toContain('poststatus')
    expect(navn).not.toContain('skriv_kommentar')
    expect((await verktøy(tilgang, 'skriv_kommentar', { kode: KODE, post: '31', tekst: 'Hei' })).feil).toContain('bare lese')
  })

  it('lar eieren lese arrangementet, løypene og poststatus', async () => {
    const { tilgang } = await kobl('kari', 'skriv', kari)
    const mine = await verktøy(tilgang, 'mine_arrangementer')
    expect(mine.data).toEqual([expect.objectContaining({ kode: KODE, tittel: 'Sommercup', nivå: 'Eier' })])
    const les = await verktøy(tilgang, 'les_arrangement', { kode: KODE })
    expect(les.data.løyper).toEqual([{ navn: 'A', lengdeM: 700, klasser: ['H21'], poster: ['S', '31', 'M'] }])
    const status = await verktøy(tilgang, 'poststatus', { kode: KODE, post: '31' })
    expect(status.data.poster).toEqual([expect.objectContaining({ post: '31', tilstand: 'planlagt', trinn: 'Planlagt' })])
  })

  it('gir ingenting i et arrangement brukeren ikke er med i', async () => {
    expect((await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })).status).toBe(200)
    const { tilgang } = await kobl('per')
    expect((await verktøy(tilgang, 'mine_arrangementer')).data).toEqual([])
    expect((await verktøy(tilgang, 'les_arrangement', { kode: KODE })).feil).toContain('ikke tilgang')
    expect((await verktøy(tilgang, 'kommentarer', { kode: KODE })).feil).toContain('ikke tilgang')
  })

  it('lar innsyn lese, men ikke kommentere — og felt kommentere i brukerens navn', async () => {
    const per = await somBruker('per')
    // Per kommer inn med delelenka (felt), og settes så ned til innsyn.
    expect((await be(per, 'GET', `/api/events/${KODE}/tilgang`)).status).toBe(200)
    await settNivå(kari, 'per', 'innsyn')
    const { tilgang } = await kobl('per', 'skriv', per)

    expect((await verktøy(tilgang, 'les_arrangement', { kode: KODE })).data.nivå).toBe('Innsyn')
    const nei = await verktøy(tilgang, 'skriv_kommentar', { kode: KODE, post: '31', tekst: 'Steinen mangler' })
    expect(nei.feil).toContain('ikke tilgang')
    expect((await be(kari, 'GET', `/api/events/${KODE}/annotations`)).body).toEqual([])

    await settNivå(kari, 'per', 'felt')
    const ja = await verktøy(tilgang, 'skriv_kommentar', { kode: KODE, post: '31', tekst: 'Steinen mangler', gjelderKartet: true })
    expect(ja.data).toMatchObject({ post: '31', skrevetAv: 'per' })
    const lagret = (await be(kari, 'GET', `/api/events/${KODE}/annotations`)).body
    expect(lagret).toEqual([
      expect.objectContaining({ text: 'Steinen mangler', controlId: 'c1', by: 'per', kategori: 'kart', status: 'åpen', geometry: { kind: 'lapp', at: { x: 30, y: 0 } } }),
    ])

    const svar = await verktøy(tilgang, 'svar_pa_kommentar', { kode: KODE, id: ja.data.id, tekst: 'Fikset', status: 'løst' })
    expect(svar.data).toMatchObject({ status: 'løst', svar: 1 })
    expect((await verktøy(tilgang, 'kommentarer', { kode: KODE })).data).toEqual([])
    expect((await verktøy(tilgang, 'kommentarer', { kode: KODE, alle: true })).data[0]).toMatchObject({ post: '31', status: 'løst' })
  })

  it('gir aldri superadmin-modus, selv om den står på i nettleseren', async () => {
    const sjef = await somBruker('sjef')
    expect((await be(sjef, 'POST', '/api/superadmin', { på: true })).status).toBe(200)
    expect((await be(kari, 'PUT', `/api/events/${KODE}/tilganger`, { lenkenivå: 'ingen' })).status).toBe(200)
    const { tilgang } = await kobl('sjef', 'skriv', sjef)
    expect((await verktøy(tilgang, 'mine_arrangementer')).data).toEqual([])
    expect((await verktøy(tilgang, 'les_arrangement', { kode: KODE })).feil).toContain('ikke tilgang')
  })

  it('slutter å virke når brukeren kobler fra', async () => {
    const { tilgang } = await kobl('kari', 'les', kari)
    const liste = await be(kari, 'GET', '/api/mcp/koblinger')
    expect(liste.body.koblinger).toEqual([expect.objectContaining({ klientnavn: 'Claude', skrive: false })])
    const per = await somBruker('per')
    // Per kan ikke koble fra Karis assistent.
    expect((await be(per, 'DELETE', `/api/mcp/koblinger/${liste.body.koblinger[0].id}`)).status).toBe(404)
    expect((await be(kari, 'DELETE', `/api/mcp/koblinger/${liste.body.koblinger[0].id}`)).status).toBe(200)
    expect((await rpc(tilgang, 'tools/list')).status).toBe(401)
  })

  it('sier i økta hvor assistenten kobles til', async () => {
    const økt = await be(kari, 'GET', '/api/okt')
    expect(økt.body.mcp).toEqual({ adresse: `${base}/mcp` })
  })
})
