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
import { lesLøpsmelding } from '../../../src/lib/klokkelop.ts'
import { Klokkeløplager } from '../klokkelop.ts'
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

/** Den enkle løypefila: start, 31 og mål. */
const ENKEL = {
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
}

/** Kari eier et arrangement med en løypefil i bruk. */
async function lagArrangement(kari: Hoder, event: object = ENKEL) {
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
    event,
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
    const status = await verktøy(tilgang, 'poststatus', { kode: KODE })
    expect(status.data.status).toEqual([
      { tilstand: 'planlagt', trinn: 'Planlagt', antall: 3, poster: ['S', '31', 'M'] },
    ])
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

/**
 * Fem poster på rekke, 100 m mellom hver, og fire slags løyper: gaflet mellom
 * 32 og 33, intervaller med nytt drag ved 32, poeng, og en vanlig som er innom
 * 31 to ganger.
 */
const ALLSLAGS = (() => {
  const grein = { type: 'gafling', sluttLedd: '6', greiner: ['2', '3'] }
  return {
    ...ENKEL,
    controls: [
      { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
      {
        id: 'c1',
        kind: 'normal',
        code: '31',
        x: 10,
        y: 0,
        descriptions: [
          { box: 'D', ref: '1.1' },
          { box: 'G', ref: '', text: 'nordsida' },
        ],
      },
      { id: 'c2', kind: 'normal', code: '32', x: 20, y: 0, descriptions: [] },
      { id: 'c3', kind: 'normal', code: '33', x: 20, y: 10, descriptions: [] },
      { id: 'c4', kind: 'normal', code: '34', x: 30, y: 0, descriptions: [] },
      { id: 'm', kind: 'finish', x: 40, y: 0, descriptions: [] },
    ],
    courses: [
      {
        id: 'g',
        name: 'Gaflet',
        controlIds: ['s', 'c1', 'c2', 'c4', 'm'],
        lengthM: 400,
        førsteLedd: '1',
        ledd: [
          { id: '1', postId: 's', neste: '2' },
          { id: '2', postId: 'c1', neste: '4', gafling: grein },
          { id: '3', postId: 'c1', neste: '5', gafling: grein },
          { id: '4', postId: 'c2', neste: '6' },
          { id: '5', postId: 'c3', neste: '6' },
          { id: '6', postId: 'c4', neste: '7' },
          { id: '7', postId: 'm' },
        ],
      },
      {
        id: 'i',
        name: 'Intervaller',
        controlIds: ['s', 'c1', 'c2', 'c4', 'm'],
        lengthM: 400,
        kartbytter: [{ plass: 2, drag: 'kartbytte' }],
      },
      { id: 'p', name: 'Poeng', art: 'poeng', controlIds: ['s', 'c1', 'c2', 'm'], lengthM: 0, poeng: { c1: 10, c2: 20 } },
      { id: 'v', name: 'Vanlig', controlIds: ['s', 'c1', 'c2', 'c1', 'm'], lengthM: 600 },
    ],
  }
})()

describe('løypene og postene', () => {
  let kari: Hoder
  let tilgang: string

  beforeEach(async () => {
    kari = await somBruker('kari')
    await lagArrangement(kari, ALLSLAGS)
    tilgang = (await kobl('kari', 'les', kari)).tilgang
  })

  const settStatus = async (status: object) =>
    expect((await be(kari, 'POST', `/api/events/${KODE}/status`, [status])).status).toBeLessThan(300)

  it('viser gaflinger, drag og poeng i løypene', async () => {
    const { løyper } = (await verktøy(tilgang, 'les_arrangement', { kode: KODE })).data
    const [gaflet, intervaller, poeng, vanlig] = løyper
    // 31–32–34 er 200 m, 31–33–34 går om 33: to ganger 141 m.
    expect(gaflet).toEqual({
      navn: 'Gaflet',
      type: 'gaflet',
      lengdeM: { min: 400, maks: 483 },
      poster: ['S', '31', { gafling: { A: ['32'], B: ['33'] } }, '34', 'M'],
      varianter: { antall: 2, lengdeM: { A: 400, B: 483 } },
    })
    expect(intervaller).toMatchObject({
      type: 'intervaller',
      lengdeM: 400,
      drag: [
        { fra: 'S', til: '32', poster: 2, lengdeM: 200 },
        { fra: '32', til: 'M', poster: 1, lengdeM: 200 },
      ],
    })
    expect(intervaller).not.toHaveProperty('kartbytte')
    expect(poeng).toMatchObject({ type: 'poeng', poeng: { 31: 10, 32: 20 }, poengsum: 30 })
    expect(poeng).not.toHaveProperty('lengdeM')
    expect(vanlig).toEqual({ navn: 'Vanlig', lengdeM: 600, poster: ['S', '31', '32', '31', 'M'] })
  })

  it('gir alt om én post, med det som er rettet i felt', async () => {
    expect(
      (await be(kari, 'POST', `/api/events/${KODE}/oppgaver`, [
        { id: 'o1', eventId: EVENT_ID, trinn: 'utsatt', tekst: 'Flagget henger godt', n: 0, at: '2026-07-01T10:00:00.000Z' },
        { id: 'o2', eventId: EVENT_ID, trinn: 'utsatt', tekst: 'Bare målet', gjelder: 'mål', n: 1, at: '2026-07-01T10:00:00.000Z' },
      ])).status,
    ).toBeLessThan(300)
    const uten = (await verktøy(tilgang, 'les_post', { kode: KODE, post: '31' })).data
    expect(uten).toMatchObject({ post: '31', tilstand: 'planlagt', kolonner: { 'G (Postenhetens plassering)': 'nordsida' } })
    // Uten arkivkartet vet ikke serveren hvor i verden posten er.
    expect(uten).not.toHaveProperty('sted')
    expect(uten).not.toHaveProperty('iFila')

    // Kartet appen tegner: 100 × 100 mm, der 1 mm er 0,0001 grader.
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]).toString('base64')
    const kart = {
      fv: 'a1',
      bredde: 100,
      hoyde: 100,
      omrade: { minX: -50, minY: -50, maxX: 50, maxY: 50 },
      hjorner: { nw: [58.005, 7.995], ne: [58.005, 8.005], se: [57.995, 8.005], sw: [57.995, 7.995] },
      jpeg,
    }
    expect((await be(kari, 'PUT', `/api/events/${KODE}/arkivkart`, kart)).status).toBe(200)
    await settStatus({
      controlId: 'c1',
      state: 'utsatt',
      code: '55',
      adjusted: { x: 10, y: 3 },
      by: 'Kari N.',
      at: '2026-07-01T11:00:00.000Z',
      utført: { utsatt: { by: 'Kari N.', at: '2026-07-01T11:00:00.000Z' } },
      avkrysset: { o1: { by: 'Kari N.', at: '2026-07-01T11:00:00.000Z' } },
      tildelt: { kontrollert: 'Per P.' },
      tagger: { Meldepost: { by: 'Kari N.', at: '2026-07-01T11:00:00.000Z' } },
      enheter: 2,
    })
    const post = (await verktøy(tilgang, 'les_post', { kode: KODE, post: '55' })).data
    expect(post).toMatchObject({
      id: 'c1',
      post: '55',
      sted: { lat: 58.0003, lon: 8.001 },
      iFila: { kode: '31', flyttetM: 30 },
      tilstand: 'utsatt',
      nesteTrinn: 'Post kontrollert',
      utført: [{ trinn: 'Satt ut', av: 'Kari N.' }],
      ansvar: { 'Post kontrollert': 'Per P.' },
      sjekkliste: [{ trinn: 'Satt ut', punkter: [{ punkt: 'Flagget henger godt', gjort: { av: 'Kari N.' } }] }],
      tagger: ['Meldepost'],
      enheter: 2,
    })
    expect(post.løyper).toEqual([
      { løype: 'Gaflet', nummer: [1], fraM: { S: 100 }, tilM: { 32: 100, 33: 141 } },
      { løype: 'Intervaller', nummer: [1], fraM: { S: 100 }, tilM: { 32: 100 } },
      { løype: 'Poeng', poeng: 10 },
      { løype: 'Vanlig', nummer: [1, 3], fraM: { S: 100, 32: 100 }, tilM: { 32: 100, M: 300 } },
    ])
    // Greina, og draget som begynner der.
    const c2 = (await verktøy(tilgang, 'les_post', { kode: KODE, post: '32' })).data.løyper
    expect(c2[0]).toMatchObject({ løype: 'Gaflet', nummer: [2], grein: 'A' })
    expect(c2[1]).toMatchObject({ løype: 'Intervaller', starterDrag: [2] })
    // Koden i fila virker så lenge ingen annen post har fått den.
    expect((await verktøy(tilgang, 'les_post', { kode: KODE, post: '31' })).data.id).toBe('c1')
    await settStatus({ controlId: 'c2', state: 'utsatt', code: '31', by: 'Kari N.', at: '2026-07-01T12:00:00.000Z' })
    expect((await verktøy(tilgang, 'les_post', { kode: KODE, post: '31' })).data.id).toBe('c2')
    expect((await verktøy(tilgang, 'les_post', { kode: KODE, post: 'start' })).data.id).toBe('s')
    expect((await verktøy(tilgang, 'les_post', { kode: KODE, post: '99' })).feil).toContain('Fant ingen post')
  })

  it('skiller to starter, og sier hva de heter', async () => {
    const event = {
      ...ENKEL,
      controls: [...ENKEL.controls, { id: 's2', kind: 'start', x: 5, y: 5, descriptions: [] }],
    }
    const rev = { id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', eventId: EVENT_ID, kind: 'løype', n: 2, fileName: 'to.ppen', at: '2026-07-02T10:00:00.000Z', event }
    expect((await be(kari, 'POST', `/api/events/${KODE}/revisions`, rev)).status).toBe(201)
    expect((await be(kari, 'PUT', `/api/events/${KODE}`, { courseRevId: rev.id })).status).toBe(200)
    expect((await verktøy(tilgang, 'les_post', { kode: KODE, post: 'S2' })).data.id).toBe('s2')
    expect((await verktøy(tilgang, 'les_post', { kode: KODE, post: 'S' })).feil).toContain('bruk S1 eller S2')
  })

  it('oppsummerer poststatusen, og gir en rad per post når noen ber om det', async () => {
    const at = '2026-07-01T11:00:00.000Z'
    await settStatus({ controlId: 'c1', state: 'utsatt', by: 'Kari N.', at, utført: { utsatt: { by: 'Kari N.', at } }, tagger: { Meldepost: { by: 'Kari N.', at } } })
    await settStatus({ controlId: 'c2', state: 'problem', code: '45', by: 'Per P.', at: '2026-07-01T12:00:00.000Z', tagger: { 'Lån strøm': { by: 'Per P.', at, ordnes: true, ordnet: { by: 'Kari N.', at } } } })
    await settStatus({ controlId: 'c3', state: 'planlagt', by: 'Per P.', at, tagger: { 'Lån strøm': { by: 'Per P.', at } } })
    const { data } = await verktøy(tilgang, 'poststatus', { kode: KODE })
    expect(data).toMatchObject({
      antall: 6,
      status: [
        { tilstand: 'problem', antall: 1, poster: ['45'] },
        { tilstand: 'planlagt', antall: 4, poster: ['S', '33', '34', 'M'] },
        { tilstand: 'utsatt', antall: 1, poster: ['31'], av: { 'Kari N.': 1 } },
      ],
      tagger: { Meldepost: ['31'], 'Lån strøm': ['45', '33'] },
      måOrdnes: { 'Lån strøm': { gjenstår: ['33'], ordnet: ['45'] } },
      endretKode: [{ post: '45', kodeIFila: '32' }],
      sistEndret: { post: '45', av: 'Per P.' },
    })
    expect(data).not.toHaveProperty('poster')
    const rader = (await verktøy(tilgang, 'poststatus', { kode: KODE, detaljer: true })).data.poster
    expect(rader).toHaveLength(6)
    expect(rader[2]).toMatchObject({ id: 'c2', post: '45', kodeIFila: '32', tilstand: 'problem', måOrdnes: [{ navn: 'Lån strøm', ordnet: true }] })
    const post = (await verktøy(tilgang, 'les_post', { kode: KODE, post: '45' })).data
    expect(post).toMatchObject({ førProblemet: 'Planlagt', måOrdnes: [{ navn: 'Lån strøm', ordnet: { av: 'Kari N.' } }] })
  })
})

describe('klokkeløpene', () => {
  let kari: Hoder
  let lager: Klokkeløplager

  const N = 0.000009
  const post = (kode: string, nord: number, art: 's' | 'p' | 'm') => [kode, 58 + nord * N, 8, art] as [string, number, number, typeof art]
  const INTERVALL = {
    id: 'i',
    navn: 'Intervall',
    lengde: 1200,
    poster: [post('S1', 0, 's'), post('31', 300, 'p'), post('32', 600, 'p'), post('33', 900, 'p'), post('M', 1200, 'm')],
    drag: [1],
  }
  const nytt = (tittel: string) =>
    lager.opprett(
      EVENT_ID,
      { tittel, radius: 20, dager: 1, løyper: [INTERVALL], hjelp: true, visningFra: null, opplasting: 'klubb', offentlig: false },
      () => false,
    )
  const melding = (t: (number | null)[], over: object = {}) =>
    lesLøpsmelding({ n: 1, l: 0, st: 1_785_340_800, t, m: [], h: [], f: true, ...over }, () => 4)!

  beforeEach(async () => {
    kari = await somBruker('kari')
    await lagArrangement(kari)
    lager = new Klokkeløplager(store.db)
  })

  it('gir eieren resultatene, med strekktidene når noen ber om dem', async () => {
    const løp = nytt('Tirsdagstrening')
    lager.meld(løp, 'k1', 'Kari Nordmann', melding([80, 160, 420, 500], { a: [[1, 340]] }))
    lager.meld(løp, 'k2', 'Ola Nordmann', melding([90, 190, 440, 530], { a: [[1, 350]] }))
    lager.meld(løp, 'k3', 'Per Hansen', melding([85, null, 430, 520]))
    const { tilgang } = await kobl('kari', 'les', kari)

    const { data } = await verktøy(tilgang, 'klokkelop', { kode: KODE })
    expect(data.løp).toMatchObject({ løpskode: løp.kode, tittel: 'Tirsdagstrening', åpent: true, offentlig: false, antallResultater: 3 })
    expect(data.klasser).toHaveLength(1)
    expect(data.klasser[0]).toMatchObject({ klasse: 'Intervall', lengdeM: 1200, antall: 3 })
    // Tidene er uten pausen på 180 og 160 sekunder ved 32.
    expect(data.klasser[0].resultater).toEqual([
      {
        plass: 1,
        navn: 'Kari Nordmann',
        tid: '5:20',
        drag: [{ tid: '2:40', plass: 1 }, { tid: '2:40', plass: 1 }],
        dragSum: '5:20',
      },
      expect.objectContaining({ plass: 2, navn: 'Ola Nordmann', tid: '6:10', bak: '+0:50' }),
      expect.objectContaining({ navn: 'Per Hansen', status: 'Mangler post', mangler: ['32'] }),
    ])

    const ola = (await verktøy(tilgang, 'klokkelop', { kode: KODE, loper: 'ola' })).data.klasser[0].resultater
    expect(ola).toHaveLength(1)
    expect(ola[0]).toMatchObject({ plass: 2, kilde: 'Klokke' })
    expect(ola[0].strekk).toEqual([
      { post: '31', tid: '1:30', strekk: '1:30', plass: 3, bak: '+0:10' },
      { post: '32', tid: '3:10', strekk: '1:40', plass: 2, bak: '+0:20' },
      { post: '33', tid: '4:40', strekk: '1:30', plass: 2, bak: '+0:10' },
      { post: 'M', tid: '6:10', strekk: '1:30', plass: 2, bak: '+0:10' },
    ])
    expect((await verktøy(tilgang, 'klokkelop', { kode: KODE, loper: 'ingen' })).data).toMatchObject({ klasser: [], merknad: expect.stringContaining('søket') })
  })

  it('lar assistenten velge når det er flere løp', async () => {
    const { tilgang } = await kobl('kari', 'les', kari)
    expect((await verktøy(tilgang, 'klokkelop', { kode: KODE })).data.løp).toEqual([])
    nytt('Tirsdagstrening')
    const to = nytt('Nattløp')
    expect((await verktøy(tilgang, 'klokkelop', { kode: KODE })).data.løp).toHaveLength(2)
    for (const lop of ['natt', to.kode]) {
      expect((await verktøy(tilgang, 'klokkelop', { kode: KODE, lop })).data.løp.tittel).toBe('Nattløp')
    }
    expect((await verktøy(tilgang, 'klokkelop', { kode: KODE, lop: 'sprint' })).feil).toContain('Nattløp')
  })

  it('gir ingen resultater til den som ikke eier arrangementet', async () => {
    const løp = nytt('Tirsdagstrening')
    lager.meld(løp, 'k1', 'Kari Nordmann', melding([80, 160, 420, 500]))
    const per = await somBruker('per')
    expect((await be(per, 'GET', `/api/events/${KODE}/tilgang`)).status).toBe(200)
    const { tilgang } = await kobl('per', 'les', per)
    expect((await verktøy(tilgang, 'les_arrangement', { kode: KODE })).data.tittel).toBe('Sommercup')
    const svar = await verktøy(tilgang, 'klokkelop', { kode: KODE })
    expect(svar.feil).toContain('tilgang')
    expect(JSON.stringify(svar)).not.toContain('Nordmann')
  })
})
