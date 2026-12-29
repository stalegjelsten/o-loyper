// Flyten går gjennom db.ts, og jsdom har ingen IndexedDB.
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CourseRevision, MapRevision } from './revisions'
import type { EventData } from './types'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  vi.resetModules()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

const NØKKEL = 'K7QM2-ZBXR9-TFNP3-AWC4D'
const CONFIG = { url: 'https://server.example.no' }

const tomtLøp = (): EventData => ({
  title: 'Sommercup',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  printScale: 10000,
  controls: [
    { id: 'c1', kind: 'normal', code: '31', x: 100, y: 100, descriptions: [] },
    { id: 'c2', kind: 'normal', code: '32', x: 200, y: 200, descriptions: [] },
  ],
  courses: [],
  legs: [],
})

const løyperev = (): CourseRevision => ({
  id: '11111111-1111-4111-8111-111111111111',
  eventId: 'ev1',
  kind: 'løype',
  n: 1,
  fileName: 'sommercup.ppen',
  at: '2026-07-01T10:00:00.000Z',
  event: tomtLøp(),
})

const kartrev = (): MapRevision => ({
  id: '22222222-2222-4222-8222-222222222222',
  eventId: 'ev1',
  kind: 'kart',
  n: 1,
  fileName: 'heimby.ocd',
  at: '2026-07-01T10:00:00.000Z',
  byteLength: 4,
})

/** Det serveren ser i en versjon: løypa er borte i den slanke lista, og et kart har ingen. */
type Serverrevisjon = { id: string; event?: unknown }

/**
 * En server som svarer fra minnet.
 *
 * `server.ts` bruker `fetch` for alt annet enn opplasting av filer, som går
 * gjennom `XMLHttpRequest` for å få framdrift. Begge må derfor stubbes for at
 * flyten skal kunne kjøres her.
 */
function fakeServer(opts: { arrangement?: Record<string, unknown> } = {}) {
  const filer = new Map<string, ArrayBuffer>()
  const revisjoner: Serverrevisjon[] = []
  let arrangement = opts.arrangement ?? null
  const opplastet: string[] = []
  /** Hvordan lista er spurt om: «slank» eller «full». */
  const listekall: string[] = []
  /** Id-ene som er hentet enkeltvis, med løypa i. */
  const enkeltkall: string[] = []

  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const sti = new URL(url).pathname
      const svar = (kropp: unknown, status = 200) =>
        new Response(JSON.stringify(kropp), { status })

      if (sti === '/api/helse') return svar({ ok: true })

      if (sti.endsWith('/file')) {
        const id = sti.split('/').at(-2)!
        const innhold = filer.get(id)
        if (!innhold) return svar({ error: 'Versjonen har ingen fil.' }, 404)
        return new Response(innhold, {
          status: 200,
          headers: { 'content-length': String(innhold.byteLength) },
        })
      }

      if (sti.endsWith('/revisions')) {
        if (init?.method === 'POST') {
          const rev = JSON.parse(init.body as string) as Serverrevisjon
          revisjoner.push(rev)
          return svar(rev, 201)
        }
        // Som serveren: `?slank=1` utelater løypa. Testene skal merke det med én
        // gang om appen begynner å lese `event` rett fra lista igjen.
        const slank = new URL(url).searchParams.get('slank') === '1'
        listekall.push(slank ? 'slank' : 'full')
        return svar(
          revisjoner.map(({ event, ...rest }) => ({
            ...rest,
            ...(slank ? {} : { event }),
            hasFile: filer.has(rest.id),
          })),
        )
      }

      // Én revisjon i sin helhet.
      const enkel = sti.match(/\/revisions\/([^/]+)$/)
      if (enkel) {
        const rev = revisjoner.find((r) => r.id === enkel[1])
        if (!rev) return svar({ error: 'Ukjent versjon.' }, 404)
        enkeltkall.push(enkel[1])
        return svar({ ...rev, hasFile: filer.has(rev.id) })
      }

      if (sti === '/api/events' && init?.method === 'POST') {
        arrangement = {
          ...(JSON.parse(init.body as string) as Record<string, unknown>),
          courseRevId: null,
          mapRevId: null,
          controlCount: 0,
          updatedAt: '2026-07-01T10:00:00.000Z',
        }
        return svar(arrangement, 201)
      }

      if (sti.startsWith('/api/events/')) {
        if (init?.method === 'PUT') {
          arrangement = {
            ...arrangement,
            ...(JSON.parse(init.body as string) as Record<string, unknown>),
          }
          return svar(arrangement)
        }
        if (!arrangement) {
          return svar({ error: 'Ukjent delingsnøkkel.', code: 'ukjent-nøkkel' }, 404)
        }
        return svar(arrangement)
      }

      return svar({ error: 'Ukjent adresse.' }, 404)
    }),
  )

  // Opplasting går gjennom XMLHttpRequest, for framdriften.
  class FakeXhr {
    status = 200
    responseText = '{}'
    upload = { onprogress: null as ((e: ProgressEvent) => void) | null }
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    onabort: (() => void) | null = null
    #id = ''

    open(_metode: string, url: string) {
      this.#id = new URL(url).pathname.split('/').at(-2)!
    }
    setRequestHeader() {}
    send(kropp: ArrayBuffer) {
      filer.set(this.#id, kropp)
      opplastet.push(this.#id)
      this.upload.onprogress?.({
        lengthComputable: true,
        loaded: kropp.byteLength,
        total: kropp.byteLength,
      } as ProgressEvent)
      this.onload?.()
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeXhr)

  return {
    filer,
    revisjoner,
    opplastet,
    listekall,
    enkeltkall,
    get arrangement() {
      return arrangement
    },
    /** Som når en annen i laget har sendt opp en versjon og tatt den i bruk. */
    settArrangement(felt: Record<string, unknown>) {
      arrangement = { ...arrangement, ...felt }
    },
  }
}

describe('deling av kart og løyper', () => {
  it('laster opp begge filene og peker på dem til slutt', async () => {
    const db = await import('./db')
    const { delArrangement } = await import('./deltarrangement')
    const fjern = fakeServer()

    const stored = await db.createEvent({
      title: 'Sommercup',
      eventDate: '2026-08-01',
      event: tomtLøp(),
      courseFileName: 'sommercup.ppen',
      courseBuffer: new Uint8Array([1, 2, 3]).buffer,
      mapFileName: 'heimby.ocd',
      mapBuffer: new Uint8Array([4, 5, 6, 7]).buffer,
    })
    const revisjoner = await db.listRevisions(stored.id)
    const løype = revisjoner.find((r) => r.kind === 'løype') as CourseRevision
    const kart = revisjoner.find((r) => r.kind === 'kart') as MapRevision

    const nøkkel = await delArrangement(CONFIG, {
      stored,
      courseRevision: løype,
      mapRevision: kart,
    })

    expect(nøkkel).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){3}$/)
    // Begge filene skal ligge der, ikke bare metadataene.
    expect(fjern.opplastet).toEqual([løype.id, kart.id])
    expect(new Uint8Array(fjern.filer.get(kart.id)!)).toEqual(
      new Uint8Array([4, 5, 6, 7]),
    )
    // Peket settes til slutt, når filene faktisk er der.
    expect(fjern.arrangement).toMatchObject({
      courseRevId: løype.id,
      mapRevId: kart.id,
      controlCount: 2,
    })
  })

  it('gjenbruker nøkkelen når delingen tas opp igjen', async () => {
    const db = await import('./db')
    const { delArrangement } = await import('./deltarrangement')
    fakeServer({
      arrangement: {
        id: 'ev-igjen',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: null,
        mapRevId: null,
        controlCount: 0,
        updatedAt: '2026-07-01T10:00:00.000Z',
      },
    })

    // En opplasting som røk halvveis etterlater nøkkelen på arrangementet.
    // Neste forsøk skal fortsette på den, ikke lage en ny som de andre i laget
    // måtte fått utdelt på nytt.
    await db.saveEvent({
      id: 'ev-igjen',
      title: 'Sommercup',
      eventDate: '2026-08-01',
      courseRevId: løyperev().id,
      mapRevId: kartrev().id,
      controlCount: 2,
      shareCode: NØKKEL,
      createdAt: '2026-07-01T10:00:00.000Z',
      updatedAt: '2026-07-01T10:00:00.000Z',
    })
    await db.addMapRevision('ev-igjen', {
      fileName: 'heimby.ocd',
      buffer: new Uint8Array([4, 5, 6, 7]).buffer,
    })
    const kart = (await db.listRevisions('ev-igjen')).find(
      (r) => r.kind === 'kart',
    ) as MapRevision

    const nøkkel = await delArrangement(CONFIG, {
      stored: (await db.getEvent('ev-igjen'))!,
      courseRevision: løyperev(),
      mapRevision: kart,
    })

    expect(nøkkel).toBe(NØKKEL)
  })

  it('nekter å dele uten kartfila på enheten', async () => {
    const db = await import('./db')
    const { delArrangement } = await import('./deltarrangement')
    fakeServer()

    // Kartrevisjonen finnes, men fila er borte. Uten den ville de andre fått en
    // deling som så vellykket ut og endte i en tom skjerm.
    await expect(
      delArrangement(CONFIG, {
        stored: {
          id: 'ev1',
          title: 'Sommercup',
          eventDate: '2026-08-01',
          courseRevId: løyperev().id,
          mapRevId: kartrev().id,
          controlCount: 2,
          createdAt: '2026-07-01T10:00:00.000Z',
          updatedAt: '2026-07-01T10:00:00.000Z',
        },
        courseRevision: løyperev(),
        mapRevision: kartrev(),
      }),
    ).rejects.toThrow(/Fant ikke kartfila/)
    expect(await db.listEvents()).toEqual([])
  })
})

describe('å bli med fra en nøkkel', () => {
  /** Server med et ferdig delt arrangement, klart til å hentes. */
  async function deltServer() {
    const fjern = fakeServer({
      arrangement: {
        id: 'ev-delt',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: løyperev().id,
        mapRevId: kartrev().id,
        controlCount: 2,
        updatedAt: '2026-07-01T10:00:00.000Z',
      },
    })
    fjern.revisjoner.push(løyperev(), kartrev())
    fjern.filer.set(løyperev().id, new Uint8Array([1, 2, 3]).buffer)
    fjern.filer.set(kartrev().id, new Uint8Array([4, 5, 6, 7]).buffer)
    return fjern
  }

  it('krever at kontrollen gjøres av en annen', async () => {
    // Den som blir med på en delingsnøkkel, er per definisjon i et lag, og da
    // er kontrollen noe en annen kan ta. Se lib/annen.ts.
    const db = await import('./db')
    const { KONTROLLTRINN } = await import('./annen')
    const { hentDeltArrangement } = await import('./deltarrangement')
    await deltServer()

    await hentDeltArrangement(CONFIG, NØKKEL)

    expect((await db.getEvent('ev-delt'))?.kontrollAvAnnen).toEqual(
      KONTROLLTRINN,
    )
  })

  it('henter kart og løyper, og beholder id-ene', async () => {
    const db = await import('./db')
    const { hentDeltArrangement } = await import('./deltarrangement')
    await deltServer()

    const hentet = await hentDeltArrangement(CONFIG, NØKKEL)

    expect(hentet).toEqual({ id: 'ev-delt', nytt: true, title: 'Sommercup' })

    // Id-ene må være de samme hos alle: status er nøklet på arrangement-id, og
    // versjonsnummeret skal bety det samme fra telefon til telefon.
    const stored = await db.getEvent('ev-delt')
    expect(stored).toMatchObject({
      courseRevId: løyperev().id,
      mapRevId: kartrev().id,
      shareCode: NØKKEL,
      controlCount: 2,
    })

    const kart = await db.getMap(kartrev().id)
    expect(new Uint8Array(kart!.buffer)).toEqual(new Uint8Array([4, 5, 6, 7]))
    // Løypefila tas vare på i original form, så versjonen kan lastes ned igjen.
    expect(await db.getCourseFile(løyperev().id)).toBeDefined()
  })

  it('melder framdrift underveis, så nedlastingen ikke ser ut som en frossen app', async () => {
    const { hentDeltArrangement } = await import('./deltarrangement')
    await deltServer()

    const steg: string[] = []
    await hentDeltArrangement(CONFIG, NØKKEL, (f) => steg.push(f.steg))

    expect(steg).toContain('Laster ned kartet …')
  })

  it('laster ikke ned på nytt når arrangementet alt ligger på enheten', async () => {
    const db = await import('./db')
    const { hentDeltArrangement } = await import('./deltarrangement')
    const fjern = await deltServer()

    await hentDeltArrangement(CONFIG, NØKKEL)
    const førstegang = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls
      .length

    const igjen = await hentDeltArrangement(CONFIG, NØKKEL)

    expect(igjen.nytt).toBe(false)
    // Bare oppslaget, ingen ny nedlasting av kartet.
    expect(
      (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length,
    ).toBeLessThan(førstegang + 4)
    expect(fjern.filer.size).toBe(2)
    expect((await db.getEvent('ev-delt'))!.shareCode).toBe(NØKKEL)
  })

  it('sier fra når nøkkelen er ukjent', async () => {
    const { hentDeltArrangement } = await import('./deltarrangement')
    fakeServer()

    await expect(hentDeltArrangement(CONFIG, NØKKEL)).rejects.toThrow(
      /Fant ingen arrangement/,
    )
  })

  it('ber om filene når arrangementet er opprettet uten dem, og deler dem under samme id og nøkkel', async () => {
    // Opprettet i arrangørsystemet: arrangementet finnes, men uten løypefil og kart.
    const db = await import('./db')
    const { delArrangement, hentDeltArrangement, TomtDeltArrangement } =
      await import('./deltarrangement')
    const fjern = fakeServer({
      arrangement: {
        id: 'ev-tomt',
        shareCode: NØKKEL,
        title: 'Nattcup 1',
        eventDate: '2027-10-01',
        courseRevId: null,
        mapRevId: null,
        controlCount: 0,
        updatedAt: '2026-09-30T10:00:00.000Z',
      },
    })

    const feil = await hentDeltArrangement(CONFIG, NØKKEL).catch((e) => e)
    expect(feil).toBeInstanceOf(TomtDeltArrangement)
    expect(feil.arrangement).toEqual({
      id: 'ev-tomt',
      title: 'Nattcup 1',
      eventDate: '2027-10-01',
      nøkkel: NØKKEL,
      plan: null,
      postregister: null,
    })

    // Filene lastes opp med arrangementets egen id og nøkkel.
    const stored = await db.createEvent({
      title: 'Nattcup 1',
      eventDate: '2027-10-01',
      event: tomtLøp(),
      courseFileName: 'nattcup.ppen',
      courseBuffer: new Uint8Array([1, 2, 3]).buffer,
      mapFileName: 'skogen.ocd',
      mapBuffer: new Uint8Array([4, 5, 6, 7]).buffer,
      id: feil.arrangement.id,
      shareCode: feil.arrangement.nøkkel,
    })
    expect(stored).toMatchObject({ id: 'ev-tomt', shareCode: NØKKEL })
    const revisjoner = await db.listRevisions(stored.id)
    const løype = revisjoner.find((r) => r.kind === 'løype') as CourseRevision
    const kart = revisjoner.find((r) => r.kind === 'kart') as MapRevision

    const nøkkel = await delArrangement(CONFIG, {
      stored,
      courseRevision: løype,
      mapRevision: kart,
    })

    expect(nøkkel).toBe(NØKKEL)
    expect(fjern.opplastet).toEqual([løype.id, kart.id])
    expect(fjern.arrangement).toMatchObject({
      id: 'ev-tomt',
      courseRevId: løype.id,
      mapRevId: kart.id,
    })
  })

  it('sier fra når kartet ikke er lastet opp ennå', async () => {
    const { hentDeltArrangement } = await import('./deltarrangement')
    const fjern = fakeServer({
      arrangement: {
        id: 'ev-halv',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: løyperev().id,
        mapRevId: kartrev().id,
        controlCount: 2,
        updatedAt: '2026-07-01T10:00:00.000Z',
      },
    })
    // Revisjonene er meldt inn, men kartfila kom aldri fram.
    fjern.revisjoner.push(løyperev(), kartrev())

    await expect(hentDeltArrangement(CONFIG, NØKKEL)).rejects.toThrow(
      /Kartfila mangler på serveren/,
    )
  })
})

describe('versjoner etter den første delingen', () => {
  /** En løype med én post flyttet, som versjon 2 av samme løype. */
  const flyttetLøp = (): EventData => ({
    ...tomtLøp(),
    controls: [
      { id: 'c1', kind: 'normal', code: '31', x: 140, y: 100, descriptions: [] },
      { id: 'c2', kind: 'normal', code: '32', x: 200, y: 200, descriptions: [] },
    ],
  })

  /**
   * En enhet som har delt arrangementet, slik det står rett etter delingen:
   * versjon 1 av løype og kart ligger både her og på serveren.
   */
  async function deltHerfra() {
    const db = await import('./db')
    const { delArrangement } = await import('./deltarrangement')
    const fjern = fakeServer()

    const stored = await db.createEvent({
      title: 'Sommercup',
      eventDate: '2026-08-01',
      event: tomtLøp(),
      courseFileName: 'sommercup.ppen',
      courseBuffer: new Uint8Array([1, 2, 3]).buffer,
      mapFileName: 'heimby.ocd',
      mapBuffer: new Uint8Array([4, 5, 6, 7]).buffer,
    })
    const revisjoner = await db.listRevisions(stored.id)
    const løype = revisjoner.find((r) => r.kind === 'løype') as CourseRevision
    const kart = revisjoner.find((r) => r.kind === 'kart') as MapRevision

    const nøkkel = await delArrangement(CONFIG, {
      stored,
      courseRevision: løype,
      mapRevision: kart,
    })
    await db.saveEvent({ ...(await db.getEvent(stored.id))!, shareCode: nøkkel })

    return { db, fjern, nøkkel, stored, løype, kart }
  }

  it('sender opp en versjon laget av feltrettelser, og flytter lagets pek', async () => {
    const { db, fjern, nøkkel, stored, løype, kart } = await deltHerfra()
    const { synkRevisjoner } = await import('./deltarrangement')

    // Løypeleggeren skriver rettelsene inn i løypa. En slik versjon har ingen
    // fil, bare den tolkede løypa.
    const v2 = await db.addCourseRevision(stored.id, {
      fileName: 'sommercup.ppen',
      event: flyttetLøp(),
      by: 'Ståle G.',
      note: 'Flyttet 31 etter befaring',
      source: 'app',
    })
    await db.saveEvent({ ...(await db.getEvent(stored.id))!, courseRevId: v2.id })

    const resultat = await synkRevisjoner(CONFIG, nøkkel, stored.id)

    expect(resultat.sendte.map((r) => r.id)).toEqual([v2.id])
    expect(resultat.nye).toEqual([])
    // Peket må flyttes, ellers ville de andre lastet ned versjon 1 for alltid.
    expect(fjern.arrangement).toMatchObject({
      courseRevId: v2.id,
      controlCount: 2,
    })
    // Ingen ny fil opp: bare de to fra selve delingen.
    expect(fjern.opplastet).toEqual([løype.id, kart.id])
  })

  it('sender ikke opp forhistorien enheten hadde før delingen', async () => {
    const db = await import('./db')
    const { delArrangement, synkRevisjoner } = await import('./deltarrangement')
    const fjern = fakeServer()

    const stored = await db.createEvent({
      title: 'Sommercup',
      eventDate: '2026-08-01',
      event: tomtLøp(),
      courseFileName: 'sommercup.ppen',
      courseBuffer: new Uint8Array([1, 2, 3]).buffer,
      mapFileName: 'heimby.ocd',
      mapBuffer: new Uint8Array([4, 5, 6, 7]).buffer,
    })
    const v1 = (await db.listRevisions(stored.id)).find(
      (r) => r.kind === 'løype',
    ) as CourseRevision
    const kart = (await db.listRevisions(stored.id)).find(
      (r) => r.kind === 'kart',
    ) as MapRevision

    // Arrangementet ble delt først da versjon 2 var den som gjaldt.
    const v2 = await db.addCourseRevision(stored.id, {
      fileName: 'sommercup.ppen',
      event: flyttetLøp(),
      buffer: new Uint8Array([8, 9]).buffer,
    })
    const nøkkel = await delArrangement(CONFIG, {
      stored: { ...stored, courseRevId: v2.id },
      courseRevision: v2,
      mapRevision: kart,
    })
    await db.saveEvent({
      ...(await db.getEvent(stored.id))!,
      shareCode: nøkkel,
      courseRevId: v2.id,
    })

    const resultat = await synkRevisjoner(CONFIG, nøkkel, stored.id)

    // Versjon 1 er eldre enn det laget har, og er ikke lagets sak. Ville den
    // blitt sendt, ville hver enhet lastet opp sin egen forhistorie i gamle
    // kartfiler på åtte megabyte stykket.
    expect(resultat.sendte).toEqual([])
    expect(fjern.revisjoner.map((r) => r.id)).not.toContain(v1.id)
  })

  /**
   * En enhet som ble med i delingen, og som nå får en nyere versjon fra
   * løypeleggeren. `hentDeltArrangement` gir enheten versjon 1.
   */
  async function bleMedOgFikkV2(
    opts: { medFil?: boolean; ekstra?: Record<string, unknown> } = {},
  ) {
    const db = await import('./db')
    const { hentDeltArrangement } = await import('./deltarrangement')

    const fjern = fakeServer({
      arrangement: {
        id: 'ev-delt',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: løyperev().id,
        mapRevId: kartrev().id,
        controlCount: 2,
        updatedAt: '2026-07-01T10:00:00.000Z',
        ...opts.ekstra,
      },
    })
    fjern.revisjoner.push(løyperev(), kartrev())
    fjern.filer.set(løyperev().id, new Uint8Array([1, 2, 3]).buffer)
    fjern.filer.set(kartrev().id, new Uint8Array([4, 5, 6, 7]).buffer)

    await hentDeltArrangement(CONFIG, NØKKEL)

    const v2: CourseRevision = {
      id: '33333333-3333-4333-8333-333333333333',
      eventId: 'ev-delt',
      kind: 'løype',
      n: 2,
      fileName: 'sommercup.ppen',
      by: 'Ståle G.',
      note: 'Flyttet 31 etter befaring',
      at: '2026-07-02T09:00:00.000Z',
      event: flyttetLøp(),
    }
    fjern.revisjoner.push(v2)
    if (opts.medFil) fjern.filer.set(v2.id, new Uint8Array([8, 9]).buffer)
    fjern.settArrangement({ courseRevId: v2.id })

    return { db, fjern, v2 }
  }

  it('henter inn versjonen laget har gått over til, og tar den i bruk', async () => {
    const { db, v2 } = await bleMedOgFikkV2({ medFil: true })
    const { synkRevisjoner } = await import('./deltarrangement')

    const resultat = await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    expect(resultat.nye.map((r) => r.id)).toEqual([v2.id])
    expect(resultat.ibruk.map((r) => r.id)).toEqual([v2.id])
    // Peket skrives i basen, ikke bare i appen: byttet skal stå selv om appen
    // blir lukket i samme øyeblikk.
    expect((await db.getEvent('ev-delt'))!.courseRevId).toBe(v2.id)
    // Den nye løypa må være med i sin helhet, ikke bare som en linje i lista.
    const lokal = await db.getCourseRevision(v2.id)
    expect(lokal!.event.controls[0].x).toBe(140)
    expect(lokal!.note).toBe('Flyttet 31 etter befaring')
    // Originalfila følger med når den finnes, så versjonen kan lastes ned igjen.
    expect(await db.getCourseFile(v2.id)).toBeDefined()
  })

  it('tar vare på postregisteret fra arrangørsystemet når det er endret', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const register = { system: 'emitag', units: [{ code: '31', avvik: 'Sprukket display', opptatt: null }] }

    // En server fra før registeret fantes sender ikke feltet, og ingenting skjer.
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect((await db.getEvent('ev-delt'))!.postregister).toBeUndefined()

    fjern.settArrangement({ postregister: register })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await db.getEvent('ev-delt'))!.postregister).toEqual(register)
    // Uendret register er ingen endring, så appen ikke leser inn på nytt hver synk.
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Klasseplanen følger samme vei, så en ny løypefil kan holdes opp mot den.
    const plan = { courses: [{ name: 'Løype 1', classes: ['H 21-'], level: 'A' }], sprint: false }
    fjern.settArrangement({ plan })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await db.getEvent('ev-delt'))!.plan).toEqual(plan)
    expect((await db.getEvent('ev-delt'))!.postregister).toEqual(register)
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Registeret er tatt bort i arrangørsystemet (løpet er koblet fra).
    fjern.settArrangement({ postregister: null })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await db.getEvent('ev-delt'))!.postregister).toBeNull()
  })

  it('sender kartopplysninger som er endret her, og tar imot lagets ellers', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!

    // En server fra før feltet fantes sender det ikke, og ingenting skjer.
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect((await lagret()).kartinfo).toBeUndefined()

    // En annen i laget har fylt dem inn.
    fjern.settArrangement({ kartinfo: { navn: 'Grimevann', ekvidistanse: '5' } })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).kartinfo).toEqual({ navn: 'Grimevann', ekvidistanse: '5' })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Endret her uten dekning: det som er usendt går foran serverens utgave.
    await db.saveEvent({
      ...(await lagret()),
      kartinfo: { navn: 'Grimevann', revidert: '2025', ekvidistanse: '5' },
      kartinfoUsendt: true,
    })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect(fjern.arrangement!.kartinfo).toEqual({ navn: 'Grimevann', revidert: '2025', ekvidistanse: '5' })
    expect((await lagret()).kartinfoUsendt).toBeUndefined()
    expect((await lagret()).kartinfo!.revidert).toBe('2025')

    // Tømt her blir tømt for laget.
    await db.saveEvent({ ...(await lagret()), kartinfo: null, kartinfoUsendt: true })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.kartinfo).toBeNull()
  })

  it('synker arbeidsområdet (kartkropp) begge veier', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!

    // En annen i laget har satt arbeidsområdet.
    const kropp = { minX: 10, minY: 20, maxX: 110, maxY: 90 }
    fjern.settArrangement({ kartkropp: kropp })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).kartkropp).toEqual(kropp)
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Endret her uten dekning: det som er usendt går foran serverens utgave.
    const nyKropp = { minX: 0, minY: 0, maxX: 200, maxY: 150 }
    await db.saveEvent({
      ...(await lagret()),
      kartkropp: nyKropp,
      kartkroppUsendt: true,
    })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect(fjern.arrangement!.kartkropp).toEqual(nyKropp)
    expect((await lagret()).kartkroppUsendt).toBeUndefined()

    // Nullstilt til hele kartet.
    await db.saveEvent({ ...(await lagret()), kartkropp: null, kartkroppUsendt: true })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.kartkropp).toBeNull()
  })

  it('deler fargene i kartet: sender det som er endret her, og tar imot lagets ellers', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!

    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect((await lagret()).kartfarger).toBeUndefined()

    // En annen i laget har dempet det grønne.
    fjern.settArrangement({ kartfarger: { '7': { styrke: 0.6 } } })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).kartfarger).toEqual({ '7': { styrke: 0.6 } })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Endret her: går foran serverens utgave, og merket tas bort.
    await db.saveEvent({
      ...(await lagret()),
      kartfarger: { '7': { styrke: 0.5 }, '9': { cmyk: [0, 20, 60, 0] } },
      kartfargerUsendt: true,
    })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect(fjern.arrangement!.kartfarger).toEqual({ '7': { styrke: 0.5 }, '9': { cmyk: [0, 20, 60, 0] } })
    expect((await lagret()).kartfargerUsendt).toBeUndefined()

    // Tilbake til kartfilas farger her blir det for laget også.
    const { kartfarger: _bort, ...uten } = await lagret()
    await db.saveEvent({ ...uten, kartfargerUsendt: true })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.kartfarger).toBeNull()

    // Og når laget går tilbake, forsvinner justeringen her.
    fjern.settArrangement({ kartfarger: { '7': { styrke: 0.6 } } })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    fjern.settArrangement({ kartfarger: null })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).kartfarger).toBeUndefined()
  })

  it('den som blir med, får modulene laget bruker', async () => {
    const { db } = await bleMedOgFikkV2({ ekstra: { moduler: ['poster', 'spesialkart'] } })
    expect((await db.getEvent('ev-delt'))!.moduler).toEqual(['poster', 'spesialkart'])
  })

  it('deler modulene: sender det som er endret her, og tar imot lagets ellers', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!

    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect((await lagret()).moduler).toBeUndefined()

    // En annen i laget har tatt bort løypeleggingen.
    fjern.settArrangement({ moduler: ['kart', 'poster'] })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).moduler).toEqual(['kart', 'poster'])
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Endret her: går foran serverens, og merket tas bort.
    await db.saveEvent({ ...(await lagret()), moduler: ['poster', 'løyper'], modulerUsendt: true })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect(fjern.arrangement!.moduler).toEqual(['poster', 'løyper'])
    expect((await lagret()).modulerUsendt).toBeUndefined()

    // Laget går tilbake til alle: valget forsvinner her også.
    fjern.settArrangement({ moduler: null })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).moduler).toBeUndefined()
  })

  it('deler postmarkeringen: den som blir med får den, og den siste som sender, vinner', async () => {
    const { db, fjern } = await bleMedOgFikkV2({ ekstra: { postmarkering: 'emitag' } })
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!
    expect((await lagret()).postmarkering).toBe('emitag')

    fjern.settArrangement({ postmarkering: 'ekt' })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).postmarkering).toBe('ekt')

    await db.saveEvent({ ...(await lagret()), postmarkering: 'merkebånd', postmarkeringUsendt: true })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect(fjern.arrangement!.postmarkering).toBe('merkebånd')
    expect((await lagret()).postmarkeringUsendt).toBeUndefined()
  })

  it('den som blir med, får trinnene laget bruker', async () => {
    const { db } = await bleMedOgFikkV2({
      ekstra: {
        trinnoppsett: {
          steg: ['planlagt', 'utsatt', 'kontrollert'],
          kontrollAvAnnen: ['kontrollert'],
          streng: true,
        },
      },
    })
    const lagret = (await db.getEvent('ev-delt'))!
    expect(lagret.steg).toEqual(['planlagt', 'utsatt', 'kontrollert'])
    expect(lagret.kontrollAvAnnen).toEqual(['kontrollert'])
    expect(lagret.strengForAlle).toBe(true)
  })

  it('deler navnet og datoen: det som er endret her sendes, ellers tas lagets inn', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!
    fjern.settArrangement({ navnEndret: '2026-07-02T10:00:00.000Z' })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    // En annen enhet har byttet navn og dato.
    fjern.settArrangement({ title: 'Nytt navn', eventDate: '2026-08-08' })
    const før = (await lagret()).updatedAt
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect(await lagret()).toMatchObject({
      title: 'Nytt navn',
      eventDate: '2026-08-08',
      updatedAt: før,
    })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Endret her: går foran serverens, og merket tas bort. Datoen er ikke rørt.
    await db.saveEvent({ ...(await lagret()), title: 'Mitt navn', tittelUsendt: true })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement).toMatchObject({ title: 'Mitt navn', eventDate: '2026-08-08' })
    expect((await lagret()).title).toBe('Mitt navn')
    expect((await lagret()).tittelUsendt).toBeUndefined()
  })

  it('sender et navn som ble byttet før navnet ble synket, men aldri et gammelt navn tilbake', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner, taImotNavn } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!
    const gammelt = (await lagret()).title

    // En server fra før feltet fantes, sier ingenting: begge navnene står.
    await db.saveEvent({ ...(await lagret()), title: 'Byttet her' })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.title).toBe(gammelt)
    expect((await lagret()).title).toBe('Byttet her')

    // Aldri endret på serveren: byttet uten merke sendes.
    fjern.settArrangement({ navnEndret: null })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.title).toBe('Byttet her')
    expect((await lagret()).title).toBe('Byttet her')

    // En annen enhet står med det gamle navnet: den tar det nye.
    fjern.settArrangement({ navnEndret: '2026-07-02T10:00:00.000Z' })
    await db.saveEvent({ ...(await lagret()), title: gammelt })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.title).toBe('Byttet her')
    expect((await lagret()).title).toBe('Byttet her')

    // Startsida tar navnet fra lista, men ikke over et bytte som venter.
    const fraLista = {
      id: 'ev-delt',
      title: 'Fra lista',
      eventDate: (await lagret()).eventDate,
      navnEndret: '2026-07-03T10:00:00.000Z',
    }
    expect(await taImotNavn([{ ...fraLista, navnEndret: undefined }])).toBe(false)
    expect(await taImotNavn([fraLista, { ...fraLista, id: 'ukjent' }])).toBe(true)
    expect((await lagret()).title).toBe('Fra lista')
    await db.saveEvent({ ...(await lagret()), title: 'Venter', tittelUsendt: true })
    expect(await taImotNavn([fraLista])).toBe(false)
    expect((await lagret()).title).toBe('Venter')
  })

  it('tar lagets navn tilbake når serveren ikke tar imot byttet', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const server = await import('./server')
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!
    fjern.settArrangement({ navnEndret: null })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    const lagets = fjern.arrangement!.title as string

    // Uten retten står feltet som det er, og svaret er fasiten.
    const send = vi
      .spyOn(server, 'oppdaterArrangement')
      .mockImplementation(async () => fjern.arrangement as never)
    await db.saveEvent({ ...(await lagret()), title: 'Uten rett' })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).title).toBe(lagets)
    // Og det spørres ikke på nytt ved neste synk.
    send.mockClear()
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(send).not.toHaveBeenCalled()
  })

  it('deler trinnoppsettet: enhetens står til noen sender, så har laget det samme', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!

    // Ingen har sendt noe: det enheten har satt selv, blir stående.
    await db.saveEvent({ ...(await lagret()), steg: ['planlagt', 'utsatt'] })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)
    expect((await lagret()).steg).toEqual(['planlagt', 'utsatt'])
    expect(fjern.arrangement!.trinnoppsett ?? null).toBeNull()

    // Løypeleggeren har valgt trinn og krever koden av alle.
    fjern.settArrangement({
      trinnoppsett: {
        steg: ['planlagt', 'utsatt', 'kontrollert', 'prøveløpt'],
        kontrollAvAnnen: ['kontrollert'],
        streng: true,
      },
    })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).steg).toEqual(['planlagt', 'utsatt', 'kontrollert', 'prøveløpt'])
    expect((await lagret()).kontrollAvAnnen).toEqual(['kontrollert'])
    expect((await lagret()).strengForAlle).toBe(true)
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Endret her: går foran serverens, og merket tas bort.
    await db.saveEvent({
      ...(await lagret()),
      steg: ['planlagt', 'utsatt', 'kontrollert'],
      strengForAlle: false,
      trinnoppsettUsendt: true,
    })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.trinnoppsett).toEqual({
      steg: ['planlagt', 'utsatt', 'kontrollert'],
      kontrollAvAnnen: ['kontrollert'],
      streng: false,
    })
    expect((await lagret()).trinnoppsettUsendt).toBeUndefined()
  })

  it('deler løperlistene med laget', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    const kari = { id: 'r1', navn: 'Kari', gafling: 'A' }

    await db.saveEvent({ ...(await lagret()), løperlister: { '1': [kari] }, løperlisterUsendt: true })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.løperlister).toEqual({ '1': [kari] })
    expect((await lagret()).løperlisterUsendt).toBeUndefined()

    fjern.settArrangement({ løperlister: { '1': [{ ...kari, gafling: 'B' }] } })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).løperlister).toEqual({ '1': [{ ...kari, gafling: 'B' }] })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // En annen har tømt lista.
    fjern.settArrangement({ løperlister: null })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(await lagret()).not.toHaveProperty('løperlister')
  })

  it('deler utgavene og utskriftsinnstillingene med klubben, og lar trykket på enheten stå', async () => {
    const { db, fjern } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    const lagret = async () => (await db.getEvent('ev-delt'))!
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    const utgave = (navn: string) => ({
      id: 'ua',
      navn,
      valg: { løypeId: '1', målestokk: 7500, papir: 'a4-liggende' as const, lilla: 'under' as const },
    })
    const trykk = { lilla: 'over' as const, strek: 1.1, grupper: [] }

    // Utgaver fra før de ble delt: serveren har aldri fått noe, så enhetens sendes.
    fjern.settArrangement({ utskriftsutgaver: null })
    await db.saveEvent({ ...(await lagret()), utskriftsutgaver: { utgaver: { '1': [utgave('Stor')] }, innstillinger: [], trykk } })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.utskriftsutgaver).toEqual({ utgaver: { '1': [utgave('Stor')] }, innstillinger: [] })
    expect((await lagret()).utskriftsutgaverUsendt).toBeUndefined()

    // En annen i laget har gitt den nytt navn og lagret innstillinger.
    const inn = { id: 'i1', navn: 'Tynne', lilla: 'under', strek: 1.1, grupper: [] }
    fjern.settArrangement({ utskriftsutgaver: { utgaver: { '1': [utgave('1:7 500')] }, innstillinger: [inn] } })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).utskriftsutgaver).toEqual({ utgaver: { '1': [utgave('1:7 500')] }, innstillinger: [inn], trykk })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(false)

    // Laget har slettet alt: det er tomt, ikke «aldri sendt», så det tas inn her.
    fjern.settArrangement({ utskriftsutgaver: { utgaver: {}, innstillinger: [] } })
    expect((await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')).register).toBe(true)
    expect((await lagret()).utskriftsutgaver).toEqual({ utgaver: {}, innstillinger: [], trykk })

    // Endret her: går foran serverens, og merket tas bort.
    await db.saveEvent({
      ...(await lagret()),
      utskriftsutgaver: { utgaver: { '1': [utgave('Trening')] }, innstillinger: [], trykk },
      utskriftsutgaverUsendt: true,
    })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    expect(fjern.arrangement!.utskriftsutgaver).toEqual({ utgaver: { '1': [utgave('Trening')] }, innstillinger: [] })
    expect((await lagret()).utskriftsutgaverUsendt).toBeUndefined()
  })

  it('tar i bruk en versjon uten originalfil, siden løypa ligger i versjonen', async () => {
    const { db, v2 } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')

    const resultat = await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    expect(resultat.ibruk.map((r) => r.id)).toEqual([v2.id])
    expect((await db.getEvent('ev-delt'))!.courseRevId).toBe(v2.id)
    expect(await db.getCourseFile(v2.id)).toBeUndefined()
  })

  it('drar ingen tilbake til en versjon enheten alt hadde valgt bort', async () => {
    const { db } = await bleMedOgFikkV2({ medFil: true })
    const { synkRevisjoner } = await import('./deltarrangement')

    // Første synk tar versjon 2 i bruk …
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    // … og så går noen bevisst tilbake til versjon 1 for å se på noe.
    await db.saveEvent({
      ...(await db.getEvent('ev-delt'))!,
      courseRevId: løyperev().id,
    })

    const resultat = await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    // Serveren peker fortsatt på versjon 2, men enheten har hatt den og valgt
    // bort. Uten dette ville synkingen dratt brukeren tilbake hvert halve minutt.
    expect(resultat.ibruk).toEqual([])
    expect((await db.getEvent('ev-delt'))!.courseRevId).toBe(løyperev().id)
    // Og det lokale byttet skal ikke sende laget tilbake til versjon 1.
    expect(resultat.sendte).toEqual([])
  })

  it('spør ikke om løypene ved en synk der ingenting er nytt', async () => {
    const { nøkkel, stored, fjern } = await deltHerfra()
    const { synkRevisjoner } = await import('./deltarrangement')
    fjern.listekall.length = 0
    fjern.enkeltkall.length = 0

    await synkRevisjoner(CONFIG, nøkkel, stored.id)

    // Dette kallet går hvert halve minutt så lenge appen er åpen. Kommer løypene
    // med i lista, koster det hundrevis av kilobyte hver gang — på en telefon som
    // står i skogkanten og skal vare dagen.
    expect(fjern.listekall).toEqual(['slank'])
    expect(fjern.enkeltkall).toEqual([])
  })

  it('henter løypa for seg, én gang, når en ny versjon kommer inn', async () => {
    const { db, fjern, v2 } = await bleMedOgFikkV2()
    const { synkRevisjoner } = await import('./deltarrangement')
    fjern.enkeltkall.length = 0

    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    // Én gang, ved den synken der versjonen var ny — ikke ved den neste.
    expect(fjern.enkeltkall).toEqual([v2.id])
    expect((await db.getCourseRevision(v2.id))!.event.controls[0].x).toBe(140)
  })

  it('henter ikke ned filer til versjoner som ikke er i bruk', async () => {
    const db = await import('./db')
    const { hentDeltArrangement, hentFilTilRevisjon, synkRevisjoner } =
      await import('./deltarrangement')

    const fjern = fakeServer({
      arrangement: {
        id: 'ev-delt',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: løyperev().id,
        mapRevId: kartrev().id,
        controlCount: 2,
        updatedAt: '2026-07-01T10:00:00.000Z',
      },
    })
    fjern.revisjoner.push(løyperev(), kartrev())
    fjern.filer.set(løyperev().id, new Uint8Array([1, 2, 3]).buffer)
    fjern.filer.set(kartrev().id, new Uint8Array([4, 5, 6, 7]).buffer)
    await hentDeltArrangement(CONFIG, NØKKEL)

    // Et rettet kart som laget ikke har tatt i bruk ennå.
    const kart2: MapRevision = {
      id: '44444444-4444-4444-8444-444444444444',
      eventId: 'ev-delt',
      kind: 'kart',
      n: 2,
      fileName: 'heimby-rettet.ocd',
      at: '2026-07-02T09:00:00.000Z',
      byteLength: 3,
    }
    fjern.revisjoner.push(kart2)
    fjern.filer.set(kart2.id, new Uint8Array([9, 9, 9]).buffer)

    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    // Versjonen skal stå i lista, men et bakgrunnskart på åtte megabyte skal
    // ikke komme ned på en telefon i skogkanten før noen vil bruke det.
    expect((await db.getRevision(kart2.id))?.fileName).toBe('heimby-rettet.ocd')
    expect(await db.getMap(kart2.id)).toBeUndefined()
    expect((await db.getEvent('ev-delt'))!.mapRevId).toBe(kartrev().id)

    // … og da hentes den, framfor å ende i «last opp kartet på nytt».
    await hentFilTilRevisjon(CONFIG, NØKKEL, kart2)
    expect(new Uint8Array((await db.getMap(kart2.id))!.buffer)).toEqual(
      new Uint8Array([9, 9, 9]),
    )
  })
})

/**
 * Filer som kom fram i andre forsøk.
 *
 * En opplasting går i to steg — først revisjonen, så fila — og i skogkanten
 * ryker dekningen mellom dem. Da står raden på serveren uten fil, og uten disse
 * to veiene ville ingen senere synk tatt den igjen: revisjonen er ikke ny
 * lenger. Det er nettopp originalfila som gjør at feltrettelser kan skrives
 * tilbake i løypefila, så en enhet uten den er en enhet som ikke kan bidra.
 */
describe('en versjon som lastes opp mens enheten synker', () => {
  const v2løype = (): CourseRevision => ({ ...løyperev(), id: '33333333-3333-4333-8333-333333333333', eventId: 'ev-delt', n: 2 })
  const v2kart = (): MapRevision => ({ ...kartrev(), id: '44444444-4444-4444-8444-444444444444', eventId: 'ev-delt', n: 2 })
  const fil = (...b: number[]) => new Uint8Array(b).buffer

  /** En enhet som er med på versjon 1, og har synket én gang. */
  async function medPåV1() {
    const db = await import('./db')
    const { hentDeltArrangement, synkRevisjoner } = await import('./deltarrangement')
    const fjern = fakeServer({
      arrangement: {
        id: 'ev-delt',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: løyperev().id,
        mapRevId: kartrev().id,
        controlCount: 2,
        updatedAt: '2026-07-01T10:00:00.000Z',
      },
    })
    fjern.revisjoner.push(løyperev(), kartrev())
    fjern.filer.set(løyperev().id, fil(1, 2, 3))
    fjern.filer.set(kartrev().id, fil(4, 5, 6, 7))
    await hentDeltArrangement(CONFIG, NØKKEL)
    const synk = () => synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')
    await synk()
    return { db, fjern, synk }
  }

  it('tar i bruk kartet når laget bytter, også når versjonen alt var kommet inn', async () => {
    const { db, fjern, synk } = await medPåV1()
    // Den som laster opp, sender opplysningene først, så fila, og bytter til slutt.
    fjern.revisjoner.push(v2kart())
    expect((await synk()).ibruk).toEqual([])
    expect((await db.getEvent('ev-delt'))!.mapRevId).toBe(kartrev().id)

    fjern.filer.set(v2kart().id, fil(8, 9))
    expect((await synk()).ibruk).toEqual([])

    fjern.settArrangement({ mapRevId: v2kart().id })
    expect((await synk()).ibruk.map((r) => r.id)).toEqual([v2kart().id])
    expect((await db.getEvent('ev-delt'))!.mapRevId).toBe(v2kart().id)
    expect(new Uint8Array((await db.getMap(v2kart().id))!.buffer)).toEqual(new Uint8Array([8, 9]))
    // Bare den ene gangen.
    expect((await synk()).ibruk).toEqual([])
  })

  it('gjør det samme for løypene', async () => {
    const { db, fjern, synk } = await medPåV1()
    fjern.revisjoner.push(v2løype())
    await synk()
    fjern.filer.set(v2løype().id, fil(8, 9))
    fjern.settArrangement({ courseRevId: v2løype().id })
    expect((await synk()).ibruk.map((r) => r.id)).toEqual([v2løype().id])
    expect((await db.getEvent('ev-delt'))!.courseRevId).toBe(v2løype().id)
    expect(await db.getCourseFile(v2løype().id)).toBeDefined()
  })

  it('venter med kartet til fila er der, og bytter da', async () => {
    const { db, fjern, synk } = await medPåV1()
    fjern.revisjoner.push(v2kart())
    fjern.settArrangement({ mapRevId: v2kart().id })
    expect((await synk()).ibruk).toEqual([])
    expect((await db.getEvent('ev-delt'))!.mapRevId).toBe(kartrev().id)

    fjern.filer.set(v2kart().id, fil(8, 9))
    expect((await synk()).ibruk.map((r) => r.id)).toEqual([v2kart().id])
  })

  it('lar den som har gått tilbake, være i fred til laget bytter igjen', async () => {
    const { db, fjern, synk } = await medPåV1()
    fjern.revisjoner.push(v2kart())
    fjern.filer.set(v2kart().id, fil(8, 9))
    fjern.settArrangement({ mapRevId: v2kart().id })
    await synk()
    await db.saveEvent({ ...(await db.getEvent('ev-delt'))!, mapRevId: kartrev().id })
    expect((await synk()).ibruk).toEqual([])
    expect((await synk()).ibruk).toEqual([])
    expect((await db.getEvent('ev-delt'))!.mapRevId).toBe(kartrev().id)

    const v3 = { ...v2kart(), id: '55555555-5555-4555-8555-555555555555', n: 3 }
    fjern.revisjoner.push(v3)
    fjern.filer.set(v3.id, fil(1))
    fjern.settArrangement({ mapRevId: v3.id })
    expect((await synk()).ibruk.map((r) => r.id)).toEqual([v3.id])
  })

  it('skriver ikke over det brukeren gjør mens kartfila lastes ned', async () => {
    const { db, fjern, synk } = await medPåV1()
    fjern.revisjoner.push(v2kart())
    await synk()
    fjern.filer.set(v2kart().id, fil(8, 9))
    fjern.settArrangement({ mapRevId: v2kart().id })
    const egen = await db.addCourseRevision('ev-delt', { fileName: 'sommercup.ppen', event: tomtLøp(), source: 'app' })
    const ekte = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      // Løypeleggeren lagrer en ny løypeversjon mens kartet er på vei ned.
      if (String(url).endsWith('/file')) {
        await db.saveEvent({ ...(await db.getEvent('ev-delt'))!, courseRevId: egen.id })
      }
      return ekte(url, init)
    })
    await synk()
    expect(await db.getEvent('ev-delt')).toMatchObject({ mapRevId: v2kart().id, courseRevId: egen.id })
  })

  it('drar ingen med seg første gang, når enheten står på en annen versjon enn laget', async () => {
    const { db, fjern, synk } = await medPåV1()
    fjern.revisjoner.push(v2kart())
    fjern.filer.set(v2kart().id, fil(8, 9))
    fjern.settArrangement({ mapRevId: v2kart().id })
    await synk()
    // Som en enhet fra før appen husket hva laget brukte.
    await db.setMeta('lagetspek:ev-delt', undefined)
    await db.saveEvent({ ...(await db.getEvent('ev-delt'))!, mapRevId: kartrev().id })
    expect((await synk()).ibruk).toEqual([])
  })

  it('sier fra om byttet selv om originalfila til løypene ryker underveis', async () => {
    const { db, fjern, synk } = await medPåV1()
    fjern.revisjoner.push(v2løype())
    await synk()
    fjern.filer.set(v2løype().id, fil(8, 9))
    fjern.settArrangement({ courseRevId: v2løype().id })
    const ekte = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/file')) throw new TypeError('Ingen dekning')
      return ekte(url, init)
    })
    // Uten svaret ville appen vist de gamle løypene til den ble åpnet på nytt.
    expect((await synk()).ibruk.map((r) => r.id)).toEqual([v2løype().id])

    vi.stubGlobal('fetch', ekte)
    expect((await synk()).filer.map((r) => r.id)).toEqual([v2løype().id])
    expect(await db.getCourseFile(v2løype().id)).toBeDefined()
  })
})

describe('originalfila som kom sent', () => {
  const flyttetLøp = (): EventData => ({
    ...tomtLøp(),
    controls: [
      { id: 'c1', kind: 'normal', code: '31', x: 140, y: 100, descriptions: [] },
      { id: 'c2', kind: 'normal', code: '32', x: 200, y: 200, descriptions: [] },
    ],
  })

  const v2 = (): CourseRevision => ({
    id: '33333333-3333-4333-8333-333333333333',
    eventId: 'ev-delt',
    kind: 'løype',
    n: 2,
    fileName: 'sommercup.ppen',
    by: 'Ståle G.',
    at: '2026-07-02T09:00:00.000Z',
    event: flyttetLøp(),
  })

  it('henter løypefila når den kom opp etter at versjonen ble tatt i bruk', async () => {
    const db = await import('./db')
    const { hentDeltArrangement, synkRevisjoner } = await import(
      './deltarrangement'
    )

    const fjern = fakeServer({
      arrangement: {
        id: 'ev-delt',
        shareCode: NØKKEL,
        title: 'Sommercup',
        eventDate: '2026-08-01',
        courseRevId: løyperev().id,
        mapRevId: kartrev().id,
        controlCount: 2,
        updatedAt: '2026-07-01T10:00:00.000Z',
      },
    })
    fjern.revisjoner.push(løyperev(), kartrev())
    fjern.filer.set(løyperev().id, new Uint8Array([1, 2, 3]).buffer)
    fjern.filer.set(kartrev().id, new Uint8Array([4, 5, 6, 7]).buffer)
    await hentDeltArrangement(CONFIG, NØKKEL)

    // Løypeleggeren commiter versjon 2. Metadataene kom fram, fila ikke.
    fjern.revisjoner.push(v2())
    fjern.settArrangement({ courseRevId: v2().id })
    await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    // Versjonen tas i bruk uansett — løypa ligger i revisjonen, og postene skal
    // vises. Men fila er ikke her, og da kan ingen skrive rettelser tilbake.
    expect((await db.getEvent('ev-delt'))!.courseRevId).toBe(v2().id)
    expect(await db.getCourseFile(v2().id)).toBeUndefined()

    // Løypeleggeren fikk dekning, og fila ligger nå på serveren.
    fjern.filer.set(v2().id, new Uint8Array([1, 2, 9]).buffer)
    const resultat = await synkRevisjoner(CONFIG, NØKKEL, 'ev-delt')

    // Versjonen er ikke ny lenger, så dette er den eneste veien fila har inn.
    expect(resultat.filer.map((r) => r.id)).toEqual([v2().id])
    expect(new Uint8Array((await db.getCourseFile(v2().id))!.buffer)).toEqual(
      new Uint8Array([1, 2, 9]),
    )
    // Og da er versjonen noe det går an å skrive rettelser tilbake i.
    expect(await db.listDownloadable('ev-delt')).toContain(v2().id)
  })

  it('spør ikke om filer som alt ligger på enheten', async () => {
    const { nøkkel, stored, fjern } = await (async () => {
      const db = await import('./db')
      const { delArrangement } = await import('./deltarrangement')
      const fjern = fakeServer()
      const stored = await db.createEvent({
        title: 'Sommercup',
        eventDate: '2026-08-01',
        event: tomtLøp(),
        courseFileName: 'sommercup.ppen',
        courseBuffer: new Uint8Array([1, 2, 3]).buffer,
        mapFileName: 'heimby.ocd',
        mapBuffer: new Uint8Array([4, 5, 6, 7]).buffer,
      })
      const revisjoner = await db.listRevisions(stored.id)
      const nøkkel = await delArrangement(CONFIG, {
        stored,
        courseRevision: revisjoner.find(
          (r) => r.kind === 'løype',
        ) as CourseRevision,
        mapRevision: revisjoner.find((r) => r.kind === 'kart') as MapRevision,
      })
      await db.saveEvent({
        ...(await db.getEvent(stored.id))!,
        shareCode: nøkkel,
      })
      return { nøkkel, stored, fjern }
    })()
    const { synkRevisjoner } = await import('./deltarrangement')
    fjern.opplastet.length = 0

    const resultat = await synkRevisjoner(CONFIG, nøkkel, stored.id)

    // Det vanlige tilfellet: alt er på plass begge steder. Da skal synken være
    // like billig som før — ingen filer opp, ingen ned.
    expect(resultat.filer).toEqual([])
    expect(fjern.opplastet).toEqual([])
  })

  it('sender opp fila til en egen commit der opplastingen røk, og flytter peket', async () => {
    const db = await import('./db')
    const { delArrangement, synkRevisjoner } = await import('./deltarrangement')
    const fjern = fakeServer()

    const stored = await db.createEvent({
      title: 'Sommercup',
      eventDate: '2026-08-01',
      event: tomtLøp(),
      courseFileName: 'sommercup.ppen',
      courseBuffer: new Uint8Array([1, 2, 3]).buffer,
      mapFileName: 'heimby.ocd',
      mapBuffer: new Uint8Array([4, 5, 6, 7]).buffer,
    })
    const revisjoner = await db.listRevisions(stored.id)
    const nøkkel = await delArrangement(CONFIG, {
      stored,
      courseRevision: revisjoner.find(
        (r) => r.kind === 'løype',
      ) as CourseRevision,
      mapRevision: revisjoner.find((r) => r.kind === 'kart') as MapRevision,
    })
    await db.saveEvent({ ...(await db.getEvent(stored.id))!, shareCode: nøkkel })

    // Rettelsene skrives inn i løypefila som versjon 2, og tas i bruk her.
    const egen = await db.addCourseRevision(stored.id, {
      fileName: 'sommercup.ppen',
      event: flyttetLøp(),
      buffer: new Uint8Array([1, 2, 9]).buffer,
      by: 'Ståle G.',
      source: 'app',
    })
    await db.saveEvent({
      ...(await db.getEvent(stored.id))!,
      courseRevId: egen.id,
    })

    // Metadataene nådde fram, men fila røk — som når dekningen faller mellom de
    // to stegene. Serveren står da med raden, uten fil og uten peket flyttet.
    fjern.revisjoner.push({ ...egen })
    fjern.opplastet.length = 0

    const resultat = await synkRevisjoner(CONFIG, nøkkel, stored.id)

    // Uten dette var commiten permanent strandet: revisjonen er ikke ny for
    // `sendNyereRevisjoner`, så fila ville aldri kommet opp, og resten av laget
    // ville aldri sett versjonen.
    expect(fjern.opplastet).toEqual([egen.id])
    expect(resultat.sendte.map((r) => r.id)).toEqual([egen.id])
    expect(fjern.arrangement).toMatchObject({ courseRevId: egen.id })
  })
})
