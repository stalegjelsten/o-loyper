// @vitest-environment node
//
// Lagringen trenger ekte disk og node:sqlite, ikke jsdom.
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { Readable } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Annotation } from '../../src/lib/annotations.ts'
import type { CourseRevision, MapRevision } from '../../src/lib/revisions.ts'
import type { ControlStatus } from '../../src/lib/types.ts'
import { DATABASEFIL, databasefil, Store } from './store.ts'
import { Posisjonslager, SPOR_MAKS_MS } from '../../src/lib/posisjon.ts'
import { stempleEndring } from '../../src/lib/statusflett.ts'

let mappe: string
let store: Store

beforeEach(() => {
  mappe = mkdtempSync(join(tmpdir(), 'loypelegging-test-'))
  store = new Store(mappe)
})

afterEach(() => {
  store.close()
  rmSync(mappe, { recursive: true, force: true })
})

const KODE = 'ABCD-EFGH'

function arrangement() {
  return store.opprettArrangement({
    id: '11111111-1111-4111-8111-111111111111',
    shareCode: KODE,
    title: 'Sommercup 4',
    eventDate: '2026-07-29',
  })
}

const status = (
  controlId: string,
  at: string,
  state: ControlStatus['state'] = 'utsatt',
): ControlStatus => ({ controlId, state, at, by: 'Ståle G.' })

const kommentar = (over: Partial<Annotation> = {}): Annotation => ({
  id: 'a1',
  eventId: '11111111-1111-4111-8111-111111111111',
  geometry: { kind: 'lapp', at: { x: 10, y: 20 } },
  text: 'For tett her',
  at: '2026-07-01T10:00:00.000Z',
  status: 'åpen',
  replies: [],
  ...over,
})

describe('arrangementer', () => {
  it('oppretter og finner igjen på delingskoden', () => {
    const laget = arrangement()
    expect(laget.title).toBe('Sommercup 4')
    expect(store.finnArrangement(KODE)?.id).toBe(laget.id)
  })

  it('gir null for en ukjent kode', () => {
    expect(store.finnArrangement('ZZZZ-ZZZZ')).toBeNull()
  })

  it('nekter to arrangementer på samme kode', () => {
    arrangement()
    expect(() =>
      store.opprettArrangement({
        id: '22222222-2222-4222-8222-222222222222',
        shareCode: KODE,
        title: 'Noe annet',
        eventDate: '2026-08-01',
      }),
    ).toThrow()
  })

  it('oppdaterer bare det som sendes inn', () => {
    arrangement()
    const oppdatert = store.oppdaterArrangement(KODE, { title: 'Nytt navn' })
    expect(oppdatert?.title).toBe('Nytt navn')
    expect(oppdatert?.eventDate).toBe('2026-07-29')
  })
})

describe('navnet på basen', () => {
  it('gir den gamle basen og skriveloggen det nye navnet', () => {
    const mappe = mkdtempSync(join(tmpdir(), 'o-loyper-navn-'))
    try {
      writeFileSync(join(mappe, 'loypelegging.sqlite'), 'base')
      writeFileSync(join(mappe, 'loypelegging.sqlite-wal'), 'logg')
      expect(databasefil(mappe)).toBe(join(mappe, DATABASEFIL))
      expect(existsSync(join(mappe, 'loypelegging.sqlite'))).toBe(false)
      expect(existsSync(join(mappe, DATABASEFIL))).toBe(true)
      expect(existsSync(join(mappe, `${DATABASEFIL}-wal`))).toBe(true)
    } finally {
      rmSync(mappe, { recursive: true, force: true })
    }
  })

  it('rører ikke noe når den nye alt finnes', () => {
    const mappe = mkdtempSync(join(tmpdir(), 'o-loyper-navn-'))
    try {
      writeFileSync(join(mappe, 'loypelegging.sqlite'), 'gammel')
      writeFileSync(join(mappe, DATABASEFIL), 'ny')
      databasefil(mappe)
      expect(existsSync(join(mappe, 'loypelegging.sqlite'))).toBe(true)
    } finally {
      rmSync(mappe, { recursive: true, force: true })
    }
  })
})

describe('klasseplanen', () => {
  const PLAN = { courses: [{ name: 'Løype 1', classes: ['H 21-'], level: 'A' }], sprint: false }

  it('lagres med arrangementet, og følger med når noe annet oppdateres', () => {
    store.opprettArrangement({ id: 'ev-plan', shareCode: 'PLAN-KODE', title: 'KM', eventDate: '2027-09-11', plan: PLAN })
    expect(store.finnArrangement('PLAN-KODE')!.plan).toEqual(PLAN)
    expect(store.oppdaterArrangement('PLAN-KODE', { title: 'KM mellom' })!.plan).toEqual(PLAN)
    expect(store.oppdaterArrangement('PLAN-KODE', { plan: null })!.plan).toBeNull()
  })

  it('en base fra før planen fantes, får kolonnen og beholder arrangementene', () => {
    const gammel = mkdtempSync(join(tmpdir(), 'loypelegging-gammel-'))
    try {
      const db = new DatabaseSync(join(gammel, 'loypelegging.sqlite'))
      db.exec(`create table events (
        id text primary key, share_code text unique not null, title text not null,
        event_date text not null, course_rev_id text, map_rev_id text,
        control_count integer not null default 0, updated_at text not null)`)
      db.exec("insert into events (id, share_code, title, event_date, updated_at) values ('ev-1', 'GAMMEL', 'Fra før', '2026-07-29', '2026-07-01T00:00:00.000Z')")
      db.close()

      const åpnet = new Store(gammel)
      expect(åpnet.finnArrangement('GAMMEL')).toMatchObject({ title: 'Fra før', plan: null })
      expect(åpnet.oppdaterArrangement('GAMMEL', { plan: PLAN })!.plan).toEqual(PLAN)
      åpnet.close()
      // Og kolonnen legges ikke til én gang til.
      new Store(gammel).close()
    } finally {
      rmSync(gammel, { recursive: true, force: true })
    }
  })
})

describe('feltstatus', () => {
  it('skriver inn og henter ut igjen', () => {
    const ev = arrangement()
    expect(store.skrivStatuser(ev.id, [status('31', '2026-07-01T10:00:00Z')])).toBe(1)

    const [lest] = store.hentStatuser(ev.id)
    expect(lest.controlId).toBe('31')
    expect(lest.by).toBe('Ståle G.')
  })

  it('lar en nyere endring overskrive', () => {
    const ev = arrangement()
    store.skrivStatuser(ev.id, [status('31', '2026-07-01T10:00:00Z', 'utsatt')])
    expect(
      store.skrivStatuser(ev.id, [
        status('31', '2026-07-01T12:00:00Z', 'kontrollert'),
      ]),
    ).toBe(1)
    expect(store.hentStatuser(ev.id)[0].state).toBe('kontrollert')
  })

  it('forkaster en eldre endring, og teller den ikke', () => {
    // Dette er hele grunnen til at serveren finnes: en telefon som endelig får
    // dekning skal ikke kunne trekke tilbake noe andre har gjort siden.
    const ev = arrangement()
    store.skrivStatuser(ev.id, [status('31', '2026-07-01T12:00:00Z', 'kontrollert')])
    expect(
      store.skrivStatuser(ev.id, [
        status('31', '2026-07-01T06:00:00Z', 'planlagt'),
      ]),
    ).toBe(0)
    expect(store.hentStatuser(ev.id)[0].state).toBe('kontrollert')
  })

  it('fletter en utsetting uten dekning inn i en senere tildeling', () => {
    // Ståle tildeler kontrollen kl. 10:05 og når serveren først. Kari satte ut
    // posten kl. 10:00 uten dekning, og sender når hun får den igjen. Før
    // forkastet serveren hele statusen hennes fordi den var eldst.
    const ev = arrangement()
    const ståle = stempleEndring(undefined, {
      controlId: '31',
      state: 'planlagt',
      tildelt: { kontrollert: 'Per O.' },
      at: '2026-07-01T10:05:00.000Z',
      by: 'Ståle G.',
    })
    const kari = stempleEndring(undefined, {
      controlId: '31',
      state: 'utsatt',
      utført: { utsatt: { by: 'Kari N.', at: '2026-07-01T10:00:00.000Z' } },
      at: '2026-07-01T10:00:00.000Z',
      by: 'Kari N.',
    })

    expect(store.skrivStatuser(ev.id, [ståle])).toBe(1)
    expect(store.skrivStatuser(ev.id, [kari])).toBe(1)

    const [lest] = store.hentStatuser(ev.id)
    expect(lest.state).toBe('utsatt')
    expect(lest.utført?.utsatt?.by).toBe('Kari N.')
    expect(lest.tildelt).toEqual({ kontrollert: 'Per O.' })
    // Sender hun det samme om igjen, er ingenting endret.
    expect(store.skrivStatuser(ev.id, [kari])).toBe(0)
  })

  it('holder arrangementene fra hverandre', () => {
    const a = arrangement()
    const b = store.opprettArrangement({
      id: '33333333-3333-4333-8333-333333333333',
      shareCode: 'JKMN-PQRS',
      title: 'Annet løp',
      eventDate: '2026-08-01',
    })
    store.skrivStatuser(a.id, [status('31', '2026-07-01T10:00:00Z')])

    expect(store.hentStatuser(b.id)).toHaveLength(0)
  })
})

describe('kommentarer', () => {
  it('skriver inn og henter ut igjen', () => {
    const ev = arrangement()
    expect(store.skrivAnnotasjoner(ev.id, [kommentar()])).toBe(1)
    expect(store.hentAnnotasjoner(ev.id)[0].text).toBe('For tett her')
  })

  it('teller ikke en uendret kommentar som skrevet', () => {
    // Køen sendes på nytt ved dårlig dekning. Da skal ikke serveren rapportere
    // endringer som ikke er noen.
    const ev = arrangement()
    store.skrivAnnotasjoner(ev.id, [kommentar()])
    expect(store.skrivAnnotasjoner(ev.id, [kommentar()])).toBe(0)
  })

  it('fletter svar fra to enheter', () => {
    const ev = arrangement()
    store.skrivAnnotasjoner(ev.id, [
      kommentar({ replies: [{ text: 'Enig', at: '2026-07-01T11:00:00.000Z' }] }),
    ])
    store.skrivAnnotasjoner(ev.id, [
      kommentar({
        at: '2026-07-01T12:00:00.000Z',
        replies: [{ text: 'Flyttet', at: '2026-07-01T11:30:00.000Z' }],
      }),
    ])

    const [lest] = store.hentAnnotasjoner(ev.id)
    expect(lest.replies.map((r) => r.text)).toEqual(['Enig', 'Flyttet'])
  })

  it('beholder en sletting gjennom lagringen', () => {
    const ev = arrangement()
    store.skrivAnnotasjoner(ev.id, [kommentar()])
    store.skrivAnnotasjoner(ev.id, [
      kommentar({ deletedAt: '2026-07-01T13:00:00.000Z', at: '2026-07-01T13:00:00.000Z' }),
    ])
    expect(store.hentAnnotasjoner(ev.id)[0].deletedAt).toBe(
      '2026-07-01T13:00:00.000Z',
    )
  })

  it('setter arrangementet fra stien, ikke fra kroppen', () => {
    // Klienten skal ikke kunne skrive inn i et annet arrangement enn det
    // delingskoden gir tilgang til.
    const ev = arrangement()
    store.skrivAnnotasjoner(ev.id, [kommentar({ eventId: 'et-annet' })])
    expect(store.hentAnnotasjoner(ev.id)[0].eventId).toBe(ev.id)
  })
})

describe('revisjoner og filer', () => {
  const løype = (n: number): CourseRevision => ({
    id: `4444444${n}-4444-4444-8444-444444444444`,
    eventId: '11111111-1111-4111-8111-111111111111',
    kind: 'løype',
    n,
    fileName: `løyper v0${n}.ppen`,
    at: '2026-07-01T10:00:00.000Z',
    event: {
      title: 'Sommercup 4',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      controls: [],
      courses: [],
    },
  })

  const kart: MapRevision = {
    id: '55555555-5555-4555-8555-555555555555',
    eventId: '11111111-1111-4111-8111-111111111111',
    kind: 'kart',
    n: 1,
    fileName: 'Vestheiene_2009.ocd',
    at: '2026-07-01T10:00:00.000Z',
    byteLength: 4,
  }

  it('lagrer revisjonen med den tolkede løypa', () => {
    const ev = arrangement()
    store.skrivRevisjon(ev.id, løype(1))

    const [lest] = store.hentRevisjoner(ev.id)
    expect(lest.kind).toBe('løype')
    expect((lest as CourseRevision).event.title).toBe('Sommercup 4')
  })

  it('tar imot samme revisjon to ganger uten å lage to', () => {
    const ev = arrangement()
    store.skrivRevisjon(ev.id, løype(1))
    store.skrivRevisjon(ev.id, løype(1))
    expect(store.hentRevisjoner(ev.id)).toHaveLength(1)
  })

  it('sorterer revisjonene på art og nummer', () => {
    const ev = arrangement()
    store.skrivRevisjon(ev.id, løype(2))
    store.skrivRevisjon(ev.id, løype(1))
    store.skrivRevisjon(ev.id, kart)

    expect(store.hentRevisjoner(ev.id).map((r) => `${r.kind}${r.n}`)).toEqual([
      'kart1',
      'løype1',
      'løype2',
    ])
  })

  it('lagrer og leser fila urørt', () => {
    const ev = arrangement()
    store.skrivRevisjon(ev.id, kart)
    // De to første bytene i en OCAD-fil er signaturen 0x0CAD.
    const innhold = Buffer.from([0xad, 0x0c, 0x01, 0x02])
    store.skrivFil(kart.id, innhold)

    expect(store.harFil(kart.id)).toBe(true)
    expect(store.lesFil(kart.id)?.equals(innhold)).toBe(true)
  })

  it('sier at fila mangler framfor å kaste', () => {
    expect(store.harFil('66666666-6666-4666-8666-666666666666')).toBe(false)
    expect(store.lesFil('66666666-6666-4666-8666-666666666666')).toBeNull()
  })

  it('nekter en id som ikke er en uuid', () => {
    // Id-ene kommer utenfra og skal ikke få bestemme hvor på disken vi skriver.
    expect(() => store.lesFil('../../etc/passwd')).toThrow('Ugyldig')
    expect(() => store.skrivFil('..%2Fetc', Buffer.from('x'))).toThrow('Ugyldig')
  })

  it('rydder bort revisjonene når arrangementet slettes fra basen', () => {
    // Fremmednøkkelen med cascade er på, så et slettet arrangement tar med seg
    // radene sine. Filene på disk må ryddes for seg.
    const ev = arrangement()
    store.skrivRevisjon(ev.id, løype(1))
    expect(store.hentRevisjoner(ev.id)).toHaveLength(1)
  })
})

describe('kartversjoner som viser til kartarkivet', () => {
  const ARKIV = '66666666-6666-4666-8666-666666666666'
  const kart: MapRevision = {
    id: '55555555-5555-4555-8555-555555555555',
    eventId: '11111111-1111-4111-8111-111111111111',
    kind: 'kart',
    n: 1,
    fileName: 'Vestheiene_2009.ocd',
    at: '2026-07-01T10:00:00.000Z',
    byteLength: 4,
    arkivkart: ARKIV,
  }

  async function leggIArkivet(innhold: string) {
    await store.skrivKartarkivfil(ARKIV, Readable.from([Buffer.from(innhold)]), 1000)
  }

  it('gir arkivfila som versjonens egen, uten en kopi', async () => {
    const ev = arrangement()
    await leggIArkivet('OCAD')
    store.skrivRevisjon(ev.id, kart)
    expect(store.harFil(kart.id)).toBe(false)

    expect(await store.kartarkivfilSha256(ARKIV)).toBe(
      createHash('sha256').update('OCAD').digest('hex'),
    )
    store.lenkTilKartarkiv(kart.id, ARKIV)
    expect(store.harFil(kart.id)).toBe(true)
    expect(store.lesFil(kart.id)?.toString()).toBe('OCAD')
    expect(existsSync(join(mappe, 'files', kart.id))).toBe(false)
  })

  it('gir løpet en egen kopi før fila i arkivet byttes', async () => {
    const ev = arrangement()
    await leggIArkivet('OCAD')
    store.skrivRevisjon(ev.id, kart)
    store.lenkTilKartarkiv(kart.id, ARKIV)

    await leggIArkivet('NYTT')
    expect(store.erArkivlenket(kart.id)).toBe(false)
    expect(store.lesFil(kart.id)?.toString()).toBe('OCAD')
  })

  it('gir løpet en egen kopi før kartet tas ut av arkivet', async () => {
    const ev = arrangement()
    await leggIArkivet('OCAD')
    store.skrivRevisjon(ev.id, kart)
    store.lenkTilKartarkiv(kart.id, ARKIV)

    store.slettKartarkivfil(ARKIV)
    expect(store.lesFil(kart.id)?.toString()).toBe('OCAD')
  })

  it('oppryddingen tar bare lenka, ikke fila i arkivet', async () => {
    const ev = arrangement()
    await leggIArkivet('OCAD')
    store.skrivRevisjon(ev.id, kart)
    store.lenkTilKartarkiv(kart.id, ARKIV)

    store.slettFil(kart.id)
    expect(store.harFil(kart.id)).toBe(false)
    expect(store.kartarkivfilInfo(ARKIV)).not.toBeNull()
  })
})

describe('automatisk opprydding', () => {
  const NÅ = new Date('2026-07-30T09:00:00.000Z')
  const ID = '77777777-7777-4777-8777-777777777777'

  /** Et arrangement med løpsdatoen vi vil prøve. */
  function medDato(eventDate: string) {
    return store.opprettArrangement({
      id: ID,
      shareCode: 'GAML-EGAM',
      title: 'Sørlandsgaloppen',
      eventDate,
    })
  }

  const uuid = (nr: number) => `8888888${nr}-8888-4888-8888-888888888888`

  /** Legger inn en revisjon med en fil på disk, og gir id-en tilbake. */
  function medFil(
    eventId: string,
    kind: 'løype' | 'kart',
    n: number,
    nr: number,
  ): string {
    const id = uuid(nr)
    const felles = { id, eventId, n, at: `2024-0${n}-01T10:00:00.000Z` }
    store.skrivRevisjon(
      eventId,
      kind === 'kart'
        ? { ...felles, kind, fileName: `kart v0${n}.ocd`, byteLength: 3 }
        : {
            ...felles,
            kind,
            fileName: `løyper v0${n}.ppen`,
            event: {
              title: 'Sørlandsgaloppen',
              mapFile: 'kart.ocd',
              mapScale: 10000,
              controls: [],
              courses: [],
            },
          },
    )
    store.skrivFil(id, Buffer.from('abc'))
    return id
  }

  it('beholder nyeste løypefil og nyeste bakgrunnskart', () => {
    const ev = medDato('2024-06-01')
    const l1 = medFil(ev.id, 'løype', 1, 1)
    const l2 = medFil(ev.id, 'løype', 2, 2)
    const k1 = medFil(ev.id, 'kart', 1, 3)
    const k2 = medFil(ev.id, 'kart', 2, 4)

    expect(store.ryddGamleFiler(NÅ)).toEqual({
      arrangementer: 1,
      filer: 2,
      bytes: 6,
    })
    expect(store.harFil(l1)).toBe(false)
    expect(store.harFil(k1)).toBe(false)
    expect(store.harFil(l2)).toBe(true)
    expect(store.harFil(k2)).toBe(true)
  })

  it('beholder historikken selv om filene går', () => {
    // Det er hele avveiningen: versjonsnummer, dato og forklaringen på hva som
    // var endret koster nesten ingenting, mens filene er åtte megabyte.
    const ev = medDato('2024-06-01')
    medFil(ev.id, 'kart', 1, 1)
    medFil(ev.id, 'kart', 2, 2)

    store.ryddGamleFiler(NÅ)
    expect(store.hentRevisjoner(ev.id).map((r) => r.n)).toEqual([1, 2])
  })

  it('lar et arrangement som ikke er ett år gammelt være', () => {
    const ev = medDato('2026-06-01')
    const k1 = medFil(ev.id, 'kart', 1, 1)
    medFil(ev.id, 'kart', 2, 2)

    expect(store.ryddGamleFiler(NÅ).filer).toBe(0)
    expect(store.harFil(k1)).toBe(true)
  })

  it('beholder fila til versjonen som er i bruk, også en eldre', () => {
    // En ny enhet som blir med på nøkkelen får nettopp de gjeldende filene.
    const ev = medDato('2024-06-01')
    const k1 = medFil(ev.id, 'kart', 1, 1)
    const k2 = medFil(ev.id, 'kart', 2, 2)
    const k3 = medFil(ev.id, 'kart', 3, 3)
    store.oppdaterArrangement(ev.shareCode, { mapRevId: k1 })

    expect(store.ryddGamleFiler(NÅ).filer).toBe(1)
    expect(store.harFil(k1)).toBe(true)
    expect(store.harFil(k2)).toBe(false)
    expect(store.harFil(k3)).toBe(true)
  })

  it('gjør ingenting to ganger på rad', () => {
    const ev = medDato('2024-06-01')
    medFil(ev.id, 'kart', 1, 1)
    medFil(ev.id, 'kart', 2, 2)

    expect(store.ryddGamleFiler(NÅ).filer).toBe(1)
    expect(store.ryddGamleFiler(NÅ)).toEqual({
      arrangementer: 0,
      filer: 0,
      bytes: 0,
    })
  })

  it('tåler en base uten arrangementer', () => {
    expect(store.ryddGamleFiler(NÅ).filer).toBe(0)
  })
})

describe('loggspor', () => {
  const ID = '11111111-1111-4111-8111-111111111111'
  const kari = (lat: number) => ({
    navn: 'Kari',
    rolle: 'postutsetter' as const,
    lat,
    lon: 10.4,
    nøyaktighet: 5,
  })

  it('overlever en omstart, med tiden flyttet på punktet der hen sto stille', () => {
    arrangement()
    const før = new Posisjonslager(store, 0)
    før.sett(ID, 'e1', kari(63.4), 1000)
    før.sett(ID, 'e1', kari(63.401), 2000)
    før.sett(ID, 'e1', kari(63.401), 3000)
    store.close()

    store = new Store(mappe)
    const etter = new Posisjonslager(store, 4000)
    expect(etter.hentSpor(ID, 4000)).toEqual([
      {
        enhet: 'e1',
        navn: 'Kari',
        rolle: 'postutsetter',
        punkter: [
          [63.4, 10.4, 1000],
          [63.401, 10.4, 3000],
        ],
      },
    ])
    // Posisjonen er ferskvare, og overlever ikke.
    expect(etter.hent(ID, 4000)).toEqual([])
  })

  it('sletter et spor og rydder bort gamle punkter også på disk', () => {
    arrangement()
    const lager = new Posisjonslager(store, 0)
    lager.sett(ID, 'e1', kari(63.4), 0)
    lager.sett(ID, 'e2', kari(63.4), SPOR_MAKS_MS)
    lager.fjernSpor(ID, 'e2')
    // Henting etter et halvt døgn rydder e1 bort fra disken.
    expect(lager.hentSpor(ID, SPOR_MAKS_MS + 1)).toEqual([])
    expect(store.hentSporpunkter(-1)).toEqual([])
  })
})

describe('ryddMidlertidigeFiler', () => {
  it('sletter gamle rester etter avbrutte opplastinger, og bare dem', () => {
    const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e'
    const arkiv = join(mappe, 'files', 'kartarkiv')
    mkdirSync(arkiv, { recursive: true })
    const gammel = join(arkiv, `${uuid}.tmp.${uuid}`)
    const fersk = join(mappe, 'files', `rev.tmp.${uuid}`)
    const vanlig = join(mappe, 'files', 'rev')
    for (const fil of [gammel, fersk, vanlig]) writeFileSync(fil, 'x')
    const iForgårs = new Date(Date.now() - 48 * 60 * 60 * 1000)
    utimesSync(gammel, iForgårs, iForgårs)
    utimesSync(vanlig, iForgårs, iForgårs)

    expect(store.ryddMidlertidigeFiler()).toBe(1)
    expect(existsSync(gammel)).toBe(false)
    expect(existsSync(fersk)).toBe(true)
    expect(existsSync(vanlig)).toBe(true)
  })
})
