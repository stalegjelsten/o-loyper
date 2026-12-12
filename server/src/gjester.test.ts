// @vitest-environment node
//
// Gjestelenkene prøves mot en ekte HTTP-server, som tilgangsnivåene: det er i
// rutene det avgjøres hva en lenke til enkelte løyper får se.
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { byggRuter } from './api.ts'
import { Portvakt } from './auth.ts'
import { Store } from './store.ts'

const KODE = 'ABCD-EFGH'
const EVENT_ID = '11111111-1111-4111-8111-111111111111'
const PASSORD = 'et-passord-til-testene'
const portvakt = new Portvakt(PASSORD)
const EIER = { cookie: `loypelegging_okt=${portvakt.nyØktkode()}` }

let mappe: string
let store: Store
let server: Server
let base: string

beforeEach(async () => {
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-gjest-'))
  store = new Store(mappe)
  const ruter = byggRuter(store, portvakt)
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

type Hoder = Record<string, string>

async function be(
  hoder: Hoder,
  metode: string,
  sti: string,
  kropp?: unknown,
): Promise<{ status: number; body: any; tekst: string; kapsel: string | null }> {
  const binær = kropp instanceof Uint8Array || typeof kropp === 'string'
  const svar = await fetch(`${base}${sti}`, {
    method: metode,
    headers: {
      ...hoder,
      ...(kropp !== undefined && !binær ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(kropp !== undefined ? { body: binær ? (kropp as BodyInit) : JSON.stringify(kropp) } : {}),
  })
  const tekst = await svar.text()
  let body: unknown = null
  try {
    body = tekst ? JSON.parse(tekst) : null
  } catch {
    body = null
  }
  return {
    status: svar.status,
    body,
    tekst,
    kapsel: svar.headers.get('set-cookie')?.split(';')[0] ?? null,
  }
}

const PPEN = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1"><title>Sommercup</title><map kind="OCAD" scale="10000">kart.ocd</map></event>
  <control id="10" kind="start"><location x="0" y="0" /></control>
  <control id="11" kind="normal"><code>31</code><location x="10" y="0" /></control>
  <control id="14" kind="normal"><code>44</code><location x="40" y="0" /></control>
  <control id="13" kind="finish"><location x="50" y="0" /></control>
  <course id="1" kind="normal"><name>Kort</name><first course-control="20" /></course>
  <course id="2" kind="normal"><name>Lang</name><first course-control="30" /></course>
  <course-control id="20" control="10"><next course-control="21" /></course-control>
  <course-control id="21" control="11"><next course-control="23" /></course-control>
  <course-control id="23" control="13" />
  <course-control id="30" control="10"><next course-control="31" /></course-control>
  <course-control id="31" control="14"><next course-control="33" /></course-control>
  <course-control id="33" control="13" />
</course-scribe-event>
`

const post = (id: string, kind: string, code?: string) => ({
  id: `pp:${id}`,
  kind,
  ...(code ? { code } : {}),
  x: 0,
  y: 0,
  descriptions: [],
})

const LØYPE = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  eventId: EVENT_ID,
  kind: 'løype' as const,
  n: 1,
  fileName: 'sommercup.ppen',
  at: '2026-07-01T10:00:00.000Z',
  note: 'Flyttet 44 på Lang',
  event: {
    title: 'Sommercup',
    mapFile: 'kart.ocd',
    mapScale: 10000,
    controls: [post('10', 'start'), post('11', 'normal', '31'), post('14', 'normal', '44'), post('13', 'finish')],
    courses: [
      { id: '1', name: 'Kort', controlIds: ['pp:10', 'pp:11', 'pp:13'], lengthM: 100 },
      { id: '2', name: 'Lang', controlIds: ['pp:10', 'pp:14', 'pp:13'], lengthM: 200 },
    ],
    legs: [],
  },
}

async function lagArrangement() {
  expect(
    (
      await be(EIER, 'POST', '/api/events', {
        id: EVENT_ID,
        shareCode: KODE,
        title: 'Sommercup',
        eventDate: '2026-07-01',
      })
    ).status,
  ).toBe(201)
  expect((await be(EIER, 'POST', `/api/events/${KODE}/revisions`, LØYPE)).status).toBe(201)
  expect(
    (await be(EIER, 'PUT', `/api/events/${KODE}/revisions/${LØYPE.id}/file`, PPEN)).status,
  ).toBe(200)
  expect((await be(EIER, 'PUT', `/api/events/${KODE}`, { courseRevId: LØYPE.id })).status).toBe(200)
}

async function lagLenke(modus: 'kontroll' | 'visning') {
  const svar = await be(EIER, 'POST', `/api/events/${KODE}/gjestelenker`, {
    navn: 'Kari',
    modus,
    løyper: [{ id: '1', navn: 'Kort' }],
  })
  expect(svar.status).toBe(201)
  return svar.body as { id: string; nøkkel: string }
}

describe('gjestelenke', () => {
  beforeEach(lagArrangement)

  it('gir bare løypa i lenka, under lenkas egen id og nøkkel', async () => {
    const lenke = await lagLenke('kontroll')
    const g = `/api/events/${lenke.nøkkel}`

    const arrangement = await be({}, 'GET', g)
    expect(arrangement.status).toBe(200)
    expect(arrangement.body).toMatchObject({ id: lenke.id, shareCode: lenke.nøkkel, courseRevId: LØYPE.id })
    expect(arrangement.tekst).not.toContain(KODE)
    expect(arrangement.tekst).not.toContain(EVENT_ID)

    const liste = await be({}, 'GET', `${g}/revisions`)
    expect(liste.body).toHaveLength(1)
    expect(liste.body[0].event.courses.map((c: { name: string }) => c.name)).toEqual(['Kort'])
    expect(liste.body[0].event.controls.map((c: { id: string }) => c.id)).toEqual(['pp:10', 'pp:11', 'pp:13'])
    expect(liste.body[0].note).toBeUndefined()
    expect(liste.body[0].eventId).toBe(lenke.id)
    expect(liste.body[0].hasFile).toBe(true)

    const fil = await be({}, 'GET', `${g}/revisions/${LØYPE.id}/file`)
    expect(fil.status).toBe(200)
    expect(fil.tekst).toContain('<name>Kort</name>')
    expect(fil.tekst).not.toContain('Lang')
    expect(fil.tekst).not.toContain('<code>44</code>')

    const tilgang = await be({}, 'GET', `${g}/tilgang`)
    expect(tilgang.body).toEqual({
      nivå: 'felt',
      styrt: true,
      bruker: null,
      gjest: { modus: 'kontroll', navn: 'Kari' },
    })
  })

  it('lar en kontrollør føre status bare på postene i løypa', async () => {
    const lenke = await lagLenke('kontroll')
    const g = `/api/events/${lenke.nøkkel}`
    await be(EIER, 'POST', `/api/events/${KODE}/status`, [
      { controlId: 'pp:11', state: 'utsatt' },
      { controlId: 'pp:14', state: 'utsatt' },
    ])

    const sett = await be({}, 'GET', `${g}/status`)
    expect(sett.body.map((s: { controlId: string }) => s.controlId)).toEqual(['pp:11'])

    await be({}, 'POST', `${g}/status`, [
      { controlId: 'pp:11', state: 'kontrollert', at: '2027-01-01T00:00:00.000Z' },
      { controlId: 'pp:14', state: 'kontrollert', at: '2027-01-01T00:00:00.000Z' },
    ])
    const alle = await be(EIER, 'GET', `/api/events/${KODE}/status`)
    const tilstand = Object.fromEntries(
      alle.body.map((s: { controlId: string; state: string }) => [s.controlId, s.state]),
    )
    expect(tilstand['pp:11']).toBe('kontrollert')
    expect(tilstand['pp:14']).toBe('utsatt')
  })

  it('viser kontrolløren bare egne kommentarer, og lar lagets være', async () => {
    const lenke = await lagLenke('kontroll')
    const g = `/api/events/${lenke.nøkkel}`
    const lapp = (id: string, text: string, at: string) => ({
      id,
      eventId: 'hva-som-helst',
      geometry: { type: 'Point', coordinates: [0, 0] },
      text,
      status: 'åpen',
      at,
    })
    const lagets = lapp('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Internt', '2026-07-01T10:00:00.000Z')
    await be(EIER, 'POST', `/api/events/${KODE}/annotations`, [lagets])

    expect((await be({}, 'GET', `${g}/annotations`)).body).toEqual([])

    const egen = lapp('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Post 31 står feil', '2026-07-02T10:00:00.000Z')
    await be({}, 'POST', `${g}/annotations`, [
      egen,
      { ...lagets, text: 'Overskrevet', at: '2027-01-01T00:00:00.000Z' },
    ])

    const sett = await be({}, 'GET', `${g}/annotations`)
    expect(sett.body.map((a: { text: string }) => a.text)).toEqual(['Post 31 står feil'])
    expect(sett.body[0].eventId).toBe(lenke.id)

    const eierSer = await be(EIER, 'GET', `/api/events/${KODE}/annotations`)
    expect(eierSer.body.map((a: { text: string }) => a.text).sort()).toEqual([
      'Internt',
      'Post 31 står feil',
    ])
  })

  it('lar en visningslenke se og skrive ut, men ikke føre noe', async () => {
    const lenke = await lagLenke('visning')
    const g = `/api/events/${lenke.nøkkel}`
    await be(EIER, 'POST', `/api/events/${KODE}/status`, [{ controlId: 'pp:11', state: 'utsatt' }])

    expect((await be({}, 'GET', `${g}/status`)).body).toEqual([])
    expect((await be({}, 'GET', `${g}/revisions/${LØYPE.id}/file`)).status).toBe(200)
    expect((await be({}, 'POST', `${g}/status`, [{ controlId: 'pp:11', state: 'kontrollert' }])).status).toBe(403)
    expect((await be({}, 'POST', `${g}/annotations`, [])).status).toBe(403)
  })

  it('stenger det som ikke er silt for løypene', async () => {
    const lenke = await lagLenke('kontroll')
    const g = `/api/events/${lenke.nøkkel}`
    for (const [metode, sti, kropp] of [
      ['GET', `${g}/iof.xml`],
      ['GET', `${g}/tilganger`],
      ['GET', `${g}/gjestelenker`],
      ['GET', `${g}/klokke/kart`],
      ['POST', `${g}/revisions`, LØYPE],
      ['POST', `${g}/oppgaver`, []],
      ['PUT', `${g}/georef`, {}],
    ] as const) {
      expect((await be({}, metode, sti, kropp)).status, `${metode} ${sti}`).toBe(403)
    }
    expect((await be({}, 'GET', `${g}/oppgaver`)).body).toEqual([])
    expect((await be({}, 'GET', `${g}/spor`)).body).toEqual([])

    // Endringer på arrangementet gjelder ikke, men svaret er fasiten.
    const endre = await be({}, 'PUT', g, { title: 'Kapret', courseRevId: null })
    expect(endre.body.title).toBe('Sommercup')
    expect((await be(EIER, 'GET', `/api/events/${KODE}`)).body.title).toBe('Sommercup')
  })

  it('slipper ikke inn etter at lenka er trukket tilbake', async () => {
    const lenke = await lagLenke('kontroll')
    expect((await be(EIER, 'DELETE', `/api/events/${KODE}/gjestelenker/${lenke.id}`)).status).toBe(200)
    expect((await be({}, 'GET', `/api/events/${lenke.nøkkel}`)).status).toBe(401)
  })

  it('følger endringer i løypene lenka gjelder', async () => {
    const lenke = await lagLenke('kontroll')
    await be(EIER, 'PUT', `/api/events/${KODE}/gjestelenker/${lenke.id}`, {
      navn: 'Kari',
      modus: 'kontroll',
      løyper: [{ id: '2', navn: 'Lang' }],
    })
    const liste = await be({}, 'GET', `/api/events/${lenke.nøkkel}/revisions`)
    expect(liste.body[0].event.courses.map((c: { name: string }) => c.name)).toEqual(['Lang'])
    expect((await be(EIER, 'GET', `/api/events/${KODE}/gjestelenker`)).body[0].løyper).toEqual([
      { id: '2', navn: 'Lang' },
    ])
  })

  it('gir en kapsel som slipper enheten til appen, og ingenting mer', async () => {
    const lenke = await lagLenke('kontroll')
    const feil = await be({}, 'POST', '/api/gjest', { nøkkel: 'ZZZZZ-ZZZZZ-ZZZZZ-ZZZZZ' })
    expect(feil.status).toBe(404)

    const inn = await be({}, 'POST', '/api/gjest', { nøkkel: lenke.nøkkel })
    expect(inn.status).toBe(200)
    const gjest = { cookie: inn.kapsel! }
    expect((await be(gjest, 'GET', '/api/konfig')).status).toBe(200)
    // Kapselen er ingen vei inn til arrangementet på dets egen nøkkel.
    expect((await be(gjest, 'GET', `/api/events/${KODE}`)).status).toBe(401)
  })

  it('krever eier for å lage lenker', async () => {
    expect(
      (await be({}, 'POST', `/api/events/${KODE}/gjestelenker`, { navn: 'X', modus: 'visning', løyper: [{ id: '1' }] }))
        .status,
    ).toBe(401)
    expect(
      (await be(EIER, 'POST', `/api/events/${KODE}/gjestelenker`, { navn: 'X', modus: 'visning', løyper: [] }))
        .status,
    ).toBe(400)
  })
})
