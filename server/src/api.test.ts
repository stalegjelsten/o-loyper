// @vitest-environment node
//
// API-et testes mot en ekte HTTP-server på en tilfeldig port. Det er der
// rutingen, kodesjekken og statuskodene faktisk kan gå galt.
import { createServer, type Server } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { lagPng } from './lagPng.ts'
import { lagJpeg } from '../../src/test/jpeg.ts'
import type { Annotation } from '../../src/lib/annotations.ts'
import type { Oppgave } from '../../src/lib/oppgaver.ts'
import type { ControlStatus } from '../../src/lib/types.ts'
import { byggRuter, MAKS_KLOKKER_PER_LØP, normaliserServerUrl, type Oppsett, vedlegg } from './api.ts'
import { Adgang } from './adgang.ts'
import { Portvakt } from './auth.ts'
import { Brukerlager } from './brukere.ts'
import { Store } from './store.ts'

let mappe: string
let store: Store
let server: Server
let base: string

const KODE = 'ABCD-EFGH'
const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const PASSORD = 'et-passord-til-testene'

/**
 * Portvakta testene deler.
 *
 * Bygges én gang: den avleder en signeringsnøkkel med scrypt første gang den
 * trengs, og det er dyrt nok til at en per test hadde vært å merke.
 */
const portvakt = new Portvakt(PASSORD)

/** Kapselen en godkjent enhet sender med. Alle kall herfra er innlogget. */
const GODKJENT = `loypelegging_okt=${portvakt.nyØktkode()}`

beforeEach(async () => {
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-api-'))
  store = new Store(mappe)
  // Med koblingen til arrangørsystemet på, så klasseplanen og postregisteret kan
  // prøves; uten den, se «koblingen til arrangørsystemet er av».
  const ruter = byggRuter(store, portvakt, { arrangørsystem: true })

  server = createServer((req, res) => {
    void (async () => {
      if (!(await ruter.håndter(req, res))) res.writeHead(404).end()
    })()
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const adresse = server.address()
  base = `http://127.0.0.1:${typeof adresse === 'object' && adresse ? adresse.port : 0}`
})

afterEach(async () => {
  await new Promise<void>((ok) => server.close(() => ok()))
  store.close()
  rmSync(mappe, { recursive: true, force: true })
})

async function be(
  metode: string,
  sti: string,
  kropp?: unknown,
): Promise<{ status: number; body: any }> {
  // Blob framfor Uint8Array: BodyInit tar ikke imot en typet visning som kan
  // ligge på en delt buffer, og en Blob er utvetydig rå bytes.
  const binær =
    kropp instanceof Uint8Array ? (kropp as Uint8Array<ArrayBuffer>) : null

  const svar = await fetch(`${base}${sti}`, {
    method: metode,
    headers: {
      cookie: GODKJENT,
      ...(kropp !== undefined
        ? {
            'Content-Type': binær
              ? 'application/octet-stream'
              : 'application/json',
          }
        : {}),
    },
    ...(kropp !== undefined
      ? { body: binær ? new Blob([binær]) : JSON.stringify(kropp) }
      : {}),
  })
  const tekst = await svar.text()
  return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
}

/**
 * Kjører ett kall mot en ruter med et annet oppsett enn den i `beforeEach`.
 *
 * Oppsettet leses når ruteren bygges, så det må bygges en ny for å prøve en
 * annen serveradresse.
 */
async function medOppsett(
  oppsett: Oppsett,
  sti: string,
  kall: { method?: string; body?: unknown } = {},
): Promise<{ status: number; body: any }> {
  const egen = byggRuter(store, portvakt, oppsett)
  const tjener = createServer((req, res) => {
    void (async () => {
      if (!(await egen.håndter(req, res))) res.writeHead(404).end()
    })()
  })
  try {
    await new Promise<void>((ok) => tjener.listen(0, '127.0.0.1', ok))
    const adresse = tjener.address()
    const port = typeof adresse === 'object' && adresse ? adresse.port : 0
    const svar = await fetch(`http://127.0.0.1:${port}${sti}`, {
      method: kall.method ?? 'GET',
      headers: { cookie: GODKJENT, ...(kall.body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: kall.body !== undefined ? JSON.stringify(kall.body) : undefined,
    })
    const tekst = await svar.text()
    let body: unknown = null
    try {
      body = tekst ? JSON.parse(tekst) : null
    } catch {
      body = tekst
    }
    return { status: svar.status, body }
  } finally {
    await new Promise<void>((ok) => tjener.close(() => ok()))
  }
}

async function lagArrangement() {
  return be('POST', '/api/events', {
    id: EVENT_ID,
    shareCode: KODE,
    title: 'Sommercup 4',
    eventDate: '2026-07-29',
  })
}

describe('helse', () => {
  it('svarer på helsesjekken', async () => {
    // Docker bruker dette til å avgjøre om containeren lever.
    expect(await be('GET', '/api/helse')).toEqual({ status: 200, body: { ok: true } })
  })
})

describe('adresser ruteren ikke forstår', () => {
  // Hver av disse kastet tidligere utenfor ruterens feilhåndtering. I
  // `index.ts` er det en ubehandlet avvisning, og den tar Node prosessen ned
  // for — også når den som spør ikke er godkjent.
  it('svarer 400 på en adresse som ikke lar seg tolke', async () => {
    const svar = await fetch(`${base}//`)
    expect(svar.status).toBe(400)
    // Serveren står fortsatt.
    expect((await be('GET', '/api/helse')).status).toBe(200)
  })

  it('svarer 400 på en prosentkoding som ikke lar seg lese', async () => {
    const { status } = await be('GET', '/api/events/%E0')
    expect(status).toBe(400)
    expect((await be('GET', '/api/helse')).status).toBe(200)
  })

  it('svarer 400 når kroppen er JSON, men ikke et objekt', async () => {
    await lagArrangement()
    for (const kropp of ['null', '42', '"tekst"']) {
      const svar = await fetch(`${base}/api/events/${KODE}`, {
        method: 'PUT',
        body: kropp,
        headers: { 'Content-Type': 'application/json', cookie: GODKJENT },
      })
      expect(svar.status).toBe(400)
    }
  })
})

describe('konfig', () => {
  it('oppgir ingen adresse når SERVER_URL ikke er satt', async () => {
    // Appen skal da bruke adressen den selv ble hentet fra, og `null` er svaret
    // den kjenner igjen som «ingen adresse oppgitt».
    expect(await be('GET', '/api/konfig')).toEqual({
      status: 200,
      body: { serverUrl: null, arrangørsystem: true, eksternTjeneste: false },
    })
  })

  it('oppgir adressen verten har satt opp', async () => {
    const svar = await medOppsett(
      { serverUrl: 'https://loyper.klubb.no' },
      '/api/konfig',
    )
    expect(svar).toEqual({
      status: 200,
      body: { serverUrl: 'https://loyper.klubb.no', arrangørsystem: false, eksternTjeneste: false },
    })
  })

  it('godtar en adresse med port, og kutter det som ikke er opprinnelsen', () => {
    expect(normaliserServerUrl('https://loyper.klubb.no')).toBe(
      'https://loyper.klubb.no',
    )
    // Skråstreken ville blitt dobbel i `https://…//api/helse`.
    expect(normaliserServerUrl('https://loyper.klubb.no/')).toBe(
      'https://loyper.klubb.no',
    )
    // En sti er ikke en opprinnelse, og ville havnet midt i hvert api-kall.
    expect(normaliserServerUrl('https://eksempel.no/loyper?a=1#b')).toBe(
      'https://eksempel.no',
    )
    expect(normaliserServerUrl('http://192.168.1.20:8297')).toBe(
      'http://192.168.1.20:8297',
    )
  })

  it('forkaster det som ikke er en http-adresse', () => {
    // Serveren skal starte likevel — se `index.ts`. Derfor `undefined` og ikke
    // en feil: en skrivefeil i compose-fila skal ikke ta ned tjenesten.
    expect(normaliserServerUrl(undefined)).toBeUndefined()
    expect(normaliserServerUrl('   ')).toBeUndefined()
    expect(normaliserServerUrl('loyper.klubb.no')).toBeUndefined()
    expect(normaliserServerUrl('file:///etc/passwd')).toBeUndefined()
  })
})

describe('arrangement', () => {
  it('oppretter og henter igjen', async () => {
    expect((await lagArrangement()).status).toBe(201)

    const { status, body } = await be('GET', `/api/events/${KODE}`)
    expect(status).toBe(200)
    expect(body.title).toBe('Sommercup 4')
    expect(body.eventDate).toBe('2026-07-29')
  })

  it('avviser en kode som ikke har rett form', async () => {
    // Formen sjekkes før oppslaget, så en ugyldig kode ikke engang treffer basen.
    const { status } = await be('GET', '/api/events/tull')
    expect(status).toBe(400)
  })

  it('avviser tegn som lett forveksles', async () => {
    // Alfabetet utelater I, L, O, 0 og 1 med vilje: koden skal kunne leses opp.
    expect((await be('GET', '/api/events/ILOO-1234')).status).toBe(400)
  })

  it('svarer 404 med en maskinlesbar kode på en ukjent nøkkel', async () => {
    // Appen skiller «ukjent nøkkel» fra «feil adresse» på koden, ikke på
    // teksten — teksten skal kunne skrives om uten å bryte den logikken.
    const { status, body } = await be('GET', '/api/events/JKMN-PQRS')
    expect(status).toBe(404)
    expect(body.code).toBe('ukjent-nøkkel')
  })

  it('nekter å ta samme kode to ganger', async () => {
    await lagArrangement()
    const { status, body } = await be('POST', '/api/events', {
      id: '22222222-2222-4222-8222-222222222222',
      shareCode: KODE,
      title: 'Annet',
      eventDate: '2026-08-01',
    })
    expect(status).toBe(409)
    expect(body.error).toContain('i bruk')
  })

  it('krever navn og dato', async () => {
    const { status } = await be('POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: '  ',
    })
    expect(status).toBe(400)
  })

  it('oppdaterer navn og dato', async () => {
    await lagArrangement()
    const { body } = await be('PUT', `/api/events/${KODE}`, {
      title: 'Nytt navn',
      eventDate: '2026-08-15',
    })
    expect(body.title).toBe('Nytt navn')
    expect(body.eventDate).toBe('2026-08-15')
  })

  it('avviser et tomt navn og en dato som ikke er en dato', async () => {
    await lagArrangement()
    expect(
      (await be('PUT', `/api/events/${KODE}`, { title: '   ' })).status,
    ).toBe(400)
    expect(
      (await be('PUT', `/api/events/${KODE}`, { eventDate: 'i morgen' })).status,
    ).toBe(400)
    expect(
      (
        await be('POST', '/api/events', {
          id: '22222222-2222-4222-8222-222222222222',
          shareCode: 'JKMN-PQRS',
          title: 'Annet løp',
          eventDate: 'snart',
        })
      ).status,
    ).toBe(400)

    // Ingenting av det slapp gjennom.
    const { body } = await be('GET', `/api/events/${KODE}`)
    expect(body.title).toBe('Sommercup 4')
    expect(body.eventDate).toBe('2026-07-29')
  })

  it('lar ikke peket settes på en versjon arrangementet ikke har', async () => {
    await lagArrangement()
    const { status, body } = await be('PUT', `/api/events/${KODE}`, {
      courseRevId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    })
    expect(status).toBe(400)
    expect(body.code).toBe('ukjent-versjon')
    expect((await be('GET', `/api/events/${KODE}`)).body.courseRevId).toBeNull()
  })

  it('svarer 400 på ugyldig JSON', async () => {
    const svar = await fetch(`${base}/api/events`, {
      method: 'POST',
      body: '{ ikke json',
      headers: { 'Content-Type': 'application/json', cookie: GODKJENT },
    })
    expect(svar.status).toBe(400)
  })
})

describe('feltstatus', () => {
  const status = (at: string, state: ControlStatus['state']): ControlStatus => ({
    controlId: '31',
    state,
    at,
    by: 'Ståle G.',
  })

  it('sender inn og henter ut', async () => {
    await lagArrangement()
    const inn = await be('POST', `/api/events/${KODE}/status`, [
      status('2026-07-01T10:00:00Z', 'utsatt'),
    ])
    expect(inn.body).toEqual({ written: 1 })

    const ut = await be('GET', `/api/events/${KODE}/status`)
    expect(ut.body).toHaveLength(1)
    expect(ut.body[0].by).toBe('Ståle G.')
  })

  it('forkaster en eldre endring', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/status`, [
      status('2026-07-01T12:00:00Z', 'kontrollert'),
    ])
    const inn = await be('POST', `/api/events/${KODE}/status`, [
      status('2026-07-01T06:00:00Z', 'planlagt'),
    ])

    expect(inn.body).toEqual({ written: 0 })
    expect((await be('GET', `/api/events/${KODE}/status`)).body[0].state).toBe(
      'kontrollert',
    )
  })

  it('hopper over rader uten postnummer eller status', async () => {
    await lagArrangement()
    const inn = await be('POST', `/api/events/${KODE}/status`, [
      { state: 'utsatt' },
      { controlId: '31' },
      status('2026-07-01T10:00:00Z', 'utsatt'),
    ])
    expect(inn.body).toEqual({ written: 1 })
  })

  it('krever en liste', async () => {
    await lagArrangement()
    const { status: kode } = await be('POST', `/api/events/${KODE}/status`, {
      controlId: '31',
    })
    expect(kode).toBe(400)
  })
})

describe('kommentarer', () => {
  const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    eventId: EVENT_ID,
    geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
    text: 'For tett her',
    at: '2026-07-01T10:00:00.000Z',
    status: 'åpen',
    replies: [],
    ...over,
  })

  it('sender inn og henter ut', async () => {
    await lagArrangement()
    expect(
      (await be('POST', `/api/events/${KODE}/annotations`, [kommentar()])).body,
    ).toEqual({ written: 1 })

    const ut = await be('GET', `/api/events/${KODE}/annotations`)
    expect(ut.body[0].text).toBe('For tett her')
  })

  it('lar ikke én delingskode skrive over en annens kommentar', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/annotations`, [kommentar()])
    await be('POST', '/api/events', {
      id: '22222222-2222-4222-8222-222222222222',
      shareCode: 'JKMN-PQRS',
      title: 'Annet løp',
      eventDate: '2026-08-01',
    })

    // Samme id, sendt inn med nøkkelen til et annet arrangement — som en
    // sletting, som ellers står seg mot alt.
    const { body } = await be('POST', '/api/events/JKMN-PQRS/annotations', [
      kommentar({
        text: 'Overskrevet',
        at: '2026-07-02T10:00:00.000Z',
        deletedAt: '2026-07-02T10:00:00.000Z',
      }),
    ])
    expect(body).toEqual({ written: 0 })

    const ut = await be('GET', `/api/events/${KODE}/annotations`)
    expect(ut.body[0].text).toBe('For tett her')
    expect(ut.body[0].deletedAt).toBeUndefined()
    expect((await be('GET', '/api/events/JKMN-PQRS/annotations')).body).toEqual([])
  })

  it('tåler en kommentar uten svarliste', async () => {
    await lagArrangement()
    const { replies: _, ...uten } = kommentar()
    expect(
      (await be('POST', `/api/events/${KODE}/annotations`, [uten])).status,
    ).toBe(200)
    // Andre gang må den flettes med seg selv, og det var der det kastet.
    expect(
      (
        await be('POST', `/api/events/${KODE}/annotations`, [
          { ...uten, at: '2026-07-01T11:00:00.000Z' },
        ])
      ).status,
    ).toBe(200)
  })

  it('fletter svar fra to enheter framfor å velge mellom dem', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/annotations`, [
      kommentar({ replies: [{ text: 'Enig', at: '2026-07-01T11:00:00.000Z' }] }),
    ])
    await be('POST', `/api/events/${KODE}/annotations`, [
      kommentar({
        at: '2026-07-01T12:00:00.000Z',
        replies: [{ text: 'Flyttet', at: '2026-07-01T11:30:00.000Z' }],
      }),
    ])

    const ut = await be('GET', `/api/events/${KODE}/annotations`)
    expect(ut.body[0].replies.map((r: { text: string }) => r.text)).toEqual([
      'Enig',
      'Flyttet',
    ])
  })

  it('sprer en sletting', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/annotations`, [kommentar()])
    await be('POST', `/api/events/${KODE}/annotations`, [
      kommentar({
        deletedAt: '2026-07-01T13:00:00.000Z',
        at: '2026-07-01T13:00:00.000Z',
      }),
    ])

    const ut = await be('GET', `/api/events/${KODE}/annotations`)
    expect(ut.body[0].deletedAt).toBe('2026-07-01T13:00:00.000Z')
  })
})

describe('revisjoner og filer', () => {
  const REV_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

  const kart = {
    id: REV_ID,
    eventId: EVENT_ID,
    kind: 'kart' as const,
    n: 1,
    fileName: 'Heimby_2009.ocd',
    at: '2026-07-01T10:00:00.000Z',
    byteLength: 4,
  }

  it('legger inn en revisjon og lister den', async () => {
    await lagArrangement()
    expect((await be('POST', `/api/events/${KODE}/revisions`, kart)).status).toBe(201)

    const ut = await be('GET', `/api/events/${KODE}/revisions`)
    expect(ut.body).toHaveLength(1)
    // Uten fil ennå: klienten skal se at det ikke er noe å hente.
    expect(ut.body[0].hasFile).toBe(false)
  })

  /** En løyperevisjon, som er den som bærer den tunge lasten. */
  const løype = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    eventId: EVENT_ID,
    kind: 'løype' as const,
    n: 1,
    fileName: 'sommercup.ppen',
    at: '2026-07-01T10:00:00.000Z',
    event: {
      title: 'Sommercup',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      printScale: 10000,
      controls: [
        { id: 'c1', kind: 'normal', code: '31', x: 100, y: 100, descriptions: [] },
      ],
      courses: [],
      legs: [],
    },
  }

  it('utelater løypa fra lista når det spørres slankt', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, løype)

    const slank = await be('GET', `/api/events/${KODE}/revisions?slank=1`)
    // Lista spørres hvert halve minutt av hver enhet. Med løypene i ville hver
    // spørring kostet hundrevis av kilobyte.
    expect(slank.body[0].event).toBeUndefined()
    // Resten må være med, ellers kan ikke lista vises eller sammenliknes.
    expect(slank.body[0]).toMatchObject({ id: løype.id, n: 1, hasFile: false })

    // Full liste er fortsatt standard: appen kan ligge installert i en eldre
    // utgave enn serveren, og den venter løypa her.
    const full = await be('GET', `/api/events/${KODE}/revisions`)
    expect(full.body[0].event.controls).toHaveLength(1)
  })

  it('gir én revisjon i sin helhet', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, løype)

    const ut = await be('GET', `/api/events/${KODE}/revisions/${løype.id}`)
    expect(ut.status).toBe(200)
    expect(ut.body.event.controls[0].code).toBe('31')
    expect(ut.body.hasFile).toBe(false)
  })

  it('gir 404 for en revisjon som hører til et annet arrangement', async () => {
    await lagArrangement()
    const ut = await be('GET', `/api/events/${KODE}/revisions/${REV_ID}`)
    expect(ut.status).toBe(404)
  })

  it('avviser en ukjent art', async () => {
    await lagArrangement()
    const { status } = await be('POST', `/api/events/${KODE}/revisions`, {
      ...kart,
      kind: 'noe-annet',
    })
    expect(status).toBe(400)
  })

  it('laster opp fila og gir den tilbake urørt', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, kart)

    // De to første bytene i en OCAD-fil er signaturen 0x0CAD.
    const innhold = new Uint8Array([0xad, 0x0c, 0x01, 0x02])
    const opp = await be(
      'PUT',
      `/api/events/${KODE}/revisions/${REV_ID}/file`,
      innhold,
    )
    expect(opp.body).toEqual({ byteLength: 4 })

    expect((await be('GET', `/api/events/${KODE}/revisions`)).body[0].hasFile).toBe(
      true,
    )

    const ned = await fetch(
      `${base}/api/events/${KODE}/revisions/${REV_ID}/file`,
      { headers: { cookie: GODKJENT } },
    )
    expect(new Uint8Array(await ned.arrayBuffer())).toEqual(innhold)
  })

  it('sender en fil med æøå i navnet', async () => {
    // Node nekter header-tegn utenfor latin-1, og et slikt navn ga serverfeil
    // når et delt kart skulle åpnes.
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, {
      ...kart,
      fileName: 'Løype – Ørnes "ny".ocd',
    })
    await be(
      'PUT',
      `/api/events/${KODE}/revisions/${REV_ID}/file`,
      new Uint8Array([1, 2, 3, 4]),
    )

    const ned = await fetch(
      `${base}/api/events/${KODE}/revisions/${REV_ID}/file`,
      { headers: { cookie: GODKJENT } },
    )
    expect(ned.status).toBe(200)
    expect(new Uint8Array(await ned.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3, 4]),
    )
    const hode = ned.headers.get('content-disposition') ?? ''
    const kodet = /filename\*=UTF-8''(.+)$/.exec(hode)?.[1] ?? ''
    expect(decodeURIComponent(kodet)).toBe('Løype – Ørnes "ny".ocd')
  })

  it('gir et rent ASCII-navn ved siden av det kodede', () => {
    expect(vedlegg('Åsen_kart.ocd')).toBe(
      `attachment; filename="Asen_kart.ocd"; filename*=UTF-8''%C3%85sen_kart.ocd`,
    )
    expect(vedlegg('Grønnæs.ocd')).toContain('filename="Gronnaes.ocd"')
  })

  it('nekter en tom opplasting', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, kart)
    const svar = await fetch(
      `${base}/api/events/${KODE}/revisions/${REV_ID}/file`,
      { method: 'PUT', headers: { cookie: GODKJENT } },
    )
    expect(svar.status).toBe(400)
  })

  it('svarer 404 for en fil som ikke er lastet opp', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, kart)
    const { status } = await be(
      'GET',
      `/api/events/${KODE}/revisions/${REV_ID}/file`,
    )
    expect(status).toBe(404)
  })

  it('lar ikke én delingskode ta over en annens revisjon', async () => {
    // En ny sending med samme id skrev tidligere over raden, og med den hvilket
    // arrangement versjonen hørte til — og da var fila åpen for nøkkelen som
    // sendte.
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, kart)
    await be(
      'PUT',
      `/api/events/${KODE}/revisions/${REV_ID}/file`,
      new Uint8Array([1, 2, 3, 4]),
    )
    await be('POST', '/api/events', {
      id: '22222222-2222-4222-8222-222222222222',
      shareCode: 'JKMN-PQRS',
      title: 'Annet løp',
      eventDate: '2026-08-01',
    })

    expect(
      (await be('POST', '/api/events/JKMN-PQRS/revisions', kart)).status,
    ).toBe(409)

    const svar = await fetch(
      `${base}/api/events/JKMN-PQRS/revisions/${REV_ID}/file`,
      { headers: { cookie: GODKJENT } },
    )
    expect(svar.status).toBe(404)
    // Og eieren har fortsatt sin.
    expect(
      (await be('GET', `/api/events/${KODE}/revisions/${REV_ID}`)).body.hasFile,
    ).toBe(true)
  })

  it('avviser en versjons-id som ikke kan bli et filnavn', async () => {
    await lagArrangement()
    const { status } = await be('POST', `/api/events/${KODE}/revisions`, {
      ...kart,
      id: '../../etc/passwd',
    })
    expect(status).toBe(400)
    // Lista virker fortsatt: en slik rad ville ellers veltet hvert oppslag.
    expect((await be('GET', `/api/events/${KODE}/revisions`)).status).toBe(200)
  })

  it('lar ikke én delingskode nå en annens revisjon', async () => {
    // Uten denne sjekken hadde revisjons-id-en alene vært nok til å lese fila.
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, kart)
    await be('POST', '/api/events', {
      id: '22222222-2222-4222-8222-222222222222',
      shareCode: 'JKMN-PQRS',
      title: 'Annet løp',
      eventDate: '2026-08-01',
    })

    const { status } = await be(
      'GET',
      `/api/events/JKMN-PQRS/revisions/${REV_ID}/file`,
    )
    expect(status).toBe(404)
  })
})

describe('passordsperre', () => {
  /** Som `be`, men uten kapselen — altså fra en enhet ingen har godkjent. */
  async function utenGodkjenning(
    metode: string,
    sti: string,
    kropp?: unknown,
    hoder: Record<string, string> = {},
  ): Promise<{ status: number; body: any }> {
    const svar = await fetch(`${base}${sti}`, {
      method: metode,
      headers: {
        ...hoder,
        ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(kropp !== undefined ? { body: JSON.stringify(kropp) } : {}),
    })
    const tekst = await svar.text()
    return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
  }

  it('slipper helsesjekken og øktsjekken gjennom uten passord', async () => {
    // Helsesjekken må være åpen for at appen skal kunne si fra om at adressen
    // ikke peker på en løypeleggingsserver.
    expect((await utenGodkjenning('GET', '/api/helse')).status).toBe(200)

    const økt = await utenGodkjenning('GET', '/api/okt')
    expect(økt.status).toBe(200)
    expect(økt.body).toMatchObject({ innlogget: false, bruker: null })
  })

  it('stenger endepunktene for en enhet som ikke er godkjent', async () => {
    await lagArrangement()

    for (const [metode, sti] of [
      ['GET', '/api/konfig'],
      ['GET', `/api/events/${KODE}`],
      ['GET', `/api/events/${KODE}/status`],
      ['GET', `/api/events/${KODE}/annotations`],
      ['GET', `/api/events/${KODE}/oppgaver`],
      ['GET', `/api/events/${KODE}/revisions`],
    ] as const) {
      const { status, body } = await utenGodkjenning(metode, sti)
      expect({ sti, status, kode: body?.code }).toEqual({
        sti,
        status: 401,
        kode: 'ikke-innlogget',
      })
    }
  })

  it('avviser en enhet som ikke er godkjent før den ser kroppen', async () => {
    // Skriving skal stenges like tett som lesing, og uten at det som ble sendt
    // rekker å nå fram til basen.
    const { status } = await utenGodkjenning('POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: 'Snikinnført',
      eventDate: '2026-09-01',
    })
    expect(status).toBe(401)
    expect(store.finnArrangement(KODE)).toBeNull()
  })

  it('godkjenner enheten med riktig passord', async () => {
    const svar = await fetch(`${base}/api/logg-inn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passord: PASSORD }),
    })
    expect(svar.status).toBe(200)

    const kapsel = svar.headers.get('set-cookie') ?? ''
    expect(kapsel).toMatch(/^loypelegging_okt=/)
    expect(kapsel).toContain('HttpOnly')
    expect(kapsel).toContain('SameSite=Lax')
    // Kallet gikk over http, og en Secure-kapsel ville blitt kastet ordløst.
    expect(kapsel).not.toContain('Secure')

    // Kapselen serveren nettopp satte, skal åpne et lukket endepunkt.
    const kode = kapsel.split(';')[0]
    const { status } = await utenGodkjenning('GET', '/api/konfig', undefined, {
      cookie: kode,
    })
    expect(status).toBe(200)
  })

  it('avviser et passord som ikke er tekst, og teller det som et forsøk', async () => {
    for (const passord of [12345, null, { a: 1 }, ['x']]) {
      const { status, body } = await utenGodkjenning('POST', '/api/logg-inn', {
        passord,
      })
      expect(status).toBe(401)
      expect(body.code).toBe('feil-passord')
    }
  })

  it('leser ikke en diger kropp fra en enhet som ikke er godkjent', async () => {
    const { status } = await utenGodkjenning('POST', '/api/logg-inn', {
      passord: 'x'.repeat(100_000),
    })
    expect(status).toBe(413)
  })

  it('avviser feil passord', async () => {
    const { status, body } = await utenGodkjenning('POST', '/api/logg-inn', {
      passord: `${PASSORD}!`,
    })
    expect(status).toBe(401)
    expect(body.code).toBe('feil-passord')
  })

  it('bremser etter mange feilede forsøk fra samme avsender', async () => {
    for (let i = 0; i < 10; i++) {
      const { status } = await utenGodkjenning(
        'POST',
        '/api/logg-inn',
        { passord: 'gjett' },
        { 'x-forwarded-for': '203.0.113.7' },
      )
      expect(status).toBe(401)
    }

    const sperret = await utenGodkjenning(
      'POST',
      '/api/logg-inn',
      { passord: PASSORD },
      { 'x-forwarded-for': '203.0.113.7' },
    )
    expect(sperret.status).toBe(429)
    expect(sperret.body.code).toBe('for-mange-forsøk')

    // Bremsen gjelder den som gjettet, ikke laget: en annen enhet kommer inn.
    const andre = await utenGodkjenning(
      'POST',
      '/api/logg-inn',
      { passord: PASSORD },
      { 'x-forwarded-for': '203.0.113.8' },
    )
    expect(andre.status).toBe(200)
  })

  it('tar godkjenningen tilbake ved utlogging', async () => {
    const svar = await fetch(`${base}/api/logg-ut`, { method: 'POST' })
    expect(svar.status).toBe(200)
    expect(svar.headers.get('set-cookie')).toContain('Max-Age=0')
  })

  it('godtar ikke en kapsel signert med et annet passord', async () => {
    const fremmed = new Portvakt('et helt annet passord')
    const { status } = await utenGodkjenning('GET', '/api/konfig', undefined, {
      cookie: `loypelegging_okt=${fremmed.nyØktkode()}`,
    })
    expect(status).toBe(401)
  })
})

describe('oppgaver', () => {
  const oppgave = (over: Partial<Oppgave> = {}): Oppgave => ({
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    eventId: EVENT_ID,
    trinn: 'kontrollert',
    tekst: 'Les av batterinivået på postenheten',
    n: 0,
    at: '2026-08-22T10:00:00.000Z',
    ...over,
  })

  it('sender inn og henter ut', async () => {
    await lagArrangement()
    expect(
      (await be('POST', `/api/events/${KODE}/oppgaver`, [oppgave()])).body,
    ).toEqual({ written: 1 })

    const ut = await be('GET', `/api/events/${KODE}/oppgaver`)
    expect(ut.body[0].tekst).toBe('Les av batterinivået på postenheten')
    expect(ut.body[0].trinn).toBe('kontrollert')
  })

  it('lar den nyeste teksten vinne', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/oppgaver`, [oppgave()])
    await be('POST', `/api/events/${KODE}/oppgaver`, [
      oppgave({ tekst: 'Sjekk batteri og flagg', at: '2026-08-22T12:00:00.000Z' }),
    ])

    const ut = await be('GET', `/api/events/${KODE}/oppgaver`)
    expect(ut.body).toHaveLength(1)
    expect(ut.body[0].tekst).toBe('Sjekk batteri og flagg')
  })

  it('sprer en fjerning', async () => {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/oppgaver`, [oppgave()])
    await be('POST', `/api/events/${KODE}/oppgaver`, [
      oppgave({
        deletedAt: '2026-08-22T13:00:00.000Z',
        at: '2026-08-22T13:00:00.000Z',
      }),
    ])

    const ut = await be('GET', `/api/events/${KODE}/oppgaver`)
    expect(ut.body[0].deletedAt).toBe('2026-08-22T13:00:00.000Z')
  })

  it('avviser noe annet enn en liste', async () => {
    await lagArrangement()
    const { status } = await be('POST', `/api/events/${KODE}/oppgaver`, {
      id: 'ikke-en-liste',
    })
    expect(status).toBe(400)
  })

  it('lar søppel ligge framfor å skrive det inn', async () => {
    await lagArrangement()
    const { body } = await be('POST', `/api/events/${KODE}/oppgaver`, [
      { tekst: 'uten id og trinn' },
    ])
    expect(body).toEqual({ written: 0 })
  })
})

describe('georeferering', () => {
  const kalibrering = {
    kind: 'kalibrering',
    points: [
      { x: 0, y: 0, lat: 58.18, lon: 7.91, kilde: 'kart' },
      { x: 100, y: 0, lat: 58.18, lon: 7.93, kilde: 'kart' },
    ],
    a: 10,
    b: 0.1,
    tx: 0,
    ty: 0,
    rmseM: 0,
  }

  it('er null til noen har lagret en', async () => {
    await lagArrangement()
    const ut = await be('GET', `/api/events/${KODE}/georef`)
    expect(ut.status).toBe(200)
    expect(ut.body).toBeNull()
  })

  it('lagrer og henter ut', async () => {
    await lagArrangement()
    const delt = { georef: kalibrering, at: '2026-12-05T16:00:00.000Z' }
    expect((await be('PUT', `/api/events/${KODE}/georef`, delt)).body).toEqual(delt)
    expect((await be('GET', `/api/events/${KODE}/georef`)).body).toEqual(delt)
  })

  it('lar den sist lagrede vinne, og svarer med den', async () => {
    // En telefon som har ligget uten dekning, skal ikke overkjøre en nyere
    // georeferering fra PC-en.
    await lagArrangement()
    const ny = { georef: kalibrering, at: '2026-12-05T16:00:00.000Z' }
    await be('PUT', `/api/events/${KODE}/georef`, ny)
    const svar = await be('PUT', `/api/events/${KODE}/georef`, {
      georef: null,
      at: '2026-12-05T15:00:00.000Z',
    })
    expect(svar.body).toEqual(ny)
    expect((await be('GET', `/api/events/${KODE}/georef`)).body).toEqual(ny)
  })

  it('deler en nullstilling', async () => {
    await lagArrangement()
    await be('PUT', `/api/events/${KODE}/georef`, {
      georef: kalibrering,
      at: '2026-12-05T16:00:00.000Z',
    })
    const nullstilt = { georef: null, at: '2026-12-05T17:00:00.000Z' }
    await be('PUT', `/api/events/${KODE}/georef`, nullstilt)
    expect((await be('GET', `/api/events/${KODE}/georef`)).body).toEqual(nullstilt)
  })

  it('avviser noe som ikke er en georeferering', async () => {
    await lagArrangement()
    for (const kropp of [
      { georef: { kind: 'noe annet' }, at: '2026-12-05T16:00:00.000Z' },
      { georef: { ...kalibrering, a: 'ti' }, at: '2026-12-05T16:00:00.000Z' },
      { georef: kalibrering, at: 'i går' },
      { georef: kalibrering },
    ]) {
      expect((await be('PUT', `/api/events/${KODE}/georef`, kropp)).status).toBe(400)
    }
  })
})

describe('IOF XML', () => {
  const REV_1 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  const REV_2 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  const STI = `/api/events/${KODE}/iof.xml`

  /** En løypeversjon med start, én post og mål. */
  const løype = (id: string, n: number, kode = '31') => ({
    id,
    eventId: EVENT_ID,
    kind: 'løype' as const,
    n,
    fileName: 'sommercup.ppen',
    at: `2026-07-0${n}T10:00:00.000Z`,
    event: {
      title: 'Sommercup',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      controls: [
        { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
        { id: 'c1', kind: 'normal', code: kode, x: 30, y: 0, descriptions: [] },
        { id: 'm', kind: 'finish', x: 30, y: 40, descriptions: [] },
      ],
      courses: [
        {
          id: 'a',
          name: 'A',
          controlIds: ['s', 'c1', 'm'],
          lengthM: 700,
          klasser: ['H21'],
        },
      ],
      legs: [],
    },
  })

  /** Henter fila rått: svaret er XML, og hodene er halve poenget. */
  const hent = (sti = STI, hoder: Record<string, string> = {}) =>
    fetch(`${base}${sti}`, { headers: { cookie: GODKJENT, ...hoder } })

  async function taIBruk(revisjon: ReturnType<typeof løype>) {
    await be('POST', `/api/events/${KODE}/revisions`, revisjon)
    await be('PUT', `/api/events/${KODE}`, { courseRevId: revisjon.id })
  }

  it('gir løypene i versjonen som er i bruk', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))

    const svar = await hent()
    expect(svar.status).toBe(200)
    expect(svar.headers.get('content-type')).toBe('application/xml; charset=utf-8')
    expect(svar.headers.get('x-loypeversjon')).toBe('1')

    const xml = await svar.text()
    expect(xml).toContain('<CourseData xmlns="http://www.orienteering.org/datastandard/3.0"')
    // Navn og dato er arrangementets, ikke tittelen løypefila selv bar.
    expect(xml).toContain('<Name>Sommercup 4</Name>')
    expect(xml).toContain('<Date>2026-07-29</Date>')
    expect(xml).toContain('<Id>31</Id>')
    expect(xml).toContain('<ClassName>H21</ClassName>')
  })

  it('svarer 304 så lenge løypene er de samme', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))

    const merke = (await hent()).headers.get('etag')!
    expect(merke).toMatch(/^"[\w-]+"$/)

    const igjen = await hent(STI, { 'if-none-match': merke })
    expect(igjen.status).toBe(304)
    expect(await igjen.text()).toBe('')
    // En mellomtjener som har komprimert svaret, sender merket tilbake svakt.
    expect((await hent(STI, { 'if-none-match': `W/${merke}` })).status).toBe(304)
  })

  it('gir ny fil og nytt merke når en ny versjon tas i bruk', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))
    const merke = (await hent()).headers.get('etag')!

    await taIBruk(løype(REV_2, 2, '45'))

    const svar = await hent(STI, { 'if-none-match': merke })
    expect(svar.status).toBe(200)
    expect(svar.headers.get('etag')).not.toBe(merke)
    expect(svar.headers.get('x-loypeversjon')).toBe('2')
    expect(await svar.text()).toContain('<Id>45</Id>')
  })

  it('holder seg til versjonen i bruk, ikke den nyeste som er lastet opp', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))
    // Lastet opp, men peket er ikke flyttet: laget bruker fortsatt versjon 1.
    await be('POST', `/api/events/${KODE}/revisions`, løype(REV_2, 2, '45'))

    expect(await (await hent()).text()).toContain('<Id>31</Id>')
  })

  it('skriver feltrettelsene inn bare når det bes om det', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))
    await be('POST', `/api/events/${KODE}/status`, [
      {
        controlId: 'c1',
        state: 'utsatt',
        code: '131',
        at: '2026-07-20T10:00:00.000Z',
      },
    ])

    expect(await (await hent()).text()).toContain('<Id>31</Id>')

    const medFelt = await (await hent(`${STI}?felt=1`)).text()
    expect(medFelt).toContain('<Id>131</Id>')
    expect(medFelt).not.toContain('<Id>31</Id>')
  })

  it('lar ikke en avkryssing gi nytt merke når løypene er urørt', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))
    const merke = (await hent(`${STI}?felt=1`)).headers.get('etag')!

    await be('POST', `/api/events/${KODE}/status`, [
      { controlId: 'c1', state: 'utsatt', at: '2026-07-20T10:00:00.000Z' },
    ])

    const svar = await hent(`${STI}?felt=1`, { 'if-none-match': merke })
    expect(svar.status).toBe(304)
  })

  it('pinger når en ny løypeversjon tas i bruk, og bare da', async () => {
    const varsler: unknown[] = []
    const egen = byggRuter(store, portvakt, { varsle: (v) => varsler.push(v) })
    const tjener = createServer((req, res) => {
      void egen.håndter(req, res)
    })
    await new Promise<void>((ok) => tjener.listen(0, '127.0.0.1', ok))
    const adresse = tjener.address()
    const port = typeof adresse === 'object' && adresse ? adresse.port : 0
    const sett = (felt: object) =>
      fetch(`http://127.0.0.1:${port}/api/events/${KODE}`, {
        method: 'PUT',
        headers: { cookie: GODKJENT, 'content-type': 'application/json' },
        body: JSON.stringify(felt),
      })

    try {
      await lagArrangement()
      await be('POST', `/api/events/${KODE}/revisions`, løype(REV_1, 1))
      await be('POST', `/api/events/${KODE}/revisions`, løype(REV_2, 2))

      await sett({ courseRevId: REV_1 })
      // Samme pek en gang til, slik appen sender det ved hver synk, og en
      // endring som ikke gjelder løypene.
      await sett({ courseRevId: REV_1, controlCount: 3 })
      await sett({ title: 'Nytt navn' })
      await sett({ courseRevId: REV_2 })
    } finally {
      await new Promise<void>((ok) => tjener.close(() => ok()))
    }

    expect(varsler).toEqual([
      { eventId: EVENT_ID, revisjonId: REV_1, versjon: 1 },
      { eventId: EVENT_ID, revisjonId: REV_2, versjon: 2 },
    ])
  })

  it('sier fra når poststatusen endres, men ikke når appen sender det samme om igjen', async () => {
    const endret: string[] = []
    const egen = byggRuter(store, portvakt, { varsleStatus: (id) => endret.push(id) })
    const tjener = createServer((req, res) => {
      void egen.håndter(req, res)
    })
    await new Promise<void>((ok) => tjener.listen(0, '127.0.0.1', ok))
    const adresse = tjener.address()
    const port = typeof adresse === 'object' && adresse ? adresse.port : 0
    const før = (statuser: object[]) =>
      fetch(`http://127.0.0.1:${port}/api/events/${KODE}/status`, {
        method: 'POST',
        headers: { cookie: GODKJENT, 'content-type': 'application/json' },
        body: JSON.stringify(statuser),
      })
    const utsatt = { controlId: 'c1', state: 'utsatt', at: '2026-07-20T10:00:00.000Z' }

    try {
      await lagArrangement()
      await før([utsatt])
      // Hver synk sender statusene enheten har, også dem serveren alt kjenner.
      await før([utsatt])
      await før([])
      await før([{ ...utsatt, state: 'innhentet', at: '2026-07-20T15:00:00.000Z' }])
    } finally {
      await new Promise<void>((ok) => tjener.close(() => ok()))
    }

    expect(endret).toEqual([EVENT_ID, EVENT_ID])
  })

  it('svarer 404 med en egen kode før noen har lastet opp løyper', async () => {
    await lagArrangement()

    const { status, body } = await be('GET', STI)
    expect(status).toBe(404)
    expect(body.code).toBe('ingen-løype')
  })

  it('er bak passordet som alt annet', async () => {
    await lagArrangement()
    await taIBruk(løype(REV_1, 1))

    const svar = await fetch(`${base}${STI}`)
    expect(svar.status).toBe(401)
  })
})

describe('kartopplysningene', () => {
  it('tas vare på fra appen, blir stående ved en vanlig synk, og null tar dem bort', async () => {
    await be('POST', '/api/events', { id: 'ev-kart', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}`)).body.kartinfo).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, {
      kartinfo: { navn: ' Grimevann ', utgitt: '2019', ekvidistanse: '5', karteier: '' },
    })
    expect(satt.status).toBe(200)
    expect(satt.body.kartinfo).toEqual({ navn: 'Grimevann', utgitt: '2019', ekvidistanse: '5' })

    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Sommercup 4' })
    expect(synk.body.kartinfo.navn).toBe('Grimevann')
    expect((await be('GET', `/api/events/${KODE}`)).body.kartinfo.utgitt).toBe('2019')

    expect((await be('PUT', `/api/events/${KODE}`, { kartinfo: null })).body.kartinfo).toBeNull()
  })

  it('avviser kartopplysninger med feil form', async () => {
    await be('POST', '/api/events', { id: 'ev-kart', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('PUT', `/api/events/${KODE}`, { kartinfo: 'Grimevann' })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { kartinfo: { utgitt: 2019 } })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { kartinfo: { navn: 'x'.repeat(201) } })).status).toBe(400)
  })
})

describe('trinnoppsettet', () => {
  it('tas vare på fra appen, vaskes, og blir stående ved en vanlig synk', async () => {
    await be('POST', '/api/events', { id: 'ev-trinn', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}`)).body.trinnoppsett).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, {
      trinnoppsett: { steg: ['prøveløpt', 'kontrollert'], kontrollAvAnnen: ['kontrollert', 'merke-kontrollert'], streng: true },
    })
    expect(satt.status).toBe(200)
    expect(satt.body.trinnoppsett).toEqual({
      steg: ['planlagt', 'utsatt', 'kontrollert', 'prøveløpt'],
      kontrollAvAnnen: ['kontrollert'],
      streng: true,
    })

    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Sommercup 4' })
    expect(synk.body.trinnoppsett.streng).toBe(true)
  })

  it('avviser ukjente trinn', async () => {
    await be('POST', '/api/events', { id: 'ev-trinn', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('PUT', `/api/events/${KODE}`, { trinnoppsett: { steg: ['tidtaking'] } })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { trinnoppsett: 'alle' })).status).toBe(400)
  })
})

describe('løperlistene', () => {
  const KARI = { id: 'r1', navn: 'Kari Nordmann', startnr: '12', lag: 'Heimby 1', etappe: 1, gafling: 'AB' }
  const lag = () => be('POST', '/api/events', { id: 'ev-loper', shareCode: KODE, title: 'Stafetten', eventDate: '2026-08-04' })

  it('tas vare på fra appen, blir stående ved en vanlig synk, og null tar dem bort', async () => {
    await lag()
    expect((await be('GET', `/api/events/${KODE}`)).body.løperlister).toBeNull()
    const satt = await be('PUT', `/api/events/${KODE}`, { løperlister: { '1': [KARI, { id: 'r2', navn: '' }], '2': [] } })
    expect(satt.status).toBe(200)
    expect(satt.body.løperlister).toEqual({ '1': [KARI] })
    expect((await be('PUT', `/api/events/${KODE}`, { title: 'Stafetten' })).body.løperlister).toEqual({ '1': [KARI] })
    expect((await be('PUT', `/api/events/${KODE}`, { løperlister: ['Kari'] })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { løperlister: null })).body.løperlister).toBeNull()
  })

  it('finnes, gis ut og slettes for én løper (personvern)', async () => {
    await lag()
    await be('PUT', `/api/events/${KODE}`, { løperlister: { '1': [KARI, { id: 'r2', navn: 'Ola Hansen' }] } })
    const { treff } = (await be('GET', '/api/personvern/sok?q=nordmann')).body
    expect(treff).toMatchObject([{ slag: 'løper', eventId: 'ev-loper', arrangement: 'Stafetten', id: 'r1', navn: 'Kari Nordmann', startnr: '12' }])
    const utvalg = { løpere: [{ eventId: 'ev-loper', id: 'r1' }] }
    expect((await be('POST', '/api/personvern/utdrag', utvalg)).body.løpere).toMatchObject([
      { arrangement: 'Stafetten', navn: 'Kari Nordmann', lag: 'Heimby 1', gafling: 'AB' },
    ])
    expect((await be('POST', '/api/personvern/slett', utvalg)).body).toMatchObject({ løpere: 1 })
    expect((await be('GET', `/api/events/${KODE}`)).body.løperlister).toEqual({ '1': [{ id: 'r2', navn: 'Ola Hansen' }] })
    expect((await be('GET', '/api/personvern/sok?q=nordmann')).body.treff).toEqual([])
  })
})

describe('serien', () => {
  it('tas vare på fra appen, vaskes, blir stående ved en vanlig synk, og null tar den bort', async () => {
    await be('POST', '/api/events', { id: 'ev-serie', shareCode: KODE, title: 'Tirsdag 1', eventDate: '2026-08-04' })
    expect((await be('GET', `/api/events/${KODE}`)).body.serie).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, { serie: '  Tirsdagstreninger   høst ' })
    expect(satt.status).toBe(200)
    expect(satt.body.serie).toBe('Tirsdagstreninger høst')
    expect((await be('PUT', `/api/events/${KODE}`, { title: 'Tirsdag 1' })).body.serie).toBe(
      'Tirsdagstreninger høst',
    )
    expect((await be('PUT', `/api/events/${KODE}`, { serie: null })).body.serie).toBeNull()
    expect((await be('PUT', `/api/events/${KODE}`, { serie: 3 })).status).toBe(400)
  })
})

describe('postmarkeringen', () => {
  it('tas vare på fra appen, blir stående ved en vanlig synk, og null tar den bort', async () => {
    await be('POST', '/api/events', { id: 'ev-markering', shareCode: KODE, title: 'Tirsdag 1', eventDate: '2026-08-04' })
    expect((await be('GET', `/api/events/${KODE}`)).body.postmarkering).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, { postmarkering: 'merkebånd' })
    expect(satt.status).toBe(200)
    expect(satt.body.postmarkering).toBe('merkebånd')
    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Tirsdag 1 B' })
    expect(synk.body.postmarkering).toBe('merkebånd')
    // Kolonnene står ved siden av hverandre i spørringen.
    expect(synk.body.navnEndret).toEqual(expect.any(String))

    expect((await be('PUT', `/api/events/${KODE}`, { postmarkering: null })).body.postmarkering).toBeNull()
    expect((await be('PUT', `/api/events/${KODE}`, { postmarkering: 'stiftklemme' })).status).toBe(400)
  })
})

describe('modulene', () => {
  it('tas vare på fra appen, blir stående ved en vanlig synk, og null tar dem bort', async () => {
    await be('POST', '/api/events', { id: 'ev-moduler', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}`)).body.moduler).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, { moduler: ['spesialkart', 'poster'] })
    expect(satt.status).toBe(200)
    expect(satt.body.moduler).toEqual(['poster', 'spesialkart'])

    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Sommercup 4' })
    expect(synk.body.moduler).toEqual(['poster', 'spesialkart'])

    expect((await be('PUT', `/api/events/${KODE}`, { moduler: null })).body.moduler).toBeNull()
  })

  it('avviser ukjente moduler', async () => {
    await be('POST', '/api/events', { id: 'ev-moduler', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('PUT', `/api/events/${KODE}`, { moduler: ['tidtaking'] })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { moduler: 'poster' })).status).toBe(400)
  })
})

describe('fargene i kartet', () => {
  it('tas vare på fra appen, blir stående ved en vanlig synk, og null tar dem bort', async () => {
    await be('POST', '/api/events', { id: 'ev-farger', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}`)).body.kartfarger).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, {
      kartfarger: { '7': { styrke: 0.6 }, '9': { cmyk: [0, 20, 60, 0] } },
    })
    expect(satt.status).toBe(200)
    expect(satt.body.kartfarger).toEqual({ '7': { styrke: 0.6 }, '9': { cmyk: [0, 20, 60, 0] } })

    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Sommercup 4' })
    expect(synk.body.kartfarger['7'].styrke).toBe(0.6)
    expect((await be('GET', `/api/events/${KODE}`)).body.kartfarger['9'].cmyk).toEqual([0, 20, 60, 0])

    expect((await be('PUT', `/api/events/${KODE}`, { kartfarger: null })).body.kartfarger).toBeNull()
  })

  it('avviser en fargejustering med feil form', async () => {
    await be('POST', '/api/events', { id: 'ev-farger', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('PUT', `/api/events/${KODE}`, { kartfarger: 'grønn' })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { kartfarger: { '7': { styrke: 'mye' } } })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { kartfarger: { '7': { cmyk: [1, 2] } } })).status).toBe(400)
  })
})

describe('utgaver og utskriftsinnstillinger', () => {
  const delt = {
    utgaver: {
      '1': [{ id: 'ua', navn: '1:7 500', valg: { løypeId: '1', målestokk: 7500, papir: 'a4-liggende', lilla: 'under' }, innstilling: 'i1' }],
    },
    innstillinger: [{ id: 'i1', navn: 'Tynne', lilla: 'under', strek: 1.1, grupper: ['hoydekurver'] }],
  }

  it('tas vare på fra appen, blir stående ved en vanlig synk, og tomt er ikke det samme som aldri sendt', async () => {
    await be('POST', '/api/events', { id: 'ev-utg', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}`)).body.utskriftsutgaver).toBeNull()

    const satt = await be('PUT', `/api/events/${KODE}`, { utskriftsutgaver: delt })
    expect(satt.status).toBe(200)
    expect(satt.body.utskriftsutgaver).toEqual(delt)

    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Sommercup 4' })
    expect(synk.body.utskriftsutgaver).toEqual(delt)

    // Laget har slettet alt: det står som tomt, så de andre enhetene tar det inn.
    const tomt = await be('PUT', `/api/events/${KODE}`, { utskriftsutgaver: { utgaver: { '1': [] }, innstillinger: [] } })
    expect(tomt.body.utskriftsutgaver).toEqual({ utgaver: {}, innstillinger: [] })
  })

  it('avviser utgaver med feil form', async () => {
    await be('POST', '/api/events', { id: 'ev-utg', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    const put = (utskriftsutgaver: unknown) => be('PUT', `/api/events/${KODE}`, { utskriftsutgaver })
    expect((await put('mange')).status).toBe(400)
    expect((await put({ utgaver: {}, innstillinger: [{ id: 'i1', navn: 'Tynne' }] })).status).toBe(400)
    expect((await put({ utgaver: { '1': [{ id: 'ua', navn: 'A', valg: { løypeId: '1', målestokk: 0, papir: 'a4-liggende' } }] }, innstillinger: [] })).status).toBe(400)
    // Arket i løypefila er løypas eget, aldri en utgaves.
    expect((await put({ utgaver: { '1': [{ id: 'ua', navn: 'A', valg: { løypeId: '1', målestokk: 7500, papir: 'fil' } }] }, innstillinger: [] })).status).toBe(400)
  })
})

describe('arbeidsområdet (kartkropp)', () => {
  it('tas vare på fra appen, blir stående ved en vanlig synk, og null tar det bort', async () => {
    await be('POST', '/api/events', { id: 'ev-kropp', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}`)).body.kartkropp).toBeNull()

    const kropp = { minX: 10, minY: 20, maxX: 120, maxY: 95 }
    const satt = await be('PUT', `/api/events/${KODE}`, { kartkropp: kropp })
    expect(satt.status).toBe(200)
    expect(satt.body.kartkropp).toEqual(kropp)

    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Sommercup 4' })
    expect(synk.body.kartkropp).toEqual(kropp)
    expect((await be('GET', `/api/events/${KODE}`)).body.kartkropp).toEqual(kropp)

    expect((await be('PUT', `/api/events/${KODE}`, { kartkropp: null })).body.kartkropp).toBeNull()
  })

  it('avviser arbeidsområde med feil form', async () => {
    await be('POST', '/api/events', { id: 'ev-kropp', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('PUT', `/api/events/${KODE}`, { kartkropp: 'feil' })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { kartkropp: { minX: 10, minY: 0, maxX: 10, maxY: 20 } })).status).toBe(400)
  })
})

describe('klasseplanen og utkastet til løypefil', () => {
  const PLAN = {
    courses: [
      { name: 'Løype 1', classes: ['H 21-', 'H 17-20'], level: 'A' },
      { name: 'Løype 2', classes: ['D 21-'], level: 'A' },
    ],
  }

  const hentTekst = async (sti: string, cookie = GODKJENT) => {
    const svar = await fetch(`${base}${sti}`, { headers: { cookie } })
    return { status: svar.status, tekst: await svar.text(), hoder: svar.headers }
  }

  it('tar imot planen når arrangementet opprettes, og gir den tilbake', async () => {
    const { status, body } = await be('POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: 'KM mellom',
      eventDate: '2027-09-11',
      plan: PLAN,
    })
    expect(status).toBe(201)
    expect(body.plan).toEqual({ ...PLAN, sprint: false })
    expect((await be('GET', `/api/events/${KODE}`)).body.plan.courses).toHaveLength(2)
  })

  it('et arrangement uten plan har ingen utkast', async () => {
    await lagArrangement()
    expect((await be('GET', `/api/events/${KODE}`)).body.plan).toBeNull()
    const { status, tekst } = await hentTekst(`/api/events/${KODE}/utkast.ppen`)
    expect(status).toBe(404)
    expect(JSON.parse(tekst).code).toBe('ingen-plan')
  })

  it('bygger utkastet av planen, også etter at den er endret', async () => {
    await lagArrangement()
    await be('PUT', `/api/events/${KODE}`, { plan: PLAN })

    const ppen = await hentTekst(`/api/events/${KODE}/utkast.ppen`)
    expect(ppen.status).toBe(200)
    expect(ppen.hoder.get('content-disposition')).toContain('utkast.ppen')
    expect(ppen.tekst).toContain('<title>Sommercup 4</title>')
    expect(ppen.tekst).toContain('<name>Løype 1</name>')
    expect(ppen.tekst).toContain('<secondary-title>H 21-, H 17-20</secondary-title>')

    await be('PUT', `/api/events/${KODE}`, {
      plan: { courses: [{ name: 'A lang', classes: ['H 21-'] }], sprint: true },
    })
    const csv = await hentTekst(`/api/events/${KODE}/utkast.csv`)
    expect(csv.status).toBe(200)
    expect(csv.tekst.replace('﻿', '').split('\r\n')).toEqual(['Løype;Nivå;Klasser', 'A lang;;H 21-', ''])
    expect((await hentTekst(`/api/events/${KODE}/utkast.ppen`)).tekst).toContain('scale="4000"')
    const txt = await hentTekst(`/api/events/${KODE}/utkast.txt`)
    expect(txt.hoder.get('content-type')).toContain('text/plain')
    expect(txt.tekst.replace('\uFEFF', '').split('\r\n').slice(0, 5)).toEqual(['Sommercup 4', 'Løyper og klasser fra klasseplanen i arrangørsystemet', '', 'A lang', '  H 21-'])
  })

  it('en vanlig synk fra appen lar planen stå, og null tar den bort', async () => {
    await lagArrangement()
    await be('PUT', `/api/events/${KODE}`, { plan: PLAN })
    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Nytt navn', controlCount: 12 })
    expect(synk.body.plan.courses).toHaveLength(2)
    expect((await be('PUT', `/api/events/${KODE}`, { plan: null })).body.plan).toBeNull()
  })

  it('avviser en plan med feil form, og utkastet er bak passordet', async () => {
    await lagArrangement()
    expect((await be('PUT', `/api/events/${KODE}`, { plan: { courses: 'nei' } })).status).toBe(400)
    await be('PUT', `/api/events/${KODE}`, { plan: PLAN })
    expect((await hentTekst(`/api/events/${KODE}/utkast.ppen`, '')).status).toBe(401)
    expect((await hentTekst('/api/events/JKMN-PQRS/utkast.csv')).status).toBe(404)
  })
})

describe('koblingen til arrangørsystemet er av', () => {
  const PLAN = { courses: [{ name: 'Løype 1', classes: ['H 21-'] }] }
  const REGISTER = { system: 'emitag', units: [{ code: '31' }] }

  it('sier fra i /api/konfig', async () => {
    expect((await medOppsett({}, '/api/konfig')).body.arrangørsystem).toBe(false)
    expect((await medOppsett({ arrangørsystem: true }, '/api/konfig')).body.arrangørsystem).toBe(true)
  })

  it('gir ikke ut klasseplanen og postregisteret som står lagret', async () => {
    await be('POST', '/api/events', {
      id: EVENT_ID, shareCode: KODE, title: 'KM', eventDate: '2027-09-11', plan: PLAN, postregister: REGISTER,
    })
    const { body } = await medOppsett({}, `/api/events/${KODE}`)
    expect(body).toMatchObject({ title: 'KM', plan: null, postregister: null })
    expect((await medOppsett({}, `/api/events/${KODE}/utkast.ppen`)).status).toBe(404)
    // Det står der fortsatt, og kommer tilbake når koblingen slås på igjen.
    expect((await be('GET', `/api/events/${KODE}`)).body.plan.courses).toHaveLength(1)
  })

  it('tar ikke imot dem, verken ved oppretting eller synk', async () => {
    const laget = await medOppsett({}, '/api/events', {
      method: 'POST',
      body: { id: EVENT_ID, shareCode: KODE, title: 'KM', eventDate: '2027-09-11', plan: PLAN },
    })
    expect(laget.status).toBe(201)
    expect(laget.body.plan).toBeNull()
    const synk = await medOppsett({}, `/api/events/${KODE}`, { method: 'PUT', body: { plan: PLAN, postregister: REGISTER } })
    expect(synk.body).toMatchObject({ plan: null, postregister: null })
    expect((await be('GET', `/api/events/${KODE}`)).body).toMatchObject({ plan: null, postregister: null })
  })
})

describe('postregisteret fra arrangørsystemet', () => {
  const REGISTER = {
    system: 'emitag',
    units: [
      { code: '31', avvik: null, opptatt: null },
      { code: '032', avvik: 'Sprukket display' },
      { code: '33', opptatt: 'i bruk samme dag: Nattcup' },
    ],
  }
  const RYDDET = {
    system: 'emitag',
    units: [
      { code: '31', avvik: null, opptatt: null },
      { code: '32', avvik: 'Sprukket display', opptatt: null },
      { code: '33', avvik: null, opptatt: 'i bruk samme dag: Nattcup' },
    ],
  }

  it('tas imot når arrangementet opprettes, og gis tilbake ryddet', async () => {
    const { status, body } = await be('POST', '/api/events', {
      id: EVENT_ID,
      shareCode: KODE,
      title: 'KM mellom',
      eventDate: '2027-09-11',
      postregister: REGISTER,
    })
    expect(status).toBe(201)
    expect(body.postregister).toEqual(RYDDET)
    expect((await be('GET', `/api/events/${KODE}`)).body.postregister).toEqual(RYDDET)
  })

  it('et arrangement uten register har null, og en vanlig synk lar registeret stå', async () => {
    await lagArrangement()
    expect((await be('GET', `/api/events/${KODE}`)).body.postregister).toBeNull()
    await be('PUT', `/api/events/${KODE}`, { postregister: REGISTER })
    const synk = await be('PUT', `/api/events/${KODE}`, { title: 'Nytt navn', controlCount: 12 })
    expect(synk.body.postregister).toEqual(RYDDET)
    expect((await be('PUT', `/api/events/${KODE}`, { postregister: null })).body.postregister).toBeNull()
  })

  it('avviser et register med feil form', async () => {
    await lagArrangement()
    expect((await be('PUT', `/api/events/${KODE}`, { postregister: { system: 'sportident', units: [] } })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}`, { postregister: { system: 'ekt', units: 'nei' } })).status).toBe(400)
  })

  it('gir utkastet de ledige kodene og første ledige kode som startnummer', async () => {
    await lagArrangement()
    await be('PUT', `/api/events/${KODE}`, {
      plan: { courses: [{ name: 'Løype 1', classes: ['H 21-'] }] },
      postregister: { system: 'ekt', units: [{ code: '41' }, { code: '42' }, { code: '43', avvik: 'Virker ikke' }, { code: '50' }] },
    })
    const hent = async (sti: string) => (await fetch(`${base}${sti}`, { headers: { cookie: GODKJENT } })).text()
    expect(await hent(`/api/events/${KODE}/utkast.ppen`)).toContain('<numbering start="41"')
    const txt = (await hent(`/api/events/${KODE}/utkast.txt`)).split('\r\n')
    expect(txt.slice(-3)).toEqual(['Postkoder (Emit (EKT))', '  Ledige postenheter: 41–42, 50', ''])
  })
})

describe('posisjoner', () => {
  const ENHET = '3f2b9c1e-1111-4111-8111-111111111111'
  const sti = `/api/events/${KODE}/posisjoner`

  it('tar imot en posisjon og gir den ut igjen', async () => {
    await lagArrangement()
    const satt = await be('PUT', `${sti}/${ENHET}`, {
      navn: 'Kari N.',
      rolle: 'prøveløper',
      lat: 63.4,
      lon: 10.4,
      nøyaktighet: 6,
    })
    expect(satt.status).toBe(200)

    const hentet = await be('GET', sti)
    expect(hentet.status).toBe(200)
    expect(hentet.body).toEqual([
      expect.objectContaining({ enhet: ENHET, navn: 'Kari N.', rolle: 'prøveløper' }),
    ])
  })

  it('glemmer posisjonen når enheten slutter å dele', async () => {
    await lagArrangement()
    await be('PUT', `${sti}/${ENHET}`, { navn: 'K', lat: 1, lon: 1 })
    expect((await be('DELETE', `${sti}/${ENHET}`)).status).toBe(200)
    expect((await be('GET', sti)).body).toEqual([])
  })

  it('gir loggsporet også etter at enheten slutter å dele', async () => {
    await lagArrangement()
    await be('PUT', `${sti}/${ENHET}`, { navn: 'Kari', lat: 63.4, lon: 10.4 })
    await be('PUT', `${sti}/${ENHET}`, { navn: 'Kari', lat: 63.41, lon: 10.4 })
    await be('DELETE', `${sti}/${ENHET}`)
    const spor = await be('GET', `/api/events/${KODE}/spor`)
    expect(spor.status).toBe(200)
    expect(spor.body).toEqual([
      expect.objectContaining({ enhet: ENHET, navn: 'Kari' }),
    ])
    expect(spor.body[0].punkter).toHaveLength(2)
    expect((await be('GET', '/api/events/ZZZZ-ZZZZ/spor')).status).toBe(404)
  })

  it('sletter loggsporet til en enhet', async () => {
    await lagArrangement()
    await be('PUT', `${sti}/${ENHET}`, { navn: 'Kari', lat: 63.4, lon: 10.4 })
    expect((await be('DELETE', `/api/events/${KODE}/spor/${ENHET}`)).status).toBe(200)
    expect((await be('GET', `/api/events/${KODE}/spor`)).body).toEqual([])
    expect((await be('DELETE', `/api/events/${KODE}/spor/x`)).status).toBe(400)
  })

  it('avviser en ugyldig posisjon og en ukjent nøkkel', async () => {
    await lagArrangement()
    expect((await be('PUT', `${sti}/${ENHET}`, { navn: 'K', lat: 999, lon: 1 })).status).toBe(400)
    expect((await be('GET', '/api/events/ZZZZ-ZZZZ/posisjoner')).status).toBe(404)
  })
})

describe('klokke', () => {
  const REV = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  const OPPSETT = {
    steg: ['planlagt', 'utsatt', 'kontrollert'],
    punkter: [
      { id: 's', lat: 58.15, lon: 8.0 },
      { id: 'c1', lat: 58.151, lon: 8.002 },
    ],
  }

  /** Kall slik klokka gjør dem: uten kapsel, med nøkkelen i `Authorization`. */
  async function fraKlokke(
    metode: string,
    sti: string,
    nøkkel?: string,
    kropp?: unknown,
  ): Promise<{ status: number; body: any }> {
    const svar = await fetch(`${base}${sti}`, {
      method: metode,
      headers: {
        ...(nøkkel ? { authorization: `Bearer ${nøkkel}` } : {}),
        ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(kropp !== undefined ? { body: JSON.stringify(kropp) } : {}),
    })
    const tekst = await svar.text()
    return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
  }

  /** Et delt arrangement med løype, start og én post. */
  async function medLøype() {
    await lagArrangement()
    await be('POST', `/api/events/${KODE}/revisions`, {
      id: REV,
      eventId: EVENT_ID,
      kind: 'løype',
      n: 3,
      fileName: 'sommercup.ppen',
      at: '2026-07-01T10:00:00.000Z',
      event: {
        title: 'Sommercup',
        mapFile: 'kart.ocd',
        mapScale: 10000,
        controls: [
          { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
          { id: 'c1', kind: 'normal', code: '31', x: 30, y: 0, descriptions: [] },
          { id: 'c2', kind: 'normal', code: '32', x: 60, y: 0, descriptions: [] },
        ],
        courses: [],
        legs: [],
      },
    })
    await be('PUT', `/api/events/${KODE}`, { courseRevId: REV })
  }

  /** Kobler en klokke og gir nøkkelen den fikk. */
  async function koble(navn = 'Ståle G.'): Promise<string> {
    const { body } = await be('POST', `/api/events/${KODE}/klokke/koblingskode`, { navn })
    const svar = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: body.kode })
    return svar.body.nokkel
  }

  it('bytter engangskoden mot en nøkkel, én gang', async () => {
    await lagArrangement()
    const kode = await be('POST', `/api/events/${KODE}/klokke/koblingskode`, { navn: 'Kari' })
    expect(kode.status).toBe(201)
    expect(kode.body.kode).toMatch(/^\d{6}$/)

    const første = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: kode.body.kode })
    expect(første.status).toBe(200)
    expect(første.body.tittel).toBe('Sommercup 4')
    expect(typeof første.body.nokkel).toBe('string')
    expect(typeof første.body.eid).toBe('string')

    const andre = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: kode.body.kode })
    expect(andre.status).toBe(401)
    expect(andre.body.code).toBe('ukjent-kode')
  })

  it('krever en godkjent enhet for å lage kode og laste opp oppsett', async () => {
    await lagArrangement()
    expect(
      (await fraKlokke('POST', `/api/events/${KODE}/klokke/koblingskode`, undefined, {})).status,
    ).toBe(401)
    expect(
      (await fraKlokke('PUT', `/api/events/${KODE}/klokke/oppsett`, undefined, OPPSETT)).status,
    ).toBe(401)
  })

  it('slipper ingen til pakka uten nøkkel', async () => {
    await medLøype()
    expect((await fraKlokke('GET', '/api/klokke/pakke')).body.code).toBe('ikke-koblet')
    expect((await fraKlokke('GET', '/api/klokke/pakke', 'k1.tull.1.x.y')).status).toBe(401)
    // Kapselen til en telefon er ikke en klokkenøkkel.
    expect((await be('GET', '/api/klokke/pakke')).status).toBe(401)
  })

  it('sier fra når postene mangler posisjon', async () => {
    await medLøype()
    const nøkkel = await koble()
    const svar = await fraKlokke('GET', '/api/klokke/pakke', nøkkel)
    expect(svar.status).toBe(404)
    expect(svar.body.code).toBe('ingen-posisjoner')
  })

  it('avviser et oppsett som ikke er et oppsett', async () => {
    await lagArrangement()
    const sti = `/api/events/${KODE}/klokke/oppsett`
    expect((await be('PUT', sti, { punkter: 'nei' })).status).toBe(400)
    expect(
      (await be('PUT', sti, { steg: [], punkter: [{ id: 'c1', lat: 999, lon: 8 }] })).status,
    ).toBe(400)
  })

  it('gir postene med posisjon, kode og status', async () => {
    await medLøype()
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
    await be('POST', `/api/events/${KODE}/status`, [
      { controlId: 'c1', state: 'utsatt', code: '131', at: '2026-07-02T10:00:00.000Z' },
    ])

    const { status, body } = await fraKlokke('GET', '/api/klokke/pakke', await koble())
    expect(status).toBe(200)
    expect(body.t).toBe('Sommercup 4')
    expect(body.v).toBe(3)
    expect(body.s).toEqual(['planlagt', 'utsatt', 'kontrollert'])
    // c2 har ingen posisjon og er ikke med. c1 bærer koden som er rettet i felt.
    expect(body.p).toEqual([
      ['s', 'S1', 58.15, 8.0, 'planlagt', 'Start'],
      ['c1', '131', 58.151, 8.002, 'utsatt', 'Ingen beskrivelse'],
    ])
  })

  it('svarer kort når ingenting er endret, og fullt når noe er det', async () => {
    await medLøype()
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
    const nøkkel = await koble()
    const første = await fraKlokke('GET', '/api/klokke/pakke', nøkkel)

    const igjen = await fraKlokke('GET', `/api/klokke/pakke?m=${første.body.m}`, nøkkel)
    expect(igjen.body).toEqual({ m: første.body.m, uendret: true })

    await be('POST', `/api/events/${KODE}/status`, [
      { controlId: 'c1', state: 'utsatt', at: '2026-07-02T10:00:00.000Z' },
    ])
    const etter = await fraKlokke('GET', `/api/klokke/pakke?m=${første.body.m}`, nøkkel)
    expect(etter.body.m).not.toBe(første.body.m)
    expect(etter.body.p[1][4]).toBe('utsatt')

    // Med gm når bare statusen er endret: svarer med kompakt delta i stedet for hele lista.
    const delta = await fraKlokke(
      'GET',
      `/api/klokke/pakke?m=${første.body.m}&gm=${første.body.gm}`,
      nøkkel,
    )
    expect(delta.status).toBe(200)
    expect(delta.body.m).toBe(etter.body.m)
    expect(delta.body.gm).toBe(første.body.gm)
    expect(delta.body.st).toBe('pu')
    expect(delta.body.p).toBeUndefined()
  })

  it('registrerer klokkeposisjon i posisjonslageret når lat og lon følger med', async () => {
    await medLøype()
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
    const nøkkel = await koble('Kari')

    const svar = await fraKlokke(
      'GET',
      '/api/klokke/pakke?lat=58.1512&lon=8.0023&acc=10',
      nøkkel,
    )
    expect(svar.status).toBe(200)

    const pos = await be('GET', `/api/events/${KODE}/posisjoner`)
    expect(pos.status).toBe(200)
    expect(pos.body).toHaveLength(1)
    expect(pos.body[0]).toMatchObject({
      navn: 'Kari',
      lat: 58.1512,
      lon: 8.0023,
      nøyaktighet: 10,
    })
  })

  it('fører sporpunktene klokka har samlet opp inn i loggsporet', async () => {
    await medLøype()
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
    const nøkkel = await koble('Kari')

    const spor = encodeURIComponent('20,58.15000,8.00000;10,58.15050,8.00000;0,58.15100,8.00000')
    const sti = `/api/klokke/pakke?lat=58.15100&lon=8.00000&spor=${spor}`
    expect((await fraKlokke('GET', sti, nøkkel)).status).toBe(200)
    // Svaret ble borte, og klokka sender det samme på nytt: ingen dobbeltpunkter.
    expect((await fraKlokke('GET', sti, nøkkel)).status).toBe(200)

    const svar = await be('GET', `/api/events/${KODE}/spor`)
    expect(svar.body).toHaveLength(1)
    expect(svar.body[0].navn).toBe('Kari')
    expect(svar.body[0].punkter.map((p: number[]) => p[0])).toEqual([58.15, 58.1505, 58.151])
  })

  it('fører en utsetting fra klokka som en vanlig status', async () => {
    await medLøype()
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
    const nøkkel = await koble('Ståle G.')

    const t = Date.parse('2026-07-02T09:30:00.000Z') / 1000
    const svar = await fraKlokke('POST', '/api/klokke/status', nøkkel, {
      meldinger: [{ id: 'c1', s: 'utsatt', k: '131', t, g: [58.1511, 8.0021, 4] },],
    })
    expect(svar).toEqual({ status: 200, body: { written: 1 } })

    const [status] = (await be('GET', `/api/events/${KODE}/status`)).body as ControlStatus[]
    expect(status).toMatchObject({
      controlId: 'c1',
      state: 'utsatt',
      code: '131',
      by: 'Ståle G.',
      at: '2026-07-02T09:30:00.000Z',
      gps: { lat: 58.1511, lon: 8.0021, accuracy: 4 },
      utført: { utsatt: { by: 'Ståle G.', at: '2026-07-02T09:30:00.000Z' } },
    })
    // Samme melding en gang til — køen på klokka sendes om igjen til den får
    // svar — endrer ingenting.
    const igjen = await fraKlokke('POST', '/api/klokke/status', nøkkel, {
      meldinger: [{ id: 'c1', s: 'utsatt', k: '131', t, g: [58.1511, 8.0021, 4] },],
    })
    expect(igjen.body.written).toBe(0)
  })

  it('lar en utsetting fra klokka stå ved siden av en tildeling gjort imens', async () => {
    await medLøype()
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
    const nøkkel = await koble()

    // Kontrollen tildeles hjemme kl. 10:05. Klokka kommer med en utsetting fra
    // kl. 10:00, gjort uten dekning.
    await be('POST', `/api/events/${KODE}/status`, [
      {
        controlId: 'c1',
        state: 'planlagt',
        tildelt: { kontrollert: 'Kari' },
        at: '2026-07-02T10:05:00.000Z',
        stemplet: '2026-07-02T10:05:00.000Z',
        endret: { state: '' },
      },
    ])
    await fraKlokke('POST', '/api/klokke/status', nøkkel, {
      meldinger: [{ id: 'c1', s: 'utsatt', t: Date.parse('2026-07-02T10:00:00.000Z') / 1000 },],
    })

    const [status] = (await be('GET', `/api/events/${KODE}/status`)).body as ControlStatus[]
    expect(status.state).toBe('utsatt')
    expect(status.tildelt).toEqual({ kontrollert: 'Kari' })
  })

  it('gjør et punkt markert på klokka om til en kommentar der klokka sto', async () => {
    await medLøype()
    // To poster med posisjon: 30 mm på kartet er 300 m østover i 1:10 000.
    const lon30 = 8.0 + 300 / (111_195 * Math.cos((58.15 * Math.PI) / 180))
    await be('PUT', `/api/events/${KODE}/klokke/oppsett`, {
      steg: ['planlagt', 'utsatt'],
      punkter: [
        { id: 's', lat: 58.15, lon: 8.0 },
        { id: 'c1', lat: 58.15, lon: lon30 },
      ],
    })
    const nøkkel = await koble()
    const t = Date.parse('2026-07-02T09:30:00.000Z') / 1000
    const lon15 = (8.0 + lon30) / 2

    const svar = await fraKlokke('POST', '/api/klokke/status', nøkkel, {
      meldinger: [
        { id: 'c1', s: 'utsatt', t },
        { m: 'kart', t, g: [58.15, lon15, 10] },
      ],
    })
    expect(svar).toEqual({ status: 200, body: { written: 1, kommentarer: 1 } })

    const [kommentar] = (await be('GET', `/api/events/${KODE}/annotations`)).body as Annotation[]
    expect(kommentar).toMatchObject({
      type: 'kommentar',
      status: 'åpen',
      by: 'Ståle G.',
      text: 'Kartfeil (markert på klokka, ±10 m)',
    })
    if (kommentar.geometry.kind !== 'lapp') throw new Error('Forventet en lapp.')
    expect(kommentar.geometry.at.x).toBeCloseTo(15, 0)
    expect(kommentar.geometry.at.y).toBeCloseTo(0, 0)

    // Sendt om igjen: samme kommentar, ikke en til.
    await fraKlokke('POST', '/api/klokke/status', nøkkel, {
      meldinger: [{ m: 'kart', t, g: [58.15, lon15, 10] }],
    })
    expect((await be('GET', `/api/events/${KODE}/annotations`)).body).toHaveLength(1)
  })

  it('avviser en kropp uten meldinger', async () => {
    await medLøype()
    const nøkkel = await koble()
    // En ren liste er det Connect IQ ikke kan sende, og da skal ikke serveren
    // late som om den forstår den heller.
    expect((await fraKlokke('POST', '/api/klokke/status', nøkkel, [])).status).toBe(400)
    expect((await fraKlokke('POST', '/api/klokke/status', nøkkel, {})).status).toBe(400)
  })

  describe('kartbildene', () => {
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
    const HVIT = lagPng(2, 1, new Uint8Array(8).fill(255))
    const HØY = lagPng(1, 50, new Uint8Array(200).fill(255))
    const KART = { v: 'v1', r: 280, mpp: 1.25, g: [58.15, 8, 100, 1, 2, 200, 3, 4] }

    it('gir det store bildesettet til klokkene som ber om det, når det er komplett', async () => {
      await medLøype()
      await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
      const STORT = lagPng(3, 1, new Uint8Array(12).fill(255))
      expect((await be('GET', `/api/events/${KODE}/klokke/kart`)).body).toEqual({ v: null, stor: false })
      const heks = (id: string) => Buffer.from(id).toString('hex')
      const MED_STOR = { ...KART, v: 'v2', stor: 420 }

      // Bare det ene av to store bilder er lastet opp: kartet får ikke si at settet finnes.
      const del = await be('PUT', `/api/events/${KODE}/klokke/kart/stor`, {
        v: 'v2',
        bilder: { c1: STORT.toString('base64') },
      })
      expect(del.body).toEqual({ bilder: 1 })
      const bilder = { c1: HVIT.toString('base64'), 'pp:1': HVIT.toString('base64') }
      const halvt = await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: MED_STOR, bilder })
      expect(halvt.body).toEqual({ bilder: 2 })
      const nøkkel = await koble()
      expect((await fraKlokke('GET', '/api/klokke/pakke', nøkkel)).body.k.stor).toBeUndefined()
      expect((await fraKlokke('GET', `/api/klokke/bilde/v2/${heks('c1')}?stor=1`, nøkkel)).status).toBe(404)

      // Med begge på plass følger settet med kartet.
      await be('PUT', `/api/events/${KODE}/klokke/kart/stor`, {
        v: 'v2',
        bilder: { 'pp:1': STORT.toString('base64') },
      })
      expect((await be('GET', `/api/events/${KODE}/klokke/kart`)).body).toEqual({ v: 'v2', stor: false })
      const helt = await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: MED_STOR, bilder })
      expect(helt.body).toEqual({ bilder: 2, stor: true })
      expect((await be('GET', `/api/events/${KODE}/klokke/kart`)).body).toEqual({ v: 'v2', stor: true })
      expect((await fraKlokke('GET', '/api/klokke/pakke', nøkkel)).body.k.stor).toBe(420)
      const stort = await fraKlokke('GET', `/api/klokke/bilde/v2/${heks('c1')}?stor=1`, nøkkel)
      expect(stort.body).toEqual({ w: 3, h: 1, f: 0, r: ['_2'] })
      const vanlig = await fraKlokke('GET', `/api/klokke/bilde/v2/${heks('c1')}`, nøkkel)
      expect(vanlig.body).toEqual({ w: 2, h: 1, f: 0, r: ['_1'] })

      // Et nytt kart rydder bort de store bildene til det gamle.
      await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: { ...KART, v: 'v3' }, bilder })
      await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: MED_STOR, bilder })
      expect((await fraKlokke('GET', '/api/klokke/pakke', nøkkel)).body.k.stor).toBeUndefined()
    })

    it('tar imot bildene, legger kartet i pakka, og gir bildet til klokka som fargeløp', async () => {
      await medLøype()
      await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
      const opp = await be('PUT', `/api/events/${KODE}/klokke/kart`, {
        kart: KART,
        bilder: { c1: PNG.toString('base64'), 'pp:1': HVIT.toString('base64') },
      })
      expect(opp.status).toBe(200)
      expect(opp.body).toEqual({ bilder: 2 })

      const nøkkel = await koble()
      const pakke = await fraKlokke('GET', '/api/klokke/pakke', nøkkel)
      expect(pakke.body.k).toEqual(KART)

      // Bildet som fargeløp, med post-id-en i heks.
      const heks = (id: string) => Buffer.from(id).toString('hex')
      const bilde = await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}`, nøkkel)
      expect(bilde.status).toBe(200)
      expect(bilde.body).toEqual({ w: 2, h: 1, f: 0, r: ['_1'] })
      const førsteDel = await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}/0`, nøkkel)
      expect(førsteDel.body).toEqual(bilde.body)

      // Et høyt bilde kommer i biter.
      await be('PUT', `/api/events/${KODE}/klokke/kart`, {
        kart: KART,
        bilder: { c1: PNG.toString('base64'), 'pp:1': HØY.toString('base64') },
      })
      const del2 = await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}/35`, nøkkel)
      expect(del2.body).toEqual({ w: 1, h: 50, f: 35, r: Array(15).fill('_0') })
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}/50`, nøkkel)).status).toBe(400)
      // Klokka kan be om flere rader om gangen, men ikke ubegrenset.
      const stor = await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}/10/70`, nøkkel)
      expect(stor.body).toEqual({ w: 1, h: 50, f: 10, r: Array(40).fill('_0') })
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}/0/141`, nøkkel)).status).toBe(400)
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}/0/0`, nøkkel)).status).toBe(400)

      // Et gammelt kart, en post uten bilde og et bilde som ikke kan leses gir
      // 404, og uten nøkkel 401.
      expect((await fraKlokke('GET', `/api/klokke/bilde/v0/${heks('pp:1')}`, nøkkel)).status).toBe(404)
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('s')}`, nøkkel)).status).toBe(404)
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('c1')}`, nøkkel)).status).toBe(404)
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks('pp:1')}`)).status).toBe(401)
    })

    it('gir klokker med lite minne midten av bildet i fire farger', async () => {
      await medLøype()
      await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
      // 10 × 10: grønt med en svart ramme ytterst.
      const rgba = new Uint8Array(400)
      for (let i = 0; i < 100; i++) {
        const x = i % 10
        const y = Math.floor(i / 10)
        const kant = x === 0 || y === 0 || x === 9 || y === 9
        rgba.set(kant ? [0, 0, 0, 255] : [62, 181, 74, 255], i * 4)
      }
      await be('PUT', `/api/events/${KODE}/klokke/kart`, {
        kart: KART,
        bilder: { c1: lagPng(10, 10, rgba).toString('base64') },
      })
      const nøkkel = await koble()
      const heks = Buffer.from('c1').toString('hex')

      const liten = await fraKlokke('GET', `/api/klokke/bilde/v1/${heks}/0/70?side=8&farger=4`, nøkkel)
      expect(liten.status).toBe(200)
      // Rammen er skåret bort, og grønt er palettens grønne (25, `P`).
      expect(liten.body).toEqual({ w: 8, h: 8, f: 0, r: Array(8).fill('P7'), p: [63, 57, 25, 0] })
      // Raden må finnes i utsnittet, og siden må være et rimelig tall.
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks}/8?side=8`, nøkkel)).status).toBe(400)
      expect((await fraKlokke('GET', `/api/klokke/bilde/v1/${heks}/0?side=x`, nøkkel)).status).toBe(400)
      // Uten valgene er bildet som før.
      const hel = await fraKlokke('GET', `/api/klokke/bilde/v1/${heks}/0/70`, nøkkel)
      expect(hel.body.w).toBe(10)
      expect(hel.body.p).toBeUndefined()
    })

    it('endrer geometrimerket når kartet tegnes på nytt', async () => {
      await medLøype()
      await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
      const nøkkel = await koble()
      const før = await fraKlokke('GET', '/api/klokke/pakke', nøkkel)
      await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: KART, bilder: {} })
      const etter = await fraKlokke('GET', '/api/klokke/pakke', nøkkel)
      expect(etter.body.gm).not.toBe(før.body.gm)
    })

    it('gir kartflisene når hele settet er lastet opp', async () => {
      await medLøype()
      await be('PUT', `/api/events/${KODE}/klokke/oppsett`, OPPSETT)
      const MED_FLISER = { ...KART, fv: 'f1', fl: 128 }
      const bilder = { c1: HVIT.toString('base64') }
      const flis = HVIT.toString('base64')

      // Antallet stemmer ikke med flisene som er kommet: settet er ikke helt,
      // og kartet sier ikke at det finnes (og rydder bort det halve settet).
      const sti = `/api/events/${KODE}/klokke/kart/fliser`
      expect((await be('PUT', sti, { fv: 'f1', fliser: { '0_0': flis }, antall: 3 })).body).toEqual({ fliser: 1 })
      expect((await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: MED_FLISER, bilder })).body).toEqual({
        bilder: 1,
      })
      const nøkkel = await koble()
      expect((await fraKlokke('GET', '/api/klokke/pakke', nøkkel)).body.k.fv).toBeUndefined()

      // To porsjoner, den siste med antallet: settet er helt.
      await be('PUT', sti, { fv: 'f1', fliser: { '0_0': flis } })
      await be('PUT', sti, { fv: 'f1', fliser: { '-1_2': flis }, antall: 2 })
      expect((await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: MED_FLISER, bilder })).body).toEqual({
        bilder: 1,
        fliser: true,
      })
      expect((await be('GET', `/api/events/${KODE}/klokke/kart`)).body).toEqual({ v: 'v1', stor: false, fv: 'f1' })
      expect((await fraKlokke('GET', '/api/klokke/pakke', nøkkel)).body.k).toMatchObject({ fv: 'f1', fl: 128 })
      const svar = await fraKlokke('GET', '/api/klokke/flis/f1/-1_2/0/128?lop=1', nøkkel)
      expect(svar.body).toEqual({ w: 2, h: 1, f: 0, r: ['_1'] })
      // En tom flis, et gammelt sett og et ugyldig navn.
      expect((await fraKlokke('GET', '/api/klokke/flis/f1/5_5/0/128', nøkkel)).status).toBe(404)
      expect((await fraKlokke('GET', '/api/klokke/flis/f0/0_0/0/128', nøkkel)).status).toBe(404)
      expect((await fraKlokke('GET', '/api/klokke/flis/f1/x/0/128', nøkkel)).status).toBe(400)
      expect((await fraKlokke('GET', '/api/klokke/flis/f1/0_0/0/128')).status).toBe(401)

      // Et kart uten fliser rydder bort settet.
      await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: KART, bilder })
      await be('PUT', `/api/events/${KODE}/klokke/kart`, { kart: MED_FLISER, bilder })
      expect((await fraKlokke('GET', '/api/klokke/pakke', nøkkel)).body.k.fv).toBeUndefined()

      // Ugyldige navn og merker avvises.
      expect((await be('PUT', sti, { fv: 'f2', fliser: { tull: flis } })).status).toBe(400)
      expect((await be('PUT', sti, { fv: 'ø', fliser: { '0_0': flis } })).status).toBe(400)
      expect((await be('PUT', sti, { fv: 'f2', fliser: {}, antall: -1 })).status).toBe(400)
    })

    it('avviser et kart som ikke er gyldig, og bilder som ikke er PNG', async () => {
      await medLøype()
      const sti = `/api/events/${KODE}/klokke/kart`
      expect((await be('PUT', sti, { kart: { ...KART, r: 9 }, bilder: {} })).status).toBe(400)
      expect(
        (await be('PUT', sti, { kart: KART, bilder: { c1: Buffer.from('tull').toString('base64') } })).status,
      ).toBe(400)
      expect((await fraKlokke('PUT', sti, await koble(), { kart: KART, bilder: {} })).status).toBe(401)
    })
  })

  it('gir ikke en klokke adgang til resten av tjenesten', async () => {
    await medLøype()
    const nøkkel = await koble()
    expect((await fraKlokke('GET', `/api/events/${KODE}`, nøkkel)).status).toBe(401)
    expect((await fraKlokke('GET', `/api/events/${KODE}/status`, nøkkel)).status).toBe(401)
  })
})

describe('ytelse: ETag, strømming og gzip', () => {
  it('svarer 304 Not Modified på uendret status, og oppdaterer merket ved endring', async () => {
    await lagArrangement()
    const første = await fetch(`${base}/api/events/${KODE}/status`, {
      headers: { cookie: GODKJENT },
    })
    expect(første.status).toBe(200)
    const etag = første.headers.get('etag')
    expect(etag).toBeTruthy()

    const uendret = await fetch(`${base}/api/events/${KODE}/status`, {
      headers: { cookie: GODKJENT, 'if-none-match': etag! },
    })
    expect(uendret.status).toBe(304)

    await be('POST', `/api/events/${KODE}/status`, [
      { controlId: '31', state: 'utsatt', at: '2026-07-02T10:00:00.000Z' },
    ])
    const etter = await fetch(`${base}/api/events/${KODE}/status`, {
      headers: { cookie: GODKJENT, 'if-none-match': etag! },
    })
    expect(etter.status).toBe(200)
    expect(etter.headers.get('etag')).not.toBe(etag)
    expect(await etter.json()).toHaveLength(1)
  })

  it('svarer 304 på uendret revisjonsfil og strømmer innholdet riktig', async () => {
    await lagArrangement()
    const revId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    await be('POST', `/api/events/${KODE}/revisions`, {
      id: revId,
      eventId: EVENT_ID,
      kind: 'kart',
      n: 1,
      fileName: 'stort.ocd',
      at: '2026-07-01T10:00:00.000Z',
      byteLength: 4096,
    })

    const data = new Uint8Array(4096)
    for (let i = 0; i < data.length; i++) data[i] = i & 0xff

    const opp = await fetch(`${base}/api/events/${KODE}/revisions/${revId}/file`, {
      method: 'PUT',
      headers: { cookie: GODKJENT, 'content-type': 'application/octet-stream' },
      body: data,
    })
    expect(opp.status).toBe(200)
    expect(await opp.json()).toEqual({ byteLength: 4096 })

    const ned = await fetch(`${base}/api/events/${KODE}/revisions/${revId}/file`, {
      headers: { cookie: GODKJENT },
    })
    expect(ned.status).toBe(200)
    const etag = ned.headers.get('etag')
    expect(etag).toBeTruthy()
    expect(new Uint8Array(await ned.arrayBuffer())).toEqual(data)

    const uendret = await fetch(`${base}/api/events/${KODE}/revisions/${revId}/file`, {
      headers: { cookie: GODKJENT, 'if-none-match': etag! },
    })
    expect(uendret.status).toBe(304)
  })

  it('komprimerer kartfila når den som henter tar imot det, men ikke et bildekart', async () => {
    await lagArrangement()
    const last = async (revId: string, fileName: string) => {
      const data = new Uint8Array(20_000).fill(7)
      await be('POST', `/api/events/${KODE}/revisions`, {
        id: revId, eventId: EVENT_ID, kind: 'kart', n: 1, fileName, at: '2026-07-01T10:00:00.000Z', byteLength: data.length,
      })
      const adresse = `${base}/api/events/${KODE}/revisions/${revId}/file`
      await fetch(adresse, {
        method: 'PUT',
        headers: { cookie: GODKJENT, 'content-type': 'application/octet-stream' },
        body: data,
      })
      const hent = (hoder: Record<string, string>) => fetch(adresse, { headers: { cookie: GODKJENT, ...hoder } })
      return { data, hent }
    }

    const ocad = await last('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'kart.ocd')
    const pakket = await ocad.hent({ 'accept-encoding': 'gzip' })
    expect(pakket.headers.get('content-encoding')).toBe('gzip')
    expect(pakket.headers.get('content-length')).toBeNull()
    expect(pakket.headers.get('x-filstorrelse')).toBe('20000')
    expect(pakket.headers.get('vary')).toBe('accept-encoding')
    expect(new Uint8Array(await pakket.arrayBuffer())).toEqual(ocad.data)

    const rå = await ocad.hent({ 'accept-encoding': 'identity' })
    expect(rå.headers.get('content-encoding')).toBeNull()
    expect(rå.headers.get('content-length')).toBe('20000')
    expect(new Uint8Array(await rå.arrayBuffer())).toEqual(ocad.data)
    // Merkene står for hver sine byte.
    const merke = pakket.headers.get('etag')!
    expect(merke).not.toBe(rå.headers.get('etag'))
    expect((await ocad.hent({ 'accept-encoding': 'gzip', 'if-none-match': merke })).status).toBe(304)

    const bilde = await last('dddddddd-dddd-4ddd-8ddd-ddddddddddd2', 'kart.png')
    const svar = await bilde.hent({ 'accept-encoding': 'gzip' })
    expect(svar.headers.get('content-encoding')).toBeNull()
    expect(new Uint8Array(await svar.arrayBuffer())).toEqual(bilde.data)
  })

  it('svarer 304 på slank revisjonsliste og gir nytt merke når en fil lastes opp', async () => {
    await lagArrangement()
    const revId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    await be('POST', `/api/events/${KODE}/revisions`, {
      id: revId,
      eventId: EVENT_ID,
      kind: 'kart',
      n: 1,
      fileName: 'kart.ocd',
      at: '2026-07-01T10:00:00.000Z',
      byteLength: 16,
    })

    const første = await fetch(`${base}/api/events/${KODE}/revisions?slank=1`, {
      headers: { cookie: GODKJENT },
    })
    const etag = første.headers.get('etag')!
    expect((await første.json())[0].hasFile).toBe(false)

    const uendret = await fetch(`${base}/api/events/${KODE}/revisions?slank=1`, {
      headers: { cookie: GODKJENT, 'if-none-match': etag },
    })
    expect(uendret.status).toBe(304)

    await fetch(`${base}/api/events/${KODE}/revisions/${revId}/file`, {
      method: 'PUT',
      headers: { cookie: GODKJENT, 'content-type': 'application/octet-stream' },
      body: new Uint8Array([1, 2, 3, 4]),
    })

    const etter = await fetch(`${base}/api/events/${KODE}/revisions?slank=1`, {
      headers: { cookie: GODKJENT, 'if-none-match': etag },
    })
    expect(etter.status).toBe(200)
    expect((await etter.json())[0].hasFile).toBe(true)
  })
})

describe('vedlegg på kommentarer', () => {
  const ID = '22222222-2222-4222-8222-222222222222'
  const opp = (type: string, innhold = new Uint8Array([1, 2, 3])) =>
    fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`, {
      method: 'PUT',
      headers: { cookie: GODKJENT, 'Content-Type': type },
      body: new Blob([innhold]),
    })

  it('tar imot et bilde og gir det tilbake med medietypen', async () => {
    await lagArrangement()
    expect((await opp('image/jpeg')).status).toBe(200)

    const ned = await fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`, {
      headers: { cookie: GODKJENT },
    })
    expect(ned.status).toBe(200)
    expect(ned.headers.get('content-type')).toBe('image/jpeg')
    expect(new Uint8Array(await ned.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]))
  })

  it('avviser annet enn bilder og lyd, inkludert SVG, og overskriver ikke eksisterende vedlegg', async () => {
    await lagArrangement()
    expect((await opp('text/html')).status).toBe(415)
    expect((await opp('image/svg+xml')).status).toBe(415)
    const ned = await fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`, {
      headers: { cookie: GODKJENT },
    })
    expect(ned.status).toBe(404)

    // Første opplasting lagres; andre opplasting med samme id overskriver ikke.
    const første = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
    const andre = Buffer.from([0x89, 0x50, 0x4e, 0x47, 9, 9, 9, 9])
    expect(
      (
        await fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`, {
          method: 'PUT',
          headers: { cookie: GODKJENT, 'content-type': 'image/png' },
          body: første,
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`, {
          method: 'PUT',
          headers: { cookie: GODKJENT, 'content-type': 'image/png' },
          body: andre,
        })
      ).status,
    ).toBe(200)
    const hentet = await fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`, {
      headers: { cookie: GODKJENT },
    })
    expect(hentet.headers.get('content-security-policy')).toContain('sandbox')
    expect(Buffer.from(await hentet.arrayBuffer())).toEqual(første)
  })

  it('slipper ikke inn uten godkjenning', async () => {
    await lagArrangement()
    const svar = await fetch(`${base}/api/events/${KODE}/vedlegg/${ID}`)
    expect(svar.status).toBe(401)
  })
})

describe('klubbprofilen', () => {
  it('gir profilen fra mappa, eller null uten', async () => {
    expect((await be('GET', '/api/klubbprofil')).body).toEqual({ profil: null, kilde: null, harMappe: false, kanStyre: true })
    const profilmappe = join(mappe, 'klubbprofil')
    mkdirSync(profilmappe)
    writeFileSync(join(profilmappe, 'klubbprofil.json'), JSON.stringify({ kortnavn: 'HOK', farger: ['#c52845'] }))
    const svar = await medOppsett({ klubbprofil: profilmappe }, '/api/klubbprofil')
    expect(svar.body).toEqual({
      profil: { kortnavn: 'HOK', navn: null, farger: ['#c52845'], merke: null, nordpil: null, logoer: [], godkjenningsmerker: [], utskrift: [] },
      kilde: 'mappe',
      harMappe: true,
      kanStyre: true,
    })

    // En profil lagret i appen går foran mappa, til den tas bort.
    const oppsett = { klubbprofil: profilmappe }
    const ny = { kortnavn: 'NY', farger: [], logoer: [], utskrift: [{ navn: 'Trening', lilla: 'blandet', løypefarge: '0.5,1,0,0' }] }
    const lagret = await medOppsett(oppsett, '/api/klubbprofil', { method: 'PUT', body: ny })
    expect(lagret.body).toMatchObject({
      profil: { kortnavn: 'NY', utskrift: [{ navn: 'Trening', lilla: 'blandet', løypefarge: '0.5,1,0,0' }] },
      kilde: 'app',
      harMappe: true,
    })
    expect((await medOppsett(oppsett, '/api/klubbprofil')).body.profil.kortnavn).toBe('NY')
    const tatt = await medOppsett(oppsett, '/api/klubbprofil', { method: 'DELETE' })
    expect(tatt.body).toMatchObject({ profil: { kortnavn: 'HOK' }, kilde: 'mappe' })
  })

  it('avviser en profil der noe ville falt bort', async () => {
    for (const gal of [
      {},
      { kortnavn: 'A', farger: ['rød'] },
      { kortnavn: 'A', utskrift: [{ navn: 'Lik' }, { navn: 'Lik' }] },
      { kortnavn: 'A', merke: { navn: 'm', format: 'png', data: '<x>', forhold: 1 } },
    ]) {
      expect((await be('PUT', '/api/klubbprofil', gal)).status).toBe(400)
    }
    expect((await be('GET', '/api/klubbprofil')).body.profil).toBeNull()
  })
})

describe('klubbens logoer og sponsorene', () => {
  it('lar alle med det felles passordet styre logoene', async () => {
    const lagret = await be('POST', '/api/klubblogoer', { navn: 'Merket', slag: 'klubb', format: 'svg', data: 'PHN2Zz4=', forhold: 1 })
    expect(lagret.status).toBe(201)
    expect(lagret.body.kanStyre).toBe(true)
    expect((await be('GET', '/api/klubblogoer')).body.logoer).toMatchObject([{ navn: 'Merket', slag: 'klubb' }])
  })

  it('gir sponsorene fra arrangørsystemet bare med koblingen på', async () => {
    await lagArrangement()
    expect((await be('GET', `/api/events/${KODE}/sponsorer`)).body).toBeNull()
    const spurt: (string | null)[] = []
    const sponsorer = async (eventId: string | null) => {
      spurt.push(eventId)
      return { sponsorer: [] }
    }
    expect((await medOppsett({ sponsorer }, `/api/events/${KODE}/sponsorer`)).body).toBeNull()
    expect((await medOppsett({ sponsorer, arrangørsystem: true }, `/api/events/${KODE}/sponsorer`)).body).toEqual({
      sponsorer: [],
    })
    expect(spurt).toEqual([EVENT_ID])
    // Uten løp: alle klubbenes.
    expect((await be('GET', '/api/sponsorer')).body).toBeNull()
    expect((await medOppsett({ sponsorer, arrangørsystem: true }, '/api/sponsorer')).body).toEqual({ sponsorer: [] })
    expect(spurt).toEqual([EVENT_ID, null])
  })
})

describe('personvernerklæringen', () => {
  it('er åpen, og sier hvem som er ansvarlig og hvor lenge sporene står', async () => {
    const svar = await fetch(`${base}/personvern`)
    expect(svar.status).toBe(200)
    const side = await svar.text()
    expect(side).toContain('Verten har ikke oppgitt hvem som er behandlingsansvarlig')
    expect(side).toContain('Datatilsynet')

    const egen = await medOppsett(
      {
        instansnavn: 'Heimby-løyper',
        personvern: {
          ansvarlig: 'Heimby OK',
          kontakt: 'styret@heimby.no',
          måter: ['eventor'],
          sporLevetidDager: 30,
          eventorApi: true,
          tjenestenøkkel: true,
        },
      },
      '/personvern',
    )
    expect(egen.body).toContain('som et kartarkiv')
    expect(side).not.toContain('som et kartarkiv')
    expect(egen.body).toContain('Heimby OK er behandlingsansvarlig for opplysningene på Heimby-løyper')
    expect(egen.body).toContain('<a href="mailto:styret@heimby.no">')
    expect(egen.body).toContain('Sporene slettes etter 30 dager')
    expect(egen.body).toContain('Logger du inn med Eventor')
    expect(egen.body).not.toContain('felles passordet')
  })
})

describe('klokkeløp', () => {
  // Portvakta er felles for alle testene, og feilforsøkene fra testene før
  // (feil kode, fullt løp) ville ellers bremset koblingen i de siste.
  beforeEach(() => {
    for (const avsender of ['127.0.0.1', '::ffff:127.0.0.1', '::1', '']) portvakt.glemFeil(avsender)
  })

  async function fraKlokke(
    metode: string,
    sti: string,
    nøkkel?: string,
    kropp?: unknown,
  ): Promise<{ status: number; body: any }> {
    const svar = await fetch(`${base}${sti}`, {
      method: metode,
      headers: {
        ...(nøkkel ? { authorization: `Bearer ${nøkkel}` } : {}),
        ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(kropp !== undefined ? { body: JSON.stringify(kropp) } : {}),
    })
    const tekst = await svar.text()
    return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
  }

  const LØYPE = {
    id: 'A',
    navn: 'A',
    lengde: 2300,
    poster: [
      ['S1', 59.9, 10.7, 's'],
      ['31', 59.901, 10.7, 'p'],
      ['32', 59.902, 10.7, 'p'],
      ['F1', 59.9, 10.7, 'm'],
    ],
  }

  // Offentlig, som testene av resultatsida venter; et nytt løp er ellers
  // privat (se «lager et nytt løp privat»).
  async function lagLøp(felt: { offentlig?: boolean } = { offentlig: true }) {
    await lagArrangement()
    const svar = await be('POST', `/api/events/${KODE}/klokkelop`, {
      ...felt,
      tittel: 'Trening tirsdag',
      radius: 20,
      dager: 7,
      løyper: [LØYPE, { ...LØYPE, id: 'B', navn: 'B' }],
    })
    expect(svar.status).toBe(201)
    expect(svar.body.kode).toMatch(/^\d{6}$/)
    return svar.body as { id: string; kode: string }
  }

  async function løper(kode: string, navn: string): Promise<string> {
    const svar = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: Number(kode), navn })
    expect(svar.status).toBe(200)
    expect(svar.body.lop).toBe(1)
    return svar.body.nokkel
  }

  it('lar mange bruke koden, uten innlogging, og gir løypene uten posisjoner først', async () => {
    const løp = await lagLøp()
    const a = await løper(løp.kode, 'Kari')
    const b = await løper(løp.kode, 'Ola')
    expect(a).not.toBe(b)

    const oversikt = await fraKlokke('GET', '/api/klokke/lop', a)
    expect(oversikt.body).toEqual({ t: 'Trening tirsdag', i: 'serveren', o: 1, r: 20, h: 1, l: [['A', 2, 2300], ['B', 2, 2300]] })
    const løype = await fraKlokke('GET', '/api/klokke/lop/1', a)
    expect(løype.body.n).toBe('B')
    expect(løype.body.p).toHaveLength(4)
    expect((await fraKlokke('GET', '/api/klokke/lop/7', a)).status).toBe(404)
  })

  it('gir kartflisene til arrangementet i oversikten og til løperne', async () => {
    const løp = await lagLøp()
    const flis = lagPng(2, 1, new Uint8Array(8).fill(255)).toString('base64')
    const g = [59.9, 10.7, 100, 1, 2, 200, 3, 4]
    await be('PUT', `/api/events/${KODE}/klokke/kart/fliser`, { fv: 'f1', fliser: { '0_0': flis }, antall: 1 })
    await be('PUT', `/api/events/${KODE}/klokke/kart`, {
      kart: { v: 'v1', r: 280, mpp: 1.25, g, fv: 'f1', fl: 128 },
      bilder: {},
    })
    const a = await løper(løp.kode, 'Kari')
    const oversikt = await fraKlokke('GET', '/api/klokke/lop', a)
    expect(oversikt.body.k).toEqual({ fv: 'f1', fl: 128, g })
    const svar = await fraKlokke('GET', '/api/klokke/lop/flis/f1/0_0/0/128?lop=1', a)
    expect(svar.body).toEqual({ w: 2, h: 1, f: 0, r: ['_1'] })
    expect((await fraKlokke('GET', '/api/klokke/lop/flis/f1/0_0/0/128')).status).toBe(401)
  })

  it('tar imot høyst MAKS_KLOKKER_PER_LØP klokker i et løp, men lar dem som er med, melde videre', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const melding = (n: number) => ({ n, l: 0, st: 1_800_000_000, t: [120, -1, -1], m: [], f: false })
    for (let n = 1; n <= MAKS_KLOKKER_PER_LØP; n++) {
      expect((await fraKlokke('POST', '/api/klokke/lop', kari, melding(n))).status).toBe(200)
    }
    const fullt = await fraKlokke('POST', '/api/klokke/lop', kari, melding(MAKS_KLOKKER_PER_LØP + 1))
    expect(fullt.status).toBe(409)
    expect((await fraKlokke('POST', '/api/klokke/lop', kari, { ...melding(3), f: true })).status).toBe(200)
    const ny = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: løp.kode, navn: 'Ola' })
    expect(ny.status).toBe(409)
  })

  it('fører tidene, og gir plassen i løypa etter målgang', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const ola = await løper(løp.kode, 'Ola')

    const underveis = await fraKlokke('POST', '/api/klokke/lop', kari, {
      n: 1, l: 0, st: 1_800_000_000, t: [120, -1, -1], m: [], f: false,
    })
    expect(underveis.body).toEqual({ ok: 1 })

    await fraKlokke('POST', '/api/klokke/lop', kari, {
      n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true,
    })
    const olas = await fraKlokke('POST', '/api/klokke/lop', ola, {
      n: 1, l: 0, st: 1_800_000_100, t: [100, 330, 400], m: [1], h: [2], f: true,
    })
    expect(olas.body).toEqual({ ok: 1, pl: 2, av: 2, bak: 40 })
    expect(await (await fetch(`${base}/lop/${løp.kode}`)).text()).toContain('†')

    const liste = await be('GET', `/api/events/${KODE}/klokkelop`)
    expect(liste.body).toHaveLength(1)
    expect(liste.body[0].resultater.map((r: any) => r.navn).sort()).toEqual(['Kari', 'Ola'])
  })

  it('gir klokka strekktidene, hvor langt bak og plassen per strekk', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const ola = await løper(løp.kode, 'Ola')
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
    await fraKlokke('POST', '/api/klokke/lop', ola, { n: 1, l: 0, st: 1_800_000_100, t: [100, 330, 400], m: [1], f: true })
    const svar = await fraKlokke('GET', '/api/klokke/lop/strekk/1', kari)
    expect(svar.body).toEqual({ t: [120, 300, 360], b: [20, 0, 0], p: [2, 1, 1], s: 0, pl: 1, av: 2, bak: 0 })
    expect((await fraKlokke('GET', '/api/klokke/lop/strekk/2', kari)).status).toBe(404)
    expect((await fraKlokke('GET', '/api/klokke/lop/strekk/1', 'feil')).status).toBe(401)
  })

  it('fletter bitene av sporet fra klokka inn i sporet til resultatet', async () => {
    const { kodKlokkebit, pakkUt, fraBase64 } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const t = 1_800_000_000_000
    const første = [
      [59.9, 10.7, t],
      [59.900045, 10.700012, t + 1000],
      [59.90009, 10.700031, t + 2000],
    ] as [number, number, number][]
    const andre = [
      [59.900131, 10.700049, t + 3000],
      [59.90018, 10.700064, t + 4000],
    ] as [number, number, number][]

    // Den andre biten først, og den første to ganger: de flettes på tid.
    expect((await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, andre))).body).toEqual({ ok: 1 })
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, første))
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, første))
    expect((await fraKlokke('POST', '/api/klokke/lop/spor', kari, { n: 1, t: 1, a: 0, o: 0, d: '!' })).status).toBe(400)
    expect((await fraKlokke('POST', '/api/klokke/lop/spor', 'feil', kodKlokkebit(1, første))).status).toBe(401)

    const liste = await be('GET', `/api/events/${KODE}/lopsspor`)
    expect(liste.body).toHaveLength(1)
    expect(liste.body[0]).toMatchObject({ navn: 'Kari', kilde: 'klokke', antall: 5, start: t, slutt: t + 4000 })
    expect(liste.body[0].resultat).toMatch(/-1$/)
    const punkter = await be('GET', `/api/events/${KODE}/lopsspor/${liste.body[0].id}`)
    expect(pakkUt(fraBase64(punkter.body.punkter))).toEqual([...første, ...andre])

    // Uten fil bak gir nedlastingen en GPX av punktene.
    const fil = await fetch(`${base}/api/events/${KODE}/lopsspor/${liste.body[0].id}/fil`, {
      headers: { cookie: GODKJENT },
    })
    expect(await fil.text()).toContain('<trkpt lat="59.9001800" lon="10.7000640">')

    // Sporet går med løpet.
    await be('DELETE', `/api/events/${KODE}/klokkelop/${løp.id}`)
    expect((await be('GET', `/api/events/${KODE}/lopsspor`)).body).toEqual([])
  })

  it('finner postene klokka ikke stemplet, i sporet, og merker dem', async () => {
    const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const t = 1_800_000_000
    // Et punkt i sekundet gjennom postene, 25 m øst for den første.
    const [, p1, p2, m] = LØYPE.poster as [string, number, number, string][]
    const steder: [number, number][] = [
      [LØYPE.poster[0][1] as number, LØYPE.poster[0][2] as number],
      [p1[1], p1[2] + 25 / (111_195 * Math.cos((p1[1] * Math.PI) / 180))],
      [p2[1], p2[2]],
      [m[1], m[2]],
    ]
    const punkter = steder.slice(1).flatMap((til, i) =>
      Array.from({ length: 100 }, (_, k): [number, number, number] => {
        const s = (k + 1) / 100
        const fra = steder[i]
        return [fra[0] + (til[0] - fra[0]) * s, fra[1] + (til[1] - fra[1]) * s, (t + i * 100 + k + 1) * 1000]
      }),
    )
    // Klokka ventet på den første posten til målet kom.
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: t, t: [-1, -1, 300], m: [], h: [0], f: true })
    const før = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater[0]
    expect(før.tider).toEqual([null, null, 300])

    // I to biter: det regnes om når den andre kommer.
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, punkter.slice(0, 150)))
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, punkter.slice(150)))
    const etter = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater[0]
    expect(etter.fraSpor).toEqual([0, 1])
    expect(etter.tider[0]).toBeGreaterThan(90)
    expect(etter.tider[0]).toBeLessThan(110)
    expect(etter.tider[1]).toBeGreaterThan(190)
    expect(etter.tider[2]).toBe(300)
    // Hjelpen klokka førte på posten den ventet på, kan ha gjeldt alle strekkene.
    expect(etter.hjelp).toEqual([0, 1, 2])
    expect(await (await fetch(`${base}/lop/${løp.kode}`)).text()).toContain('Funnet i sporet')
    expect((await fraKlokke('GET', '/api/klokke/lop/strekk/1', kari)).body).toMatchObject({ t: etter.tider, pl: 1 })

    // Sender klokka det samme på nytt, eller får løperen nytt navn, står det.
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: t, t: [-1, -1, 300], m: [], h: [0], f: true })
    const [spor] = (await be('GET', `/api/events/${KODE}/lopsspor`)).body
    await be('PUT', `/api/events/${KODE}/lopsspor/${spor.id}/navn`, { navn: 'Kari Nordmann' })
    const sist = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater[0]
    expect(sist).toMatchObject({ navn: 'Kari Nordmann', tider: etter.tider, fraSpor: [0, 1] })
  })

  it('tar nye plasser for postene inn i løpet, og leser sporene om igjen', async () => {
    const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const sti = `/api/events/${KODE}/klokkelop/${løp.id}`
    const kari = await løper(løp.kode, 'Kari')
    const t = 1_800_000_000
    // Post 31 henger 55 m øst for der den sto i løpet. Kari var ved den.
    const riktig: [string, number, number, string] = ['31', 59.901, 10.701, 'p']
    const steder = [LØYPE.poster[0], riktig, LØYPE.poster[2], LØYPE.poster[3]] as [string, number, number, string][]
    const punkter = steder.slice(1).flatMap((til, i) =>
      Array.from({ length: 100 }, (_, k): [number, number, number] => {
        const s = (k + 1) / 100
        const fra = steder[i]
        return [fra[1] + (til[1] - fra[1]) * s, fra[2] + (til[2] - fra[2]) * s, (t + i * 100 + k + 1) * 1000]
      }),
    )
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: t, t: [-1, -1, 300], m: [], f: true })
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, punkter))
    const tidene = async () => (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater.map((r: any) => r.tider)
    expect((await tidene())[0]).toContain(null)

    expect((await be('PATCH', sti, { løyper: 'alle' })).status).toBe(400)
    expect((await be('PATCH', sti, { løyper: [{ id: 'A' }] })).status).toBe(400)
    // En løype med andre poster enn løpet har, tas ikke inn.
    const kortere = await be('PATCH', sti, { løyper: [{ ...LØYPE, poster: LØYPE.poster.slice(0, 3) }] })
    expect(kortere.body.løyper[0].poster).toHaveLength(4)

    const svar = await be('PATCH', sti, { løyper: [{ ...LØYPE, poster: [LØYPE.poster[0], riktig, ...LØYPE.poster.slice(2)] }] })
    expect(svar.status).toBe(200)
    expect(svar.body.kode).toBe(løp.kode)
    expect(svar.body.løyper.map((l: any) => l.poster[1])).toEqual([riktig, LØYPE.poster[1]])
    const [tider] = await tidene()
    expect(tider.every((x: number | null) => x !== null)).toBe(true)
    expect(tider[2]).toBe(300)
    // Klokka som velger løypa nå, får den nye plassen.
    expect((await fraKlokke('GET', '/api/klokke/lop/0', kari)).body.p[1]).toEqual(riktig)
  })

  it('endrer navnet, radiusen, hjelpen og når koden går ut', async () => {
    const løp = await lagLøp()
    const sti = `/api/events/${KODE}/klokkelop/${løp.id}`
    const kari = await løper(løp.kode, 'Kari')
    const før = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0]
    const ugyldige = [{}, { tittel: ' ' }, { radius: 'stor' }, { hjelp: 'ja' }, { utløper: Date.now() + 90 * 86_400_000 }]
    for (const kropp of ugyldige) expect((await be('PATCH', sti, kropp)).status).toBe(400)
    // Ett ugyldig felt, og ingenting er endret.
    expect((await be('PATCH', sti, { tittel: 'Nytt', opplasting: 'ingen' })).status).toBe(400)
    expect((await be('GET', `/api/events/${KODE}/klokkelop`)).body[0]).toEqual(før)

    const svar = await be('PATCH', sti, { tittel: 'Nattløp', radius: 15, hjelp: false })
    expect(svar.body).toMatchObject({ tittel: 'Nattløp', radius: 15, hjelp: false, kode: løp.kode, utløper: før.utløper })
    expect((await fraKlokke('GET', '/api/klokke/lop', kari)).body).toMatchObject({ t: 'Nattløp', r: 15, h: 0 })

    // Stengt: ingen nye, men den som er ute, får sendt tidene. Så åpnet igjen med den samme koden.
    await be('PATCH', sti, { utløper: Date.now() - 1000 })
    expect((await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: Number(løp.kode), navn: 'Ola' })).status).not.toBe(200)
    expect((await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [1, 2, 3], m: [], f: true })).body.ok).toBe(1)
    await be('PATCH', sti, { utløper: Date.now() + 86_400_000 })
    await løper(løp.kode, 'Ola')
  })

  it('leser sporene om igjen med en ny radius', async () => {
    const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const sti = `/api/events/${KODE}/klokkelop/${løp.id}`
    const kari = await løper(løp.kode, 'Kari')
    const t = 1_800_000_000
    // Kari snur omtrent 45 m foran post 32: for langt unna med 20 m, men ikke med 40.
    const spor = Array.from({ length: 300 }, (_, k): [number, number, number] => [59.9 + (k < 150 ? k : 300 - k) * (0.0016 / 150), 10.7, (t + k + 1) * 1000])
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: t, t: [94, -1, 300], m: [], f: true })
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, spor))
    const tidene = async () => (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater[0].tider
    // Klokka sa 94, i det den kom innenfor radiusen. Sporet var nærmest like etter.
    expect(await tidene()).toEqual([95, null, 300])
    await be('PATCH', sti, { radius: 40 })
    const [første, andre, mål] = await tidene()
    expect([første, mål]).toEqual([95, 300])
    expect(andre).toBeGreaterThan(130)
    expect(andre).toBeLessThan(170)
    await be('PATCH', sti, { radius: 20 })
    expect(await tidene()).toEqual([95, null, 300])
  })

  describe('verten retter resultatene', () => {
    const B = { ...LØYPE, id: 'B', navn: 'B', klasser: ['D21', 'H21'], poster: [LØYPE.poster[0], LØYPE.poster[2], LØYPE.poster[3]] }
    async function medResultat(tider: number[]) {
      await lagArrangement()
      const løp = (await be('POST', `/api/events/${KODE}/klokkelop`, { tittel: 'T', radius: 20, dager: 7, løyper: [LØYPE, B], offentlig: true })).body
      const nøkkel = await løper(løp.kode, 'Løper')
      const melding = (t: number[], f = true) => ({ n: 1, l: 0, st: 1_800_000_000, t, m: [], f })
      await fraKlokke('POST', '/api/klokke/lop', nøkkel, melding(tider))
      const [r] = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater
      const sti = `/api/events/${KODE}/klokkelop/${løp.id}/resultater/${r.id}`
      return { løp, nøkkel, melding, sti, r }
    }
    const første = (svar: { body: any }) => svar.body.resultater[0]

    it('godkjenner en post og setter navnet, og det står når klokka sender på nytt', async () => {
      const { løp, nøkkel, melding, sti } = await medResultat([120, -1, 360])
      expect((await be('PATCH', sti, {})).status).toBe(400)
      expect((await be('PATCH', `${sti}x`, { navn: 'Kari' })).status).toBe(404)
      const svar = await be('PATCH', sti, { navn: 'Kari Nordmann', tider: [120, null, 360], godkjent: [1] })
      expect(første(svar)).toMatchObject({ navn: 'Kari Nordmann', tider: [120, null, 360], godkjent: [1], rettelse: true })
      const side = await (await fetch(`${base}/lop/${løp.kode}`)).text()
      expect(side).toContain('Godkjent av arrangøren, uten tid')
      expect(side).toContain('1 i mål')

      const igjen = await fraKlokke('POST', '/api/klokke/lop', nøkkel, melding([120, -1, 360]))
      expect(igjen.body).toMatchObject({ pl: 1, av: 1 })
      const nå = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater[0]
      expect(nå).toMatchObject({ navn: 'Kari Nordmann', godkjent: [1] })
      const uten = første(await be('PATCH', sti, { nullstill: true }))
      expect(uten).toMatchObject({ navn: 'Kari Nordmann', tider: [120, null, 360] })
      expect(uten.godkjent).toBeUndefined()
    })

    it('fører resultatet i en annen løype og klasse', async () => {
      const { sti, nøkkel } = await medResultat([120, 240, 360])
      expect((await be('PATCH', sti, { løype: 'X' })).status).toBe(400)
      expect((await be('PATCH', sti, { klasse: 'H21' })).status).toBe(400)
      const ny = første(await be('PATCH', sti, { løype: 'B', klasse: 'H21' }))
      expect(ny).toMatchObject({ løype: 'B', klasse: 'H21', tider: [240, 360], valgtLøype: 'A' })
      // Klokka har postene i den gamle løypa, og viser sine egne strekktider.
      expect((await fraKlokke('GET', '/api/klokke/lop/strekk/1', nøkkel)).status).toBe(404)
      // Tilbake igjen er alt som klokka sendte det.
      const gammel = første(await be('PATCH', sti, { løype: 'A' }))
      expect(gammel).toMatchObject({ løype: 'A', tider: [120, 240, 360] })
      expect(gammel.valgtLøype).toBeUndefined()
    })

    it('leser sporet for den nye løypa', async () => {
      const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
      const { sti, nøkkel } = await medResultat([-1, -1, 300])
      const t = 1_800_000_000
      // Fra start nord til 32 (59.902) og tilbake til mål.
      const spor = Array.from({ length: 300 }, (_, k): [number, number, number] => [59.9 + (k < 150 ? k : 300 - k) * (0.002 / 150), 10.7, (t + k + 1) * 1000])
      await fraKlokke('POST', '/api/klokke/lop/spor', nøkkel, kodKlokkebit(1, spor))
      const ny = første(await be('PATCH', sti, { løype: 'B' }))
      expect(ny.tider[0]).toBeGreaterThan(140)
      expect(ny.tider[0]).toBeLessThan(160)
      expect(ny).toMatchObject({ løype: 'B', fraSpor: [0] })
    })

    it('regner tidene fra en fil om for den nye løypa, og skriver ikke rettelsene inn i dem', async () => {
      const { løp } = await medResultat([120, 240, 360])
      const t0 = Date.UTC(2026, 11, 1, 10)
      await fetch(`${base}/api/lop/${løp.kode}/spor?l=0&navn=Per&filnavn=per.gpx`, {
        method: 'POST',
        body: gpxGjennomLøypa(t0),
        headers: { cookie: GODKJENT },
      })
      const per = async () => (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater.find((r: any) => r.navn === 'Per')
      const før = await per()
      const sti = `/api/events/${KODE}/klokkelop/${løp.id}/resultater/${før.id}`
      await be('PATCH', sti, { tider: [før.tider[0] + 7, før.tider[1], før.tider[2]] })
      expect(await per()).toMatchObject({ rettet: [0] })
      // Postene leses om igjen: rettelsen ligger fortsatt utenpå, og kan tas bort.
      await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { løyper: [LØYPE] })
      expect((await per()).tider[0]).toBe(før.tider[0] + 7)
      await be('PATCH', sti, { nullstill: true })
      expect((await per()).tider).toEqual(før.tider)
      await be('PATCH', sti, { løype: 'B' })
      expect(await per()).toMatchObject({ løype: 'B', tider: [før.tider[1], før.tider[2]], start: før.start })
    })

    it('sletter et resultat for godt, også når klokka har mer å sende', async () => {
      const { sti, nøkkel, melding } = await medResultat([120, -1, -1])
      expect((await be('DELETE', sti)).body.resultater).toEqual([])
      expect((await fraKlokke('POST', '/api/klokke/lop', nøkkel, melding([120, 240, 360]))).body).toEqual({ ok: 1 })
      const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
      await fraKlokke('POST', '/api/klokke/lop/spor', nøkkel, kodKlokkebit(1, [[59.9, 10.7, 1_800_000_000_000], [59.9001, 10.7, 1_800_000_001_000]]))
      expect((await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater).toEqual([])
      expect((await be('GET', `/api/events/${KODE}/lopsspor`)).body).toEqual([])
      expect((await be('DELETE', sti)).status).toBe(404)
      // Et nytt forsøk på den samme klokka er et nytt resultat.
      await fraKlokke('POST', '/api/klokke/lop', nøkkel, { ...melding([100, 200, 300]), n: 2 })
      expect((await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater).toHaveLength(1)
    })
  })

  it('oppdaterer resultatsida uten å laste den på nytt, også for den som er logget inn', async () => {
    const løp = await lagLøp()
    for (const hode of [{}, { cookie: GODKJENT }] as Record<string, string>[]) {
      const side = await (await fetch(`${base}/lop/${løp.kode}`, { headers: hode })).text()
      expect(side).toContain('<div id="resultater">')
      expect(side).toContain('setInterval(oppdater, 30000)')
      expect(side).not.toContain('http-equiv="refresh"')
    }
  })

  describe('gaflede løyper', () => {
    const gafling = (kode: string, øst: number) => ({
      id: `3_${kode}`,
      navn: `Stafett ${kode}`,
      lengde: 2300,
      gafling: { løype: '3', navn: 'Stafett', kode },
      poster: [LØYPE.poster[0], [kode === 'A' ? '41' : '42', 59.901, 10.7 + øst, 'p'], LØYPE.poster[2], LØYPE.poster[3]],
    })
    async function lagGaflet() {
      await lagArrangement()
      const svar = await be('POST', `/api/events/${KODE}/klokkelop`, {
        tittel: 'Stafett',
        radius: 20,
        dager: 7,
        løyper: [LØYPE, gafling('A', -0.001), gafling('B', 0.001)],
        offentlig: true,
      })
      expect(svar.status).toBe(201)
      return svar.body as { id: string; kode: string }
    }
    const resultatene = async () => (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater as any[]

    it('gir klokka hver gafling som en løype, og den tildelte først', async () => {
      const løp = await lagGaflet()
      const sti = `/api/events/${KODE}/klokkelop/${løp.id}`
      expect((await be('PATCH', sti, { tildeling: 'alle' })).status).toBe(400)
      const tildelt = await be('PATCH', sti, { tildeling: [{ navn: 'Kari Nordmann', løype: '3_B' }] })
      expect(tildelt.body.tildeling).toEqual([{ navn: 'Kari Nordmann', løype: '3_B' }])

      const ola = await løper(løp.kode, 'Ola')
      expect((await fraKlokke('GET', '/api/klokke/lop', ola)).body.l.map((l: any) => l[0])).toEqual(['A', 'Stafett A', 'Stafett B'])

      const kari = await løper(løp.kode, 'kari nordmann')
      expect((await fraKlokke('GET', '/api/klokke/lop', kari)).body.l.map((l: any) => l[0])).toEqual(['Din: Stafett B', 'A', 'Stafett A'])
      // Tas tildelingen bort etterpå, er løype 0 på klokka til Kari fortsatt den samme.
      await be('PATCH', sti, { tildeling: [] })
      expect((await fraKlokke('GET', '/api/klokke/lop/0', kari)).body.p[1][0]).toBe('42')
      await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
      const olas = await fraKlokke('POST', '/api/klokke/lop', ola, { n: 1, l: 1, st: 1_800_000_000, t: [110, 310, 380], m: [], f: true })
      // Gaflingene er samme klasse.
      expect(olas.body).toEqual({ ok: 1, pl: 2, av: 2, bak: 20 })
      expect((await fraKlokke('GET', '/api/klokke/lop/strekk/1', ola)).body).toMatchObject({ p: [1, 1, 2], pl: 2, av: 2 })
      const [k] = (await resultatene()).filter((r) => r.navn === 'kari nordmann')
      expect(k).toMatchObject({ løype: '3_B', løypenavn: 'Stafett B', gafling: { løype: '3', kode: 'B' } })

      const side = await (await fetch(`${base}/lop/${løp.kode}`)).text()
      expect(side).toContain('2 gaflinger')
      expect(side).toContain('Løypa er gaflet')
      expect(side.match(/<section id="g/g)).toHaveLength(2)
      // Arkivet og innloggingen til sporene har løypa én gang.
      const arkiv = await (await fetch(`${base}/lop`, { headers: { cookie: GODKJENT } })).text()
      expect(arkiv.match(/<h3>[^<]*<\/h3>/g)).toEqual(['<h3>Stafett</h3>'])
      expect(arkiv).toContain('kari nordmann')
    })

    it('finner gaflingen til et spor som lastes opp, og finner og sletter tildelingen (personvern)', async () => {
      const løp = await lagGaflet()
      const t0 = Date.UTC(2026, 11, 1, 10)
      const steder = gafling('B', 0.001).poster as [string, number, number, string][]
      const punkter = steder.slice(1).flatMap((til, i) =>
        Array.from({ length: 60 }, (_, k) => {
          const s = (k + 1) / 60
          const fra = steder[i]
          return `<trkpt lat="${fra[1] + (til[1] - fra[1]) * s}" lon="${fra[2] + (til[2] - fra[2]) * s}"><time>${new Date(t0 + (i * 60 + k) * 1000).toISOString()}</time></trkpt>`
        }),
      )
      const gpx = `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>${punkter.join('')}</trkseg></trk></gpx>`
      const svar = await fetch(`${base}/api/lop/${løp.kode}/spor?l=1&navn=Per&filnavn=per.gpx`, {
        method: 'POST',
        body: gpx,
        headers: { cookie: GODKJENT },
      })
      const { resultat } = (await svar.json()) as any
      expect(resultat).toMatchObject({ løype: '3_B', gafling: { kode: 'B' } })
      // Fører verten det i en annen gafling, står den når sporene leses om igjen.
      const sti = `/api/events/${KODE}/klokkelop/${løp.id}`
      await be('PATCH', `${sti}/resultater/${resultat.id}`, { løype: '3_A' })
      await be('PATCH', sti, { radius: 25 })
      expect((await resultatene())[0]).toMatchObject({ løype: '3_A', gafling: { kode: 'A' } })
      await be('PATCH', `${sti}/resultater/${resultat.id}`, { løype: '3_B' })
      await be('PATCH', sti, { radius: 20 })
      expect((await resultatene())[0]).toMatchObject({ løype: '3_B', tider: resultat.tider })
      const [spor] = (await be('GET', `/api/events/${KODE}/lopsspor`)).body
      expect(spor.passeringer).toMatchObject({ løype: '3', gafling: 'B' })

      await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { tildeling: [{ navn: 'Kari Nordmann', løype: '3_B' }] })
      const { treff } = (await be('GET', '/api/personvern/sok?q=kari')).body
      expect(treff).toMatchObject([{ slag: 'tildeling', løpId: løp.id, navn: 'Kari Nordmann' }])
      const utvalg = { tildelinger: [{ løpId: løp.id, navn: 'Kari Nordmann' }] }
      expect((await be('POST', '/api/personvern/utdrag', utvalg)).body.tildelinger).toMatchObject([{ løype: 'Stafett B' }])
      expect((await be('POST', '/api/personvern/slett', utvalg)).body).toEqual({ resultater: 0, spor: 0, tildelinger: 1, løpere: 0 })
      expect((await be('GET', '/api/personvern/sok?q=kari')).body.treff).toEqual([])
    })
  })

  it('tar vare på klubben og person-id-en i Eventor fra klokka, og viser klubben', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    await fraKlokke('POST', '/api/klokke/lop', kari, {
      n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true, klubb: 'Heimby OK', eid: '4711',
    })
    const [resultat] = (await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].resultater
    expect(resultat).toMatchObject({ navn: 'Kari', klubb: 'Heimby OK', eventorPerson: '4711' })
    expect(await (await fetch(`${base}/lop/${løp.kode}`)).text()).toContain('<small class="under">Heimby OK')
  })

  it('skjuler et spor for alle og tar det fram igjen', async () => {
    const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const t = 1_800_000_000_000
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
    await fraKlokke(
      'POST',
      '/api/klokke/lop/spor',
      kari,
      kodKlokkebit(1, [
        [59.9, 10.7, t],
        [59.900045, 10.700012, t + 1000],
      ] as [number, number, number][]),
    )
    const [spor] = (await be('GET', `/api/events/${KODE}/lopsspor`)).body
    expect(spor.skjult).toBeUndefined()
    expect((await be('PUT', `/api/events/${KODE}/lopsspor/${spor.id}/skjult`, {})).status).toBe(400)
    const svar = await be('PUT', `/api/events/${KODE}/lopsspor/${spor.id}/skjult`, { skjult: true })
    expect(svar.status).toBe(200)
    expect(svar.body.skjult).toBe(true)
    expect((await be('GET', `/api/events/${KODE}/lopsspor`)).body[0].skjult).toBe(true)
    await be('PUT', `/api/events/${KODE}/lopsspor/${spor.id}/skjult`, { skjult: false })
    expect((await be('GET', `/api/events/${KODE}/lopsspor`)).body[0].skjult).toBeUndefined()
  })

  it('gir løperen bak et spor nytt navn, også i resultatet, og klokka skriver ikke over det', async () => {
    const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Løper')
    const t = 1_800_000_000_000
    const bit = (fra: number) =>
      kodKlokkebit(1, [
        [59.9, 10.7, t + fra],
        [59.900045, 10.700012, t + fra + 1000],
      ] as [number, number, number][])
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, bit(0))
    const [spor] = (await be('GET', `/api/events/${KODE}/lopsspor`)).body

    expect((await be('PUT', `/api/events/${KODE}/lopsspor/${spor.id}/navn`, { navn: '  ' })).status).toBe(400)
    expect((await be('PUT', `/api/events/${KODE}/lopsspor/${'a'.repeat(spor.id.length)}/navn`, { navn: 'Kari' })).status).toBe(404)
    const svar = await be('PUT', `/api/events/${KODE}/lopsspor/${spor.id}/navn`, { navn: ' Kari Nordmann ' })
    expect(svar.status).toBe(200)
    expect(svar.body.navn).toBe('Kari Nordmann')

    // Klokka sender mer etterpå, med sitt eget navn.
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, bit(2000))
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
    const etter = (await be('GET', `/api/events/${KODE}/lopsspor`)).body
    expect(etter[0]).toMatchObject({ navn: 'Kari Nordmann', antall: 4 })
    const [lagret] = (await be('GET', `/api/events/${KODE}/klokkelop`)).body
    expect(lagret.resultater.map((r: any) => r.navn)).toEqual(['Kari Nordmann'])
  })

  /** En GPX fra start, nord forbi 31 og 32, og tilbake til mål. */
  function gpxGjennomLøypa(t0: number): string {
    const steder: number[] = []
    for (let i = -3; i <= 25; i++) steder.push(59.9 + i * 0.0001)
    for (let i = 24; i >= -2; i--) steder.push(59.9 + i * 0.0001)
    const punkter = steder
      .map((lat, i) => `<trkpt lat="${lat.toFixed(6)}" lon="10.700000"><time>${new Date(t0 + i * 5000).toISOString()}</time></trkpt>`)
      .join('')
    return `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>${punkter}</trkseg></trk></gpx>`
  }

  it('tar imot spor på resultatsida og gir tider regnet av sporet', async () => {
    const løp = await lagLøp()
    const t0 = Date.UTC(2026, 11, 1, 10)
    const last = (q: string, kropp: string, cookie: string | null = GODKJENT) =>
      fetch(`${base}/api/lop/${løp.kode}/spor?${q}`, {
        method: 'POST',
        body: kropp,
        ...(cookie ? { headers: { cookie } } : {}),
      })

    // Opplasting krever innlogging.
    expect((await last('l=1&navn=Per&filnavn=per.gpx', gpxGjennomLøypa(t0), null)).status).toBe(401)
    expect(await (await fetch(`${base}/lop/${løp.kode}`)).text()).toContain('Logg inn</a> for å laste opp')

    const svar = await last('l=1&navn=Per&filnavn=per.gpx', gpxGjennomLøypa(t0))
    expect(svar.status).toBe(200)
    const { resultat } = (await svar.json()) as { resultat: any }
    expect(resultat).toMatchObject({ navn: 'Per', løype: 'B', kilde: 'fil', ferdig: true, manuelle: [] })
    expect(resultat.tider.every((t: number | null) => t !== null)).toBe(true)
    // Punktene står 11 m fra hverandre. Det siste innenfor 20 m av starten
    // er det femte, 11 m nord for den: 4 × 5 s inn i sporet.
    expect(resultat.start).toBe(Math.round((t0 + 4 * 5000) / 1000))

    const side = await (await fetch(`${base}/lop/${løp.kode}`, { headers: { cookie: GODKJENT } })).text()
    expect(side).toContain('class="fil"')
    expect(side).toContain('Last opp')
    expect(side).toContain('<option value="Per">')

    // Arkivet: alle løpene for den som er logget inn, bare koden for andre.
    const arkiv = await (await fetch(`${base}/lop`, { headers: { cookie: GODKJENT } })).text()
    expect(arkiv).toContain('Løpene i klubben')
    expect(arkiv).toContain(`href="/lop/${løp.kode}"`)
    expect(arkiv).toContain('1 løper')
    // Åpent for alle når kartet og sporene er det; uten innlogging med lenka til den.
    await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra: Date.now() - 1000 })
    const utenfor = await (await fetch(`${base}/lop`)).text()
    expect(utenfor).toContain(`/lop/${løp.kode}`)
    expect(utenfor).toContain('Logg inn</a> for å laste opp spor')

    // Sporet er knyttet til resultatet og kortet til løpet.
    const spor = (await be('GET', `/api/events/${KODE}/lopsspor`)).body
    expect(spor).toHaveLength(1)
    expect(spor[0]).toMatchObject({ navn: 'Per', kilde: 'fil', løp: løp.id, resultat: resultat.id })
    // Med passeringene ved postene, til strekkanalysen.
    expect(spor[0].passeringer).toEqual({
      løype: 'B',
      løypenavn: 'B',
      koder: ['31', '32', 'Mål'],
      tider: [resultat.start * 1000, ...resultat.tider.map((t: number) => (resultat.start + t) * 1000)],
    })

    expect((await last('l=0&navn=Per&filnavn=per.txt', 'x')).status).toBe(415)
    expect((await last('l=9&navn=Per&filnavn=per.gpx', gpxGjennomLøypa(t0))).status).toBe(400)
    expect((await last('l=0&filnavn=per.gpx', gpxGjennomLøypa(t0))).status).toBe(400)
    // Et spor et helt annet sted.
    const borte = gpxGjennomLøypa(t0).replaceAll('lon="10.700000"', 'lon="11.700000"')
    expect((await last('l=0&navn=Per&filnavn=per.gpx', borte)).status).toBe(422)
  })

  it('viser ikke koden til et offentlig løp i arkivet uten innlogging før kartet er åpent', async () => {
    // Koden gir postene til hvem som helst med en klokke.
    const løp = await lagLøp()
    const arkiv = async (sti = '/lop', cookie?: string) =>
      (await fetch(`${base}${sti}`, { headers: cookie ? { cookie } : {} })).text()
    const sett = (visningFra: number | null) =>
      be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra })

    // Uten et tidspunkt åpner kartet når koden går ut.
    for (const visningFra of [null, Date.now() + 60_000]) {
      await sett(visningFra)
      const side = await arkiv()
      expect(side).not.toContain(løp.kode)
      expect(side).not.toContain('Trening tirsdag')
      // Den som er logget inn, ser det, men ikke som publikum.
      expect(await arkiv('/lop', GODKJENT)).toContain(`href="/lop/${løp.kode}"`)
      expect(await arkiv('/lop?publikum', GODKJENT)).not.toContain(løp.kode)
      // Den som har fått koden, når resultatsida som før.
      expect(await arkiv(`/lop/${løp.kode}`)).toContain('Trening tirsdag')
    }

    await sett(Date.now() - 1000)
    expect(await arkiv()).toContain(`href="/lop/${løp.kode}"`)
  })

  it('lar verten holde resultatene og sporene for innloggede', async () => {
    const løp = await lagLøp()
    await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra: Date.now() - 1000 })
    expect(await (await fetch(`${base}/lop`)).text()).toContain(`/lop/${løp.kode}`)
    const svar = await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { offentlig: false })
    expect(svar.body.offentlig).toBe(false)
    expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { offentlig: 'ja' })).status).toBe(400)

    // Ikke i arkivet, og resultatsida ber om innlogging.
    expect(await (await fetch(`${base}/lop`)).text()).not.toContain(`/lop/${løp.kode}`)
    const side = await (await fetch(`${base}/lop/${løp.kode}`)).text()
    expect(side).toContain('bare for dem som er logget inn')
    expect(side).not.toContain('<table')
    expect((await fetch(`${base}/api/lop/${løp.kode}/visning`, { method: 'POST' })).status).toBe(403)

    // Den som er logget inn, ser alt som før.
    const inne = { headers: { cookie: GODKJENT } }
    expect(await (await fetch(`${base}/lop`, inne)).text()).toContain(`/lop/${løp.kode}`)
    expect(await (await fetch(`${base}/lop/${løp.kode}`, inne)).text()).toContain('Se sporene')
    const se = await fetch(`${base}/api/lop/${løp.kode}/visning`, { method: 'POST', ...inne })
    expect(se.status).toBe(200)
    const { nøkkel } = (await se.json()) as { nøkkel: string }
    // Nøkkelen alene slipper ikke inn.
    expect((await fetch(`${base}/api/events/${nøkkel}/lopsspor`)).status).toBe(403)
    expect((await fetch(`${base}/api/events/${nøkkel}/lopsspor`, inne)).status).toBe(200)
  })

  it('lar verten velge hvem som kan laste opp spor', async () => {
    const løp = await lagLøp()
    const t0 = Date.UTC(2026, 11, 1, 10)
    // En egen ruter med Eventor, der «kari» fra en annen klubb finnes.
    const egen = byggRuter(store, portvakt, {
      eventorperson: async (brukernavn, passord) =>
        brukernavn === 'kari' && passord === 'hemmelig' ? { personId: '7', navn: 'Kari Annen' } : null,
    })
    const tjener = createServer((req, res) => {
      void (async () => {
        if (!(await egen.håndter(req, res))) res.writeHead(404).end()
      })()
    })
    await new Promise<void>((ok) => tjener.listen(0, '127.0.0.1', ok))
    const adresse = tjener.address()
    const egenBase = `http://127.0.0.1:${typeof adresse === 'object' && adresse ? adresse.port : 0}`
    try {
      const last = (cookie?: string) =>
        fetch(`${egenBase}/api/lop/${løp.kode}/spor?l=1&navn=Per&filnavn=per.gpx`, {
          method: 'POST',
          body: gpxGjennomLøypa(t0),
          ...(cookie ? { headers: { cookie } } : {}),
        })
      const eventor = (brukernavn: string, passord: string) =>
        fetch(`${egenBase}/api/lop/${løp.kode}/eventor`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ brukernavn, passord }),
        })
      const sett = (opplasting: string) =>
        be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { opplasting })

      // Standard: bare de som er logget inn i appen.
      expect((await last()).status).toBe(401)
      expect((await eventor('kari', 'hemmelig')).status).toBe(403)
      expect(await (await fetch(`${egenBase}/lop/${løp.kode}`)).text()).not.toContain('Brukernavn i Eventor')

      // Alle med Eventor: innlogging på resultatsida, som bare gjelder opplastingen.
      expect((await sett('eventor')).body.opplasting).toBe('eventor')
      expect(await (await fetch(`${egenBase}/lop/${løp.kode}`)).text()).toContain('Brukernavn i Eventor')
      expect((await eventor('kari', 'feil')).status).toBe(401)
      const inn = await eventor('kari', 'hemmelig')
      expect(inn.status).toBe(200)
      const kapsel = (inn.headers.get('set-cookie') ?? '').split(';')[0]
      expect(kapsel).toMatch(/^lopsopplaster=/)
      expect((await last()).status).toBe(401)
      const svar = await last(kapsel)
      expect(svar.status).toBe(200)
      expect(((await svar.json()) as any).resultat.lastetOppAv).toBe('Kari Annen (Eventor)')
      // Kapselen slipper ikke inn i appen.
      expect((await fetch(`${egenBase}/api/events/${KODE}`, { headers: { cookie: kapsel } })).status).toBe(401)

      // Alle med koden.
      await sett('alle')
      expect((await last()).status).toBe(200)
      expect((await sett('noe')).status).toBe(400)
    } finally {
      await new Promise<void>((ok) => tjener.close(() => ok()))
    }
  })

  it('åpner kartet og sporene for koden fra tidspunktet verten setter', async () => {
    await lagArrangement()
    const laget = await be('POST', `/api/events/${KODE}/klokkelop`, {
      tittel: 'Trening',
      radius: 20,
      dager: 7,
      løyper: [LØYPE],
      visningFra: Date.now() + 60 * 60 * 1000,
      offentlig: true,
    })
    const løp = laget.body as { id: string; kode: string }
    await fetch(`${base}/api/lop/${løp.kode}/spor?l=0&navn=Per&filnavn=per.gpx`, {
      method: 'POST',
      headers: { cookie: GODKJENT },
      body: gpxGjennomLøypa(Date.UTC(2026, 11, 1, 10)),
    })
    // Et spor lastet opp i appen, utenfor løpet.
    await fetch(`${base}/api/events/${KODE}/lopsspor?filnavn=egen.gpx`, {
      method: 'POST',
      headers: { cookie: GODKJENT },
      body: gpxGjennomLøypa(Date.UTC(2026, 11, 2, 10)),
    })

    const se = () => fetch(`${base}/api/lop/${løp.kode}/visning`, { method: 'POST' })
    expect((await se()).status).toBe(403)
    expect(await (await fetch(`${base}/lop/${løp.kode}`)).text()).toContain('Kartet og sporene kan ses fra')

    expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra: Date.now() - 1000 })).status).toBe(200)
    expect(await (await fetch(`${base}/lop/${løp.kode}`)).text()).toContain('Se sporene')
    const åpnet = await se()
    expect(åpnet.status).toBe(200)
    expect(åpnet.headers.get('set-cookie')).toContain('loypelegging_gjest=')
    const åpnetSvar = (await åpnet.json()) as { nøkkel: string; arrangement?: string }
    const { nøkkel } = åpnetSvar
    // Uten innlogging får gjesten ikke vite hvilket arrangement det er.
    expect(åpnetSvar.arrangement).toBeUndefined()
    // Heller ikke den som har tilgang selv: også hen får publikumsavspillingen.
    const inne = (await (
      await fetch(`${base}/api/lop/${løp.kode}/visning`, { method: 'POST', headers: { cookie: GODKJENT } })
    ).json()) as { nøkkel: string; arrangement?: string; løp?: string }
    expect(inne.nøkkel).toBe(nøkkel)
    expect(inne.arrangement).toBeUndefined()
    // Samme lenke neste gang.
    expect(((await (await se()).json()) as { nøkkel: string }).nøkkel).toBe(nøkkel)

    const somGjest = (sti: string) => fetch(`${base}/api/events/${nøkkel}${sti}`)
    const liste = (await (await somGjest('/lopsspor')).json()) as any[]
    expect(liste.map((s) => s.navn)).toEqual(['Per'])
    expect((await somGjest(`/lopsspor/${liste[0].id}`)).status).toBe(200)
    const alle = (await be('GET', `/api/events/${KODE}/lopsspor`)).body as any[]
    const egen = alle.find((s) => s.navn !== 'Per')
    expect((await somGjest(`/lopsspor/${egen.id}`)).status).toBe(404)
    expect((await somGjest('/tilgang')).status).toBe(200)
    expect((await (await somGjest('/tilgang')).json()).gjest).toMatchObject({ modus: 'visning', løp: true })
    // Gjesten kan ikke laste opp eller slette.
    expect((await fetch(`${base}/api/events/${nøkkel}/lopsspor/${liste[0].id}`, { method: 'DELETE' })).status).toBe(403)

    // Verten stenger igjen: lenka avvises ved neste kall.
    await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra: Date.now() + 60_000 })
    expect((await somGjest('/lopsspor')).status).toBe(403)
    expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra: 'snart' })).status).toBe(400)
  })

  it('støtter inkrementell henting av sporpunkter (?etter=), oppdatert løpernavn og /lop/:kode/kart', async () => {
    const { kodKlokkebit, pakkUt, fraBase64 } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { visningFra: Date.now() - 1000 })
    const kobling = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: Number(løp.kode) })
    expect(kobling.status).toBe(200)
    expect(typeof kobling.body.dato).toBe('string')
    const token = kobling.body.nokkel as string

    // Løperen setter navnet sitt på klokka etter kobling: oppdaterer både resultat og spor.
    const t = 1_800_000_000_000
    await fraKlokke('POST', '/api/klokke/lop', token, {
      n: 1, l: 0, st: Math.floor(t / 1000), t: [100, 200, 300], m: [], f: false, navn: 'Ståle Gjelsten',
    })
    const b1: [number, number, number][] = [
      [59.9, 10.7, t],
      [59.9001, 10.7001, t + 1000],
    ]
    const b2: [number, number, number][] = [
      [59.9002, 10.7002, t + 2000],
      [59.9003, 10.7003, t + 3000],
    ]
    await fraKlokke('POST', '/api/klokke/lop/spor', token, { ...kodKlokkebit(1, b1), navn: 'Ståle Gjelsten' })
    await fraKlokke('POST', '/api/klokke/lop/spor', token, { ...kodKlokkebit(1, b2), navn: 'Ståle Gjelsten' })

    const liste = (await be('GET', `/api/events/${KODE}/lopsspor`)).body as any[]
    expect(liste[0].navn).toBe('Ståle Gjelsten')
    const del = await be('GET', `/api/events/${KODE}/lopsspor/${liste[0].id}?etter=${t + 1000}`)
    expect(pakkUt(fraBase64(del.body.punkter))).toEqual(b2)

    // Egen avspillingsadresse `/lop/<kode>/kart` setter gjestekapsel og slipper til når løpet er åpent.
    const kart = await fetch(`${base}/lop/${løp.kode}/kart`, { redirect: 'manual' })
    expect(kart.status).toBe(200)
    expect(kart.headers.get('set-cookie')).toContain('gjest=')

    // Ukjent kode sender tilbake til /lop/<kode>.
    const ukjent = await fetch(`${base}/lop/999999/kart`, { redirect: 'manual' })
    expect(ukjent.status).toBe(302)
    expect(ukjent.headers.get('location')).toBe('/lop/999999')
  })

  it('gir et nytt forsøk en egen rad', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    const melding = { l: 0, st: 1_800_000_000, t: [1, 2, 3], m: [], f: true }
    await fraKlokke('POST', '/api/klokke/lop', kari, { ...melding, n: 1 })
    await fraKlokke('POST', '/api/klokke/lop', kari, { ...melding, n: 2 })
    const liste = await be('GET', `/api/events/${KODE}/klokkelop`)
    expect(liste.body[0].resultater).toHaveLength(2)
  })

  it('avviser feil antall tider, ukjente nøkler og løp som er slettet', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari')
    expect(
      (await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1, t: [1], m: [], f: true }))
        .status,
    ).toBe(400)
    expect((await fraKlokke('GET', '/api/klokke/lop', 'l1.x.y.1.eA.feil')).status).toBe(401)
    // En klokkenøkkel til et arrangement er ikke en nøkkel til et løp.
    expect((await fraKlokke('GET', '/api/klokke/lop')).status).toBe(401)

    await be('DELETE', `/api/events/${KODE}/klokkelop/${løp.id}`)
    expect((await fraKlokke('GET', '/api/klokke/lop', kari)).status).toBe(401)
    const igjen = await fraKlokke('POST', '/api/klokke/koble', undefined, { kode: løp.kode })
    expect(igjen.status).toBe(401)
  })

  it('krever en godkjent enhet for å lage løp', async () => {
    await lagArrangement()
    const svar = await fraKlokke('POST', `/api/events/${KODE}/klokkelop`, undefined, {
      tittel: 'x',
      løyper: [LØYPE],
    })
    expect(svar.status).toBe(401)
  })

  it('viser resultatsida med koden, uten innlogging', async () => {
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari <3')
    await fraKlokke('POST', '/api/klokke/lop', kari, {
      n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true,
    })
    const side = await fetch(`${base}/lop/${løp.kode}`)
    expect(side.status).toBe(200)
    const html = await side.text()
    expect(html).toContain('Trening tirsdag')
    expect(html).toContain('Kari &lt;3')
    expect(html).toContain('6:00')
    // Aldri hvor postene står.
    expect(html).not.toContain('59.90')

    const ukjent = await (await fetch(`${base}/lop/000000`)).text()
    expect(ukjent).toContain('Fant ikke løpet')
  })

  it('finner, gir ut og sletter resultatene og sporet til én løper (personvern)', async () => {
    const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
    const løp = await lagLøp()
    const kari = await løper(løp.kode, 'Kari Nordmann')
    const ola = await løper(løp.kode, 'Ola')
    await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
    await fraKlokke('POST', '/api/klokke/lop', ola, { n: 1, l: 0, st: 1_800_000_100, t: [100, 330, 400], m: [], f: true })
    const t = 1_800_000_000_000
    await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, [[59.9, 10.7, t], [59.90005, 10.70001, t + 1000]]))

    expect((await be('GET', '/api/personvern/sok?q=k')).status).toBe(400)
    const søk = await be('GET', `/api/personvern/sok?q=${encodeURIComponent('nordmann kari')}`)
    expect(søk.status).toBe(200)
    expect(søk.body.treff).toHaveLength(1)
    const [treff] = søk.body.treff
    expect(treff).toMatchObject({ slag: 'resultat', løpId: løp.id, løpTittel: 'Trening tirsdag', navn: 'Kari Nordmann', harSpor: true })

    const utvalg = { resultater: [{ løpId: løp.id, id: treff.id }], spor: [] }
    const utdrag = await be('POST', '/api/personvern/utdrag', utvalg)
    expect(utdrag.body.resultater).toHaveLength(1)
    expect(utdrag.body.resultater[0].resultat.navn).toBe('Kari Nordmann')
    expect(utdrag.body.resultater[0].gpx).toContain('<trkpt')
    expect((await be('POST', '/api/personvern/utdrag', { resultater: 'alle' })).status).toBe(400)

    expect((await be('POST', '/api/personvern/slett', utvalg)).body).toEqual({ resultater: 1, spor: 1, tildelinger: 0, løpere: 0 })
    expect((await be('GET', '/api/personvern/sok?q=kari')).body.treff).toEqual([])
    const liste = await be('GET', `/api/events/${KODE}/klokkelop`)
    expect(liste.body[0].resultater.map((r: any) => r.navn)).toEqual(['Ola'])
  })

  it('lager et nytt løp privat, og sier det til klokka', async () => {
    const løp = await lagLøp({})
    const kari = await løper(løp.kode, 'Kari')
    expect((await fraKlokke('GET', '/api/klokke/lop', kari)).body.o).toBe(0)
    expect((await be('GET', `/api/events/${KODE}/klokkelop`)).body[0].offentlig).toBe(false)
    await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { offentlig: true })
    expect((await fraKlokke('GET', '/api/klokke/lop', kari)).body.o).toBe(1)
  })

  describe('eksporten til et kartarkiv', () => {
    const TJENESTE = 'en-tjenestenøkkel-som-er-lang-nok-til-testene'
    const HJØRNER = { nw: [59.91, 10.69], ne: [59.91, 10.71], se: [59.89, 10.71], sw: [59.89, 10.69] }
    const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 0xff, 0xd9])
    // Kartmillimeterne bildet dekker: x 0–200 er lengdegrad 10,69–10,71, y 0–100 breddegrad 59,89–59,91.
    const OMRÅDE = { minX: 0, minY: 0, maxX: 200, maxY: 100 }

    /** Et kall mot en ruter med tjenestenøkkelen satt, som kartarkivet gjør det. */
    async function medNøkkel(
      sti: string,
      hoder: Record<string, string> = { authorization: `Bearer ${TJENESTE}` },
    ): Promise<Response> {
      const egen = byggRuter(store, portvakt, {
        adgang: new Adgang(portvakt, new Brukerlager(store.db), { tjenestenøkkel: TJENESTE }),
      })
      const tjener = createServer((req, res) => {
        void (async () => {
          if (!(await egen.håndter(req, res))) res.writeHead(404).end()
        })()
      })
      try {
        await new Promise<void>((ok) => tjener.listen(0, '127.0.0.1', ok))
        const adresse = tjener.address()
        const port = typeof adresse === 'object' && adresse ? adresse.port : 0
        const svar = await fetch(`http://127.0.0.1:${port}${sti}`, { headers: hoder })
        // Lest her, før tjeneren stenges.
        const data = new Uint8Array(await svar.arrayBuffer())
        return new Response(svar.status === 204 ? null : data, { status: svar.status, headers: svar.headers })
      } finally {
        await new Promise<void>((ok) => tjener.close(() => ok()))
      }
    }

    it('slipper bare tjenestenøkkelen til', async () => {
      const løp = await lagLøp()
      const sti = `/api/klokkelop/${løp.kode}/eksport`
      expect((await medNøkkel(sti, {})).status).toBe(401)
      expect((await medNøkkel(sti, { authorization: 'Bearer feil-nøkkel-feil-nøkkel-feil' })).status).toBe(401)
      // Innlogget, men ikke tjenesten: heller ikke eieren av arrangementet.
      expect((await medNøkkel(sti, { cookie: GODKJENT })).status).toBe(403)
      expect((await medNøkkel(`${sti}/kart.jpg`, { cookie: GODKJENT })).status).toBe(403)
      expect((await medNøkkel(sti)).status).toBe(200)
      expect((await medNøkkel('/api/klokkelop/000000/eksport')).status).toBe(404)
    })

    it('gir løpet, løypene og resultatene i den avtalte formen', async () => {
      const løp = await lagLøp()
      const kari = await løper(løp.kode, 'Kari')
      await fraKlokke('POST', '/api/klokke/lop', kari, {
        n: 1, l: 0, st: 1_800_000_000, t: [120, -1, 360], m: [], f: true, klubb: 'Heimby OK',
      })

      const svar = await medNøkkel(`/api/klokkelop/${løp.kode}/eksport`)
      expect(svar.status).toBe(200)
      const eksport = await svar.json()
      expect(eksport).toEqual({
        versjon: 1,
        kode: løp.kode,
        tittel: 'Trening tirsdag',
        arrangement: 'Sommercup 4',
        dato: '2026-07-29',
        kartnavn: '',
        offentlig: true,
        kanSes: false,
        kart: null,
        loyper: [
          {
            id: 'A',
            navn: 'A',
            lengde: 2300,
            poengloep: false,
            poster: LØYPE.poster,
            stemplingsposter: ['31', '32', 'F1'],
          },
          {
            id: 'B',
            navn: 'B',
            lengde: 2300,
            poengloep: false,
            poster: LØYPE.poster,
            stemplingsposter: ['31', '32', 'F1'],
          },
        ],
        resultater: [
          {
            id: expect.stringMatching(/-1$/),
            navn: 'Kari',
            klubb: 'Heimby OK',
            loype: 'A',
            start: 1_800_000_000,
            tider: [120, null, 360],
            ferdig: true,
            spor: false,
          },
        ],
      })
    })

    it('gir kartet først når appen har lastet det opp', async () => {
      const løp = await lagLøp()
      const sti = `/api/klokkelop/${løp.kode}/eksport/kart.jpg`
      expect((await medNøkkel(sti)).status).toBe(404)
      expect((await be('GET', `/api/events/${KODE}/arkivkart`)).status).toBe(404)

      const kart = { fv: 'a1', bredde: 3000, hoyde: 2000, omrade: OMRÅDE, hjorner: HJØRNER, jpeg: JPEG.toString('base64') }
      // Det som ikke kan være et arkivkart, avvises.
      expect((await be('PUT', `/api/events/${KODE}/arkivkart`, { ...kart, jpeg: lagPng(1, 1, new Uint8Array(4)).toString('base64') })).status).toBe(400)
      expect((await be('PUT', `/api/events/${KODE}/arkivkart`, { ...kart, bredde: 5000 })).status).toBe(400)
      expect((await be('PUT', `/api/events/${KODE}/arkivkart`, { ...kart, hjorner: { ...HJØRNER, se: [10, 10] } })).status).toBe(400)
      expect((await be('PUT', `/api/events/${KODE}/arkivkart`, { ...kart, fv: 'ikke gyldig' })).status).toBe(400)
      expect((await be('PUT', `/api/events/${KODE}/arkivkart`, { ...kart, omrade: { ...OMRÅDE, maxX: -1 } })).status).toBe(400)

      expect((await be('PUT', `/api/events/${KODE}/arkivkart`, kart)).status).toBe(200)
      expect((await be('GET', `/api/events/${KODE}/arkivkart`)).body).toEqual({ fv: 'a1', omrade: OMRÅDE, hjorner: HJØRNER })

      const bilde = await medNøkkel(sti)
      expect(bilde.status).toBe(200)
      expect(bilde.headers.get('content-type')).toBe('image/jpeg')
      expect(Buffer.from(await bilde.arrayBuffer())).toEqual(JPEG)
      const eksport = await (await medNøkkel(`/api/klokkelop/${løp.kode}/eksport`)).json()
      expect(eksport.kart).toEqual({ bredde: 3000, hoyde: 2000, hjorner: HJØRNER })
    })

    /** Laster opp et løypebilde som appen gjør det: rått JPEG, merket og hjørnene i adressen. */
    async function lastOppLøypebilde(
      løype: string,
      jpeg: Uint8Array,
      felt: { fv?: string; hjorner?: unknown; type?: string } = {},
    ): Promise<{ status: number; body: any }> {
      const q = new URLSearchParams({ fv: felt.fv ?? 'l1', hjorner: JSON.stringify(felt.hjorner ?? HJØRNER) })
      const svar = await fetch(`${base}/api/events/${KODE}/loypebilder/${encodeURIComponent(løype)}?${q}`, {
        method: 'PUT',
        headers: { cookie: GODKJENT, 'Content-Type': felt.type ?? 'image/jpeg' },
        body: new Blob([jpeg as Uint8Array<ArrayBuffer>]),
      })
      const tekst = await svar.text()
      return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
    }

    it('gir løypebildene i eksporten av løpet når appen har lastet dem opp', async () => {
      const løp = await lagLøp()
      const sti = `/api/klokkelop/${løp.kode}/eksport/loyper/A.jpg`
      expect((await medNøkkel(sti)).status).toBe(404)
      expect((await be('GET', `/api/events/${KODE}/loypebilder`)).body).toEqual({ loyper: {} })
      let eksport = await (await medNøkkel(`/api/klokkelop/${løp.kode}/eksport`)).json()
      expect(eksport.loyper[0]).not.toHaveProperty('bilde')

      const bilde = lagJpeg(3000, 2000)
      // Det som ikke kan være et løypebilde, avvises.
      expect((await lastOppLøypebilde('A', bilde, { type: 'application/octet-stream' })).status).toBe(415)
      expect((await lastOppLøypebilde('A', lagPng(1, 1, new Uint8Array(4)))).status).toBe(400)
      expect((await lastOppLøypebilde('A', lagJpeg(8193, 10))).status).toBe(400)
      expect((await lastOppLøypebilde('A', bilde, { fv: 'ikke gyldig' })).status).toBe(400)
      expect((await lastOppLøypebilde('A', bilde, { hjorner: { ...HJØRNER, se: [10, 10] } })).status).toBe(400)
      expect((await lastOppLøypebilde('A.b', bilde)).status).toBe(400)

      expect(await lastOppLøypebilde('A', bilde)).toEqual({ status: 200, body: { fv: 'l1', bredde: 3000, hoyde: 2000 } })
      expect((await be('GET', `/api/events/${KODE}/loypebilder`)).body).toEqual({ loyper: { A: 'l1' } })

      const svar = await medNøkkel(sti)
      expect(svar.status).toBe(200)
      expect(svar.headers.get('content-type')).toBe('image/jpeg')
      expect(new Uint8Array(await svar.arrayBuffer())).toEqual(bilde)
      // Bare tjenesten, og bare løypene i løpet.
      expect((await medNøkkel(sti, { cookie: GODKJENT })).status).toBe(403)
      expect((await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/loyper/B.jpg`)).status).toBe(404)
      expect((await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/loyper/A`)).status).toBe(404)

      eksport = await (await medNøkkel(`/api/klokkelop/${løp.kode}/eksport`)).json()
      expect(eksport.loyper[0].bilde).toEqual({ bredde: 3000, hoyde: 2000, hjorner: HJØRNER })
      expect(eksport.loyper[1]).not.toHaveProperty('bilde')
      // Feltet er valgfritt; versjonen står.
      expect(eksport.versjon).toBe(1)

      // Et nytt bilde av samme løype erstatter det gamle.
      const nytt = lagJpeg(1500, 1000)
      expect((await lastOppLøypebilde('A', nytt, { fv: 'l2' })).status).toBe(200)
      expect(new Uint8Array(await (await medNøkkel(sti)).arrayBuffer())).toEqual(nytt)
      expect((await be('GET', `/api/events/${KODE}/loypebilder`)).body).toEqual({ loyper: { A: 'l2' } })

      // En løype som ikke finnes lenger, slettes.
      expect((await be('DELETE', `/api/events/${KODE}/loypebilder/A`)).status).toBe(204)
      expect((await medNøkkel(sti)).status).toBe(404)
    })

    it('gir sporet til et resultat som GPX', async () => {
      const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
      const løp = await lagLøp()
      const kari = await løper(løp.kode, 'Kari')
      const ola = await løper(løp.kode, 'Ola')
      await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 0, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true })
      await fraKlokke('POST', '/api/klokke/lop', ola, { n: 1, l: 0, st: 1_800_000_100, t: [100, 330, 400], m: [], f: true })
      const t = 1_800_000_000_000
      await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, [[59.9, 10.7, t], [59.90005, 10.70001, t + 1000]]))

      const eksport = await (await medNøkkel(`/api/klokkelop/${løp.kode}/eksport`)).json()
      const medSpor = eksport.resultater.find((r: any) => r.navn === 'Kari')
      const utenSpor = eksport.resultater.find((r: any) => r.navn === 'Ola')
      expect(medSpor.spor).toBe(true)
      expect(utenSpor.spor).toBe(false)

      const gpx = await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/spor/${medSpor.id}.gpx`)
      expect(gpx.status).toBe(200)
      expect(gpx.headers.get('content-type')).toBe('application/gpx+xml')
      expect(await gpx.text()).toContain('<trkpt lat="59.9000500" lon="10.7000100">')
      expect((await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/spor/${medSpor.id}`)).status).toBe(200)
      expect((await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/spor/${utenSpor.id}.gpx`)).status).toBe(404)
      expect((await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/spor/finnes-ikke.gpx`)).status).toBe(404)
      expect((await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/spor/${medSpor.id}.gpx`, { cookie: GODKJENT })).status).toBe(403)
    })

    describe('arrangementene til en Eventor-person', () => {
      const REV = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'

      /** Arrangementet med en løypeversjon i bruk, og brukere hos Eventor. */
      async function oppsett() {
        await lagArrangement()
        await be('POST', `/api/events/${KODE}/revisions`, {
          id: REV,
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
              { id: 's', kind: 'start', x: 0, y: 100, descriptions: [] },
              { id: 'c1', kind: 'normal', code: '31', x: 100, y: 50, descriptions: [] },
              { id: 'm', kind: 'finish', x: 200, y: 0, descriptions: [] },
            ],
            courses: [{ id: 'A', name: 'A', controlIds: ['s', 'c1', 'm'], lengthM: 2400 }],
            legs: [],
          },
        })
        await be('PUT', `/api/events/${KODE}`, { courseRevId: REV })
        const brukere = new Brukerlager(store.db)
        const kari = brukere.ventPå('eventor', '4711', 'Kari')
        brukere.settNivå(EVENT_ID, kari.id, 'innsyn', 'test')
        // En administrator uten plass i tilgangslista får ingenting.
        const admin = brukere.ventPå('eventor', '4712', 'Admin')
        brukere.settAdminGitt(admin.id, true)
        // Stengt ute.
        const ola = brukere.ventPå('eventor', '4713', 'Ola')
        brukere.settNivå(EVENT_ID, ola.id, 'ingen', 'test')
      }

      const liste = async (personId: string) =>
        (await (await medNøkkel(`/api/tjeneste/eventor/${personId}/arrangementer`)).json()).arrangementer

      it('gir arrangementene personen har tilgang til, med kartet og løypene', async () => {
        await oppsett()
        // Uten arkivkart: ingen georeferering å regne postene med.
        expect(await liste('4711')).toEqual([
          { kode: KODE, tittel: 'Sommercup 4', dato: '2026-07-29', kart: null, loyper: [], klokkelop: [] },
        ])
        await be('PUT', `/api/events/${KODE}/arkivkart`, {
          fv: 'a1', bredde: 3000, hoyde: 1500, omrade: OMRÅDE, hjorner: HJØRNER, jpeg: JPEG.toString('base64'),
        })
        expect(await liste('4711')).toEqual([
          {
            kode: KODE,
            tittel: 'Sommercup 4',
            dato: '2026-07-29',
            kart: { bredde: 3000, hoyde: 1500, hjorner: HJØRNER },
            loyper: [
              {
                id: 'A',
                navn: 'A',
                lengde: 2400,
                poster: [
                  ['S1', 59.91, 10.69, 's'],
                  ['31', 59.9, 10.7, 'p'],
                  ['F1', 59.89, 10.71, 'm'],
                ],
              },
            ],
            klokkelop: [],
          },
        ])
        const bilde = await medNøkkel(`/api/tjeneste/eventor/4711/arrangementer/${KODE}/arkivkart.jpg`)
        expect(bilde.status).toBe(200)
        expect(Buffer.from(await bilde.arrayBuffer())).toEqual(JPEG)

        // Løypebildet, når appen har lastet det opp.
        const løypebilde = `/api/tjeneste/eventor/4711/arrangementer/${KODE}/loyper/A.jpg`
        expect((await medNøkkel(løypebilde)).status).toBe(404)
        const jpeg = lagJpeg(1200, 800)
        expect((await lastOppLøypebilde('A', jpeg)).status).toBe(200)
        const [a] = await liste('4711')
        expect(a.loyper[0].bilde).toEqual({ bredde: 1200, hoyde: 800, hjorner: HJØRNER })
        const svar = await medNøkkel(løypebilde)
        expect(svar.status).toBe(200)
        expect(new Uint8Array(await svar.arrayBuffer())).toEqual(jpeg)
      })

      it('gir klokkeløpene der personen har et resultat, på Eventor-ID-en eller navnet', async () => {
        const { kodKlokkebit } = await import('../../src/lib/lopsspor.ts')
        const løp = await lagLøp()
        await oppsett()
        const kari = await løper(løp.kode, 'Kari')
        const utenId = await løper(løp.kode, ' kari ')
        const annenKari = await løper(løp.kode, 'Kari')
        const ola = await løper(løp.kode, 'Ola')
        await fraKlokke('POST', '/api/klokke/lop', kari, { n: 1, l: 1, st: 1_800_000_000, t: [120, 300, 360], m: [], f: true, eid: '4711' })
        // Uten Eventor-ID, men med navnet hun har i Eventor: hennes.
        await fraKlokke('POST', '/api/klokke/lop', utenId, { n: 1, l: 0, st: 1_800_001_000, t: [100, null, null], m: [], f: false })
        // Samme navn, men en annen Eventor-ID, og en annen person: ikke hennes.
        await fraKlokke('POST', '/api/klokke/lop', annenKari, { n: 1, l: 0, st: 1_800_000_100, t: [1, 2, 3], m: [], f: true, eid: '5555' })
        await fraKlokke('POST', '/api/klokke/lop', ola, { n: 1, l: 0, st: 1_800_000_200, t: [1, 2, 3], m: [], f: true, eid: '4713' })
        const t = 1_800_000_000_000
        await fraKlokke('POST', '/api/klokke/lop/spor', kari, kodKlokkebit(1, [[59.9, 10.7, t], [59.90005, 10.70001, t + 1000]]))

        const [a] = await liste('4711')
        expect(a.klokkelop).toHaveLength(1)
        expect(a.klokkelop[0].kode).toBe(løp.kode)
        expect(a.klokkelop[0].tittel).toBe('Trening tirsdag')
        const rader = [...a.klokkelop[0].resultater].sort((x: any, y: any) => x.start - y.start)
        expect(rader).toMatchObject([
          { loype: 'B', loypenavn: 'B', start: 1_800_000_000, ferdig: true, spor: true },
          { loypenavn: 'A', start: 1_800_001_000, ferdig: false, spor: false },
        ])
        const gpx = await medNøkkel(`/api/klokkelop/${løp.kode}/eksport/spor/${rader[0].id}.gpx`)
        expect(gpx.status).toBe(200)

        // Alle klokkeløpene hennes, også uten plass i tilgangslista, nyeste først.
        const egne = async (personId: string) =>
          (await (await medNøkkel(`/api/tjeneste/eventor/${personId}/klokkelop`)).json()).klokkelop
        const [k] = await egne('4711')
        expect(k).toMatchObject({ kode: løp.kode, tittel: 'Trening tirsdag', arrangement: 'Sommercup 4', dato: '2026-07-29' })
        expect(k.resultater.map((r: any) => r.start).sort()).toEqual([1_800_000_000, 1_800_001_000])
        // Ola er stengt ute av arrangementet, men løpet er hans.
        expect((await egne('4713'))[0].resultater).toHaveLength(1)
        expect(await egne('99999')).toEqual([])
        expect(await egne('ikke-et-tall')).toEqual([])
        expect((await medNøkkel('/api/tjeneste/eventor/4711/klokkelop', { cookie: GODKJENT })).status).toBe(403)

        // Kartnavnet følger med i eksporten av løpet.
        expect((await (await medNøkkel(`/api/klokkelop/${løp.kode}/eksport`)).json()).kartnavn).toBe('')
      })

      it('gir ingenting til den uten tilgang, en administrator eller en ukjent person', async () => {
        await oppsett()
        await be('PUT', `/api/events/${KODE}/arkivkart`, {
          fv: 'a1', bredde: 3000, hoyde: 1500, omrade: OMRÅDE, hjorner: HJØRNER, jpeg: JPEG.toString('base64'),
        })
        expect((await lastOppLøypebilde('A', lagJpeg(10, 10))).status).toBe(200)
        for (const personId of ['4712', '4713', '99999', 'ikke-et-tall']) {
          expect(await liste(personId)).toEqual([])
          expect((await medNøkkel(`/api/tjeneste/eventor/${personId}/arrangementer/${KODE}/arkivkart.jpg`)).status).toBe(404)
          expect((await medNøkkel(`/api/tjeneste/eventor/${personId}/arrangementer/${KODE}/loyper/A.jpg`)).status).toBe(404)
        }
        // Bare tjenesten.
        expect((await medNøkkel('/api/tjeneste/eventor/4711/arrangementer', { cookie: GODKJENT })).status).toBe(403)
        expect((await medNøkkel('/api/tjeneste/eventor/4711/arrangementer', {})).status).toBe(401)
        // Et arrangement i papirkurven finnes ikke.
        store.leggIPapirkurven(EVENT_ID, 'test')
        expect(await liste('4711')).toEqual([])
      })
    })
  })

  describe('treningsbiblioteket', () => {
    const HJØRNER = { nw: [59.91, 10.69], ne: [59.91, 10.71], se: [59.89, 10.71], sw: [59.89, 10.69] }

    async function hent(sti: string, cookie: string | null = GODKJENT) {
      return fetch(`${base}${sti}`, { headers: cookie ? { cookie } : {} })
    }

    it('legges ut fra løpet, blir privat, og gis til klubben med løypebildene', async () => {
      const løp = await lagLøp({ offentlig: true })
      expect((await be('GET', '/api/bibliotek')).body).toEqual({ treninger: [] })

      // Ugyldig valg avvises.
      expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: 'ja' })).status).toBe(400)

      const lagt = await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, {
        bibliotek: { beskrivelse: '  Start ved klubbhuset. ' },
      })
      expect(lagt.status).toBe(200)
      expect(lagt.body.bibliotek.beskrivelse).toBe('Start ved klubbhuset.')
      expect(lagt.body.offentlig).toBe(false)
      const lagtUt = lagt.body.bibliotek.lagtUt
      expect(typeof lagtUt).toBe('number')

      // Bildet av løype A, som appen laster det opp.
      const q = new URLSearchParams({ fv: 'l1', hjorner: JSON.stringify(HJØRNER) })
      const opp = await fetch(`${base}/api/events/${KODE}/loypebilder/A?${q}`, {
        method: 'PUT',
        headers: { cookie: GODKJENT, 'Content-Type': 'image/jpeg' },
        body: new Blob([lagJpeg(2480, 3508) as Uint8Array<ArrayBuffer>]),
      })
      expect(opp.status).toBe(200)

      const liste = (await be('GET', '/api/bibliotek')).body.treninger
      expect(liste).toHaveLength(1)
      expect(liste[0]).toMatchObject({
        kode: løp.kode,
        tittel: 'Trening tirsdag',
        beskrivelse: 'Start ved klubbhuset.',
        lagtUt,
        antall: 0,
      })
      expect(liste[0].løyper).toEqual([
        { id: 'A', navn: 'A', lengde: 2300, poster: 3, ark: { bredde: 210, høyde: 297 } },
        { id: 'B', navn: 'B', lengde: 2300, poster: 3 },
      ])

      const bilde = await hent(`/api/bibliotek/${løp.kode}/loyper/A.jpg`)
      expect(bilde.status).toBe(200)
      expect(bilde.headers.get('content-type')).toBe('image/jpeg')
      expect((await hent(`/api/bibliotek/${løp.kode}/loyper/B.jpg`)).status).toBe(404)
      expect((await hent(`/api/bibliotek/${løp.kode}/loyper/X.jpg`)).status).toBe(404)

      const side = await hent(`/bibliotek/${løp.kode}/A`)
      expect(side.status).toBe(200)
      const html = await side.text()
      expect(html).toContain('size: 210mm 297mm')
      expect(html).toContain(`/api/bibliotek/${løp.kode}/loyper/A.jpg`)
      expect(side.headers.get('content-security-policy')).toContain('nonce-')

      // Bare for dem som er logget inn.
      expect((await hent('/api/bibliotek', null)).status).toBe(401)
      expect((await hent(`/api/bibliotek/${løp.kode}/loyper/A.jpg`, null)).status).toBe(401)
      expect((await hent(`/bibliotek/${løp.kode}/A`, null)).status).toBe(401)

      // En ny beskrivelse beholder tidspunktet det ble lagt ut.
      const endret = await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: { beskrivelse: 'Ny' } })
      expect(endret.body.bibliotek).toEqual({ beskrivelse: 'Ny', lagtUt, til: null })

      // Med en sluttdato som er passert, er den borte.
      const fram = Date.now() + 86_400_000
      expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: { beskrivelse: 'Ny', til: fram } })).body.bibliotek.til).toBe(fram)
      expect((await be('GET', '/api/bibliotek')).body.treninger[0].til).toBe(fram)
      expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: { beskrivelse: 'Ny', til: 1000 } })).status).toBe(200)
      expect((await be('GET', '/api/bibliotek')).body.treninger).toEqual([])
      expect((await hent(`/bibliotek/${løp.kode}/A`)).status).toBe(404)
      expect((await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: { beskrivelse: 'Ny', til: 'snart' } })).status).toBe(400)

      // Tatt ut: borte fra lista, bildene og utskriften.
      const ute = await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: null })
      expect(ute.body.bibliotek).toBeNull()
      expect(ute.body.offentlig).toBe(false)
      expect((await be('GET', '/api/bibliotek')).body.treninger).toEqual([])
      expect((await hent(`/api/bibliotek/${løp.kode}/loyper/A.jpg`)).status).toBe(404)
      expect((await hent(`/bibliotek/${løp.kode}/A`)).status).toBe(404)
    })

    it('står ikke i biblioteket når arrangementet ligger i papirkurven', async () => {
      const løp = await lagLøp()
      await be('PATCH', `/api/events/${KODE}/klokkelop/${løp.id}`, { bibliotek: { beskrivelse: '' } })
      expect((await be('GET', '/api/bibliotek')).body.treninger).toHaveLength(1)
      store.leggIPapirkurven(EVENT_ID, 'test')
      expect((await be('GET', '/api/bibliotek')).body.treninger).toEqual([])
    })
  })
})

describe('brikketider fra Eventor', () => {
  const LISTE = `<ResultList><ClassResult><Class><Name>H21</Name></Class>
    <PersonResult><Person><Id>4711</Id><Name><Family>Nordmann</Family><Given>Ola</Given></Name></Person>
      <Result><StartTime>2026-07-29T18:00:00+02:00</StartTime><Time>900</Time><Status>OK</Status>
        <SplitTime><ControlCode>31</ControlCode><Time>300</Time></SplitTime>
        <SplitTime><ControlCode>32</ControlCode><Time>600</Time></SplitTime></Result></PersonResult>
  </ClassResult></ResultList>`

  /** Et kall mot en ruter med en egen henter for brikketidene. */
  async function medHenter(
    henter: Oppsett['brikketider'],
    metode: string,
    sti: string,
    kropp?: unknown,
  ): Promise<{ status: number; body: any }> {
    const egen = byggRuter(store, portvakt, { brikketider: henter })
    const tjener = createServer((req, res) => {
      void (async () => {
        if (!(await egen.håndter(req, res))) res.writeHead(404).end()
      })()
    })
    try {
      await new Promise<void>((ok) => tjener.listen(0, '127.0.0.1', ok))
      const adresse = tjener.address()
      const port = typeof adresse === 'object' && adresse ? adresse.port : 0
      const svar = await fetch(`http://127.0.0.1:${port}${sti}`, {
        method: metode,
        headers: { cookie: GODKJENT, 'Content-Type': 'application/json' },
        body: JSON.stringify(kropp ?? {}),
      })
      const tekst = await svar.text()
      return { status: svar.status, body: tekst ? JSON.parse(tekst) : null }
    } finally {
      await new Promise<void>((ok) => tjener.close(() => ok()))
    }
  }

  async function lagLøp(): Promise<string> {
    await lagArrangement()
    const svar = await be('POST', `/api/events/${KODE}/klokkelop`, {
      tittel: 'Sommercup',
      løyper: [
        {
          id: 'A',
          navn: 'A',
          lengde: 2000,
          poster: [
            ['S1', 59.9, 10.7, 's'],
            ['31', 59.901, 10.7, 'p'],
            ['32', 59.902, 10.7, 'p'],
            ['F1', 59.9, 10.7, 'm'],
          ],
        },
      ],
    })
    return svar.body.id
  }

  it('henter resultatlista, fører løperne og husker løpet i Eventor', async () => {
    const id = await lagLøp()
    const spurt: (string | null)[] = []
    const svar = await medHenter(
      async (eventId, eventorId) => {
        expect(eventId).toBe(EVENT_ID)
        spurt.push(eventorId)
        return { xml: LISTE, eventorId: eventorId ?? '19876', dato: null, kilde: 'arrangør' }
      },
      'POST',
      `/api/events/${KODE}/klokkelop/${id}/brikketider`,
      { eventorId: 'https://eventor.orientering.no/Events/Show/555' },
    )
    expect(svar.status).toBe(200)
    expect(spurt).toEqual(['555'])
    expect(svar.body.eventorId).toBe('555')
    expect(svar.body.brikketider).toMatchObject({ kilde: 'arrangør', eventorId: '555', antall: 1, utenLøype: 0 })
    expect(svar.body.resultater).toEqual([
      expect.objectContaining({ id: 'eventor-4711', navn: 'Ola Nordmann', kilde: 'eventor', tider: [300, 600, 900] }),
    ])
    // Samme løper i et annet klokkeløp på samme server skal ikke overskrive løp 1.
    const id2 = await lagLøp()
    const svar2 = await medHenter(
      async () => ({ xml: LISTE, eventorId: '556', dato: null, kilde: 'arrangør' }),
      'POST',
      `/api/events/${KODE}/klokkelop/${id2}/brikketider`,
      { eventorId: 'https://eventor.orientering.no/Events/Show/556' },
    )
    expect(svar2.status).toBe(200)
    expect(svar2.body.resultater).toHaveLength(1)
    const alle = await be('GET', `/api/events/${KODE}/klokkelop`)
    expect(alle.body.find((l: any) => l.id === id).resultater).toHaveLength(1)
    expect(alle.body.find((l: any) => l.id === id2).resultater).toHaveLength(1)
    // Uten løpet i kroppen gjelder det som er husket.
    await medHenter(
      async (_e, eventorId) => {
        spurt.push(eventorId)
        return { xml: LISTE, eventorId: '555', dato: null, kilde: 'arrangør' }
      },
      'POST',
      `/api/events/${KODE}/klokkelop/${id}/brikketider`,
    )
    expect(spurt).toEqual(['555', '555'])
  })

  it('sier fra når serveren ikke er koblet, og når lenka ikke er til et løp', async () => {
    const id = await lagLøp()
    const sti = `/api/events/${KODE}/klokkelop/${id}/brikketider`
    expect((await medHenter(undefined, 'POST', sti)).status).toBe(501)
    const henter: Oppsett['brikketider'] = async () => ({ xml: LISTE, eventorId: '1', dato: null, kilde: 'arrangør' })
    expect((await medHenter(henter, 'POST', sti, { eventorId: 'ikke en lenke' })).status).toBe(400)
    const feil = await medHenter(
      async () => ({ xml: '<StartList />', eventorId: '1', dato: null, kilde: 'arrangør' }),
      'POST',
      sti,
    )
    expect(feil.status).toBe(502)
  })
})

describe('løpsspor', () => {
  const GPX = `<?xml version="1.0"?>
<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg>
  <trkpt lat="58.1234567" lon="8.7654321"><time>2026-06-01T10:00:00Z</time></trkpt>
  <trkpt lat="58.1234999" lon="8.7655000"><time>2026-06-01T10:00:01Z</time></trkpt>
  <trkpt lat="58.1235400" lon="8.7655600"><time>2026-06-01T10:00:02Z</time></trkpt>
</trkseg></trk></gpx>`
  const opp = (filnavn: string, innhold: string | Uint8Array) =>
    fetch(`${base}/api/events/${KODE}/lopsspor?filnavn=${encodeURIComponent(filnavn)}`, {
      method: 'POST',
      headers: { cookie: GODKJENT, 'Content-Type': 'application/octet-stream' },
      body: new Blob([innhold as BlobPart]),
    })

  it('tar imot en GPX-fil og gir alle punktene og fila tilbake', async () => {
    await lagArrangement()
    const svar = await opp('Kari Nordmann.gpx', GPX)
    expect(svar.status).toBe(200)
    const info = await svar.json()
    expect(info).toMatchObject({ navn: 'Kari Nordmann', kilde: 'fil', antall: 3 })

    const liste = await be('GET', `/api/events/${KODE}/lopsspor`)
    expect(liste.body.map((s: { id: string }) => s.id)).toEqual([info.id])

    const { pakkUt, fraBase64 } = await import('../../src/lib/lopsspor.ts')
    const punkter = await be('GET', `/api/events/${KODE}/lopsspor/${info.id}`)
    expect(pakkUt(fraBase64(punkter.body.punkter))).toEqual([
      [58.1234567, 8.7654321, Date.parse('2026-06-01T10:00:00Z')],
      [58.1234999, 8.7655, Date.parse('2026-06-01T10:00:01Z')],
      [58.12354, 8.76556, Date.parse('2026-06-01T10:00:02Z')],
    ])

    const fil = await fetch(`${base}/api/events/${KODE}/lopsspor/${info.id}/fil`, {
      headers: { cookie: GODKJENT },
    })
    expect(fil.status).toBe(200)
    expect(await fil.text()).toBe(GPX)

    expect((await be('DELETE', `/api/events/${KODE}/lopsspor/${info.id}`)).status).toBe(200)
    expect((await be('GET', `/api/events/${KODE}/lopsspor`)).body).toEqual([])
  })

  it('avviser andre filer og filer uten posisjoner', async () => {
    await lagArrangement()
    expect((await opp('kart.ocd', 'x')).status).toBe(415)
    expect((await opp('tom.gpx', '<gpx></gpx>')).status).toBe(422)
  })

  it('slipper ikke inn uten godkjenning', async () => {
    await lagArrangement()
    const svar = await fetch(`${base}/api/events/${KODE}/lopsspor`)
    expect(svar.status).toBe(401)
  })
})

describe('rapportene til karttegneren', () => {
  const objekt = { nøkkel: 12, sym: 506000, type: 2, ang: 0, punkter: [{ x: 100, y: 200, xf: 0, yf: 0 }] }
  const rapport = (endret = '2026-12-01T10:00:00.000Z') => ({
    id: 'rapport-1',
    navn: 'Kartendringer Sommercup',
    opprettet: '2026-12-01T10:00:00.000Z',
    endret,
    poster: [
      {
        nøkkel: 'rev:v1|fil:Original.ocd:1234|borte:12:',
        slag: 'slettet',
        før: objekt,
        kommentar: 'Stien er gjengrodd',
        førKart: { revId: 'v1', navn: 'v1 · Kart.ocd' },
        etterKart: { navn: 'Original.ocd', fil: { navn: 'Original.ocd', størrelse: 1234 } },
        lagtTil: '2026-12-01T10:00:00.000Z',
      },
    ],
  })

  it('lagres, hentes, rettes og slettes', async () => {
    await be('POST', '/api/events', { id: 'ev-rapp', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    expect((await be('GET', `/api/events/${KODE}/kartrapporter`)).body).toEqual([])

    const ny = await be('PUT', `/api/events/${KODE}/kartrapporter/rapport-1`, { rapport: rapport(), av: 'Kari' })
    expect(ny.status).toBe(200)
    expect(ny.body.endretAv).toBe('Kari')
    expect(ny.body.poster[0].etterKart.fil).toEqual({ navn: 'Original.ocd', størrelse: 1234 })

    const liste = await be('GET', `/api/events/${KODE}/kartrapporter`)
    expect(liste.body).toHaveLength(1)

    const rettet = { ...ny.body, poster: [{ ...ny.body.poster[0], kommentar: 'Gjengrodd, fjern den' }] }
    const lagret = await be('PUT', `/api/events/${KODE}/kartrapporter/rapport-1`, {
      rapport: rettet,
      forrige: ny.body.endret,
    })
    expect(lagret.status).toBe(200)
    expect(lagret.body.poster[0].kommentar).toBe('Gjengrodd, fjern den')
    expect(lagret.body.opprettet).toBe('2026-12-01T10:00:00.000Z')

    expect((await be('DELETE', `/api/events/${KODE}/kartrapporter/rapport-1`)).status).toBe(200)
    expect((await be('GET', `/api/events/${KODE}/kartrapporter`)).body).toEqual([])
  })

  it('avviser en lagring som bygger på en eldre utgave', async () => {
    await be('POST', '/api/events', { id: 'ev-rapp', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    const ny = await be('PUT', `/api/events/${KODE}/kartrapporter/rapport-1`, { rapport: rapport() })
    await be('PUT', `/api/events/${KODE}/kartrapporter/rapport-1`, { rapport: ny.body, forrige: ny.body.endret })
    const gammel = await be('PUT', `/api/events/${KODE}/kartrapporter/rapport-1`, {
      rapport: ny.body,
      forrige: ny.body.endret,
    })
    expect(gammel.status).toBe(409)
    expect(gammel.body.code).toBe('endret-av-andre')
    // En ny rapport med en id som finnes, er heller ikke lov uten `forrige`.
    expect((await be('PUT', `/api/events/${KODE}/kartrapporter/rapport-1`, { rapport: rapport() })).status).toBe(409)
  })

  it('avviser en rapport med feil form', async () => {
    await be('POST', '/api/events', { id: 'ev-rapp', shareCode: KODE, title: 'Sommercup 4', eventDate: '2026-08-01' })
    const sti = `/api/events/${KODE}/kartrapporter/rapport-1`
    expect((await be('PUT', sti, { rapport: { ...rapport(), navn: ' ' } })).status).toBe(400)
    expect((await be('PUT', sti, { rapport: { ...rapport(), id: 'annen' } })).status).toBe(400)
    const uten = { ...rapport(), poster: [{ ...rapport().poster[0], før: undefined }] }
    expect((await be('PUT', sti, { rapport: uten })).status).toBe(400)
  })
})

describe('det felles kartutkastet', () => {
  const V1 = '22222222-2222-4222-8222-222222222222'
  const V2 = '33333333-3333-4333-8333-333333333333'
  const kart = (id: string, n: number) => ({ id, eventId: 'ev-kart', kind: 'kart', n, fileName: 'k.ocd', at: '2026-12-29T10:00:00Z', byteLength: 1 })
  const sti = `/api/events/${KODE}/kartutkast/${V1}`
  const stein = { nøkkel: 7, sym: 206000, type: 1, ang: 0, punkter: [{ x: 1, y: 2, xf: 0, yf: 0 }] }
  const spm = (enhet: string, endringer: unknown[] = [], fra = 0) => ({ fra, endringer, enhet, navn: enhet })

  beforeEach(async () => {
    await be('POST', '/api/events', { id: 'ev-kart', shareCode: KODE, title: 'Kart', eventDate: '2026-08-01' })
    await be('POST', `/api/events/${KODE}/revisions`, kart(V1, 1))
    await be('PUT', `/api/events/${KODE}`, { mapRevId: V1 })
  })

  it('går fra den ene til den andre, og sier hvem', async () => {
    const lagt = await be('POST', sti, spm('Kari', [{ id: 'o7', sett: 0, verdi: { objekt: stein } }]))
    expect(lagt.body).toEqual({ seq: 1, rader: [], tatt: [{ id: 'o7', seq: 1 }], avvist: [] })
    const hentet = await be('POST', sti, spm('Ola'))
    expect(hentet.body.rader).toEqual([{ id: 'o7', seq: 1, verdi: { objekt: stein }, av: 'Kari' }])
    expect((await be('POST', sti, spm('Ola', [], 1))).body.rader).toEqual([])
    expect((await be('POST', sti, spm('Kari'))).body.rader[0].min).toBe(true)
  })

  it('tar ikke imot noe når laget bruker en annen kartversjon, og kjenner bare sine egne', async () => {
    await be('POST', `/api/events/${KODE}/revisions`, kart(V2, 2))
    await be('PUT', `/api/events/${KODE}`, { mapRevId: V2 })
    const svar = await be('POST', sti, spm('Kari', [{ id: 'o7', sett: 0, verdi: { objekt: stein } }]))
    expect(svar.body).toEqual({ seq: 0, rader: [], tatt: [], avvist: [], utdatert: true })
    const ukjent = await be('POST', sti.replace(V1, '44444444-4444-4444-8444-444444444444'), spm('Kari'))
    expect(ukjent).toMatchObject({ status: 404, body: { code: 'ukjent-versjon' } })
  })

  it('lukkes av den som har alt, og avviser feil form', async () => {
    await be('POST', sti, spm('Kari', [{ id: 'o7', sett: 0, verdi: { objekt: stein } }]))
    expect((await be('POST', `${sti}/lukk`, { seq: 0, enhet: 'Ola', navn: 'Ola' })).body).toEqual({ ok: false })
    expect((await be('POST', `${sti}/lukk`, { seq: 1, enhet: 'Ola', navn: 'Ola' })).body).toEqual({ ok: true })
    expect((await be('POST', sti, spm('Kari'))).body.lukket).toEqual({ av: 'Ola' })
    await be('POST', `${sti}/lukk`, { åpne: true, enhet: 'Ola', navn: 'Ola' })
    expect((await be('POST', sti, spm('Kari'))).body.lukket).toBeUndefined()
    expect((await be('POST', sti, spm('Kari', [{ id: 'o7', sett: 0, verdi: { objekt: { ...stein, nøkkel: 8 } } }]))).status).toBe(400)
  })
})

describe('sikkerhetsherding', () => {
  it('avviser ugyldig eventId med stitegn eller linjeskift', async () => {
    expect(
      (await be('POST', '/api/events', { id: '..', shareCode: KODE, title: 'Test', eventDate: '2026-08-01' })).status,
    ).toBe(400)
    expect(
      (await be('POST', '/api/events', { id: 'ev\n1', shareCode: KODE, title: 'Test', eventDate: '2026-08-01' })).status,
    ).toBe(400)
  })
})
