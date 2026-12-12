// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  KODE_LEVETID_MS,
  Klokkekoder,
  byggKlokkedelta,
  byggKlokkepakke,
  lesKlokkemeldinger,
  statusFraKlokke,
} from './klokke.ts'
import type { CourseRevision } from '../../src/lib/revisions.ts'
import type { Oppgave } from '../../src/lib/oppgaver.ts'
import type { ControlState } from '../../src/lib/types.ts'

describe('Klokkekoder', () => {
  it('gir en kode som gjelder i ti minutter og bare én gang', () => {
    let nå = 1_000_000
    const koder = new Klokkekoder(() => nå)
    const { kode, utløper } = koder.ny('ABCD-EFGH', 'Kari')

    expect(kode).toMatch(/^\d{6}$/)
    expect(Date.parse(utløper)).toBe(nå + KODE_LEVETID_MS)
    expect(koder.løsInn(kode)).toEqual({ shareCode: 'ABCD-EFGH', navn: 'Kari' })
    expect(koder.løsInn(kode)).toBeNull()
  })

  it('glemmer en kode som er gått ut', () => {
    let nå = 1_000_000
    const koder = new Klokkekoder(() => nå)
    const { kode } = koder.ny('ABCD-EFGH', 'Kari')
    nå += KODE_LEVETID_MS
    expect(koder.løsInn(kode)).toBeNull()
  })

  it('kjenner ikke en kode den ikke har laget', () => {
    expect(new Klokkekoder().løsInn('123456')).toBeNull()
  })
})

describe('lesKlokkemeldinger', () => {
  it('leser gyldige meldinger og hopper over resten', () => {
    expect(
      lesKlokkemeldinger([
        { id: 'c1', s: 'utsatt', t: 1700000000, k: ' 131 ', g: [58, 8, 5] },
        { id: 'c2', s: 'tull', t: 1700000000 },
        { id: 'c3', s: 'utsatt' },
        { id: 'c4', s: 'utsatt', t: 1700000000, g: [58, 8] },
        null,
      ]),
    ).toEqual([
      { id: 'c1', s: 'utsatt', t: 1700000000, k: '131', g: [58, 8, 5] },
      { id: 'c4', s: 'utsatt', t: 1700000000 },
    ])
  })

  it('avviser det som ikke er en liste', () => {
    expect(lesKlokkemeldinger({ id: 'c1' })).toBeNull()
  })
})

describe('statusFraKlokke', () => {
  const NÅ = Date.parse('2026-07-02T12:00:00.000Z')
  const STEG = ['planlagt', 'utsatt', 'kontrollert'] as const

  it('fører bare trinnene arrangementet bruker', () => {
    const status = statusFraKlokke(
      undefined,
      { id: 'c1', s: 'utsatt', t: NÅ / 1000 - 60 },
      'Ståle G.',
      [...STEG],
      [],
      NÅ,
    )
    expect(Object.keys(status.utført ?? {})).toEqual(['utsatt'])
    expect(status.by).toBe('Ståle G.')
  })

  it('setter et tidspunkt fram i tid til nå', () => {
    const status = statusFraKlokke(
      undefined,
      { id: 'c1', s: 'utsatt', t: NÅ / 1000 + 86_400 },
      'Ståle G.',
      [...STEG],
      [],
      NÅ,
    )
    expect(status.at).toBe('2026-07-02T12:00:00.000Z')
  })

  it('beholder det som sto på posten fra før', () => {
    const status = statusFraKlokke(
      {
        controlId: 'c1',
        state: 'planlagt',
        tildelt: { utsatt: 'Ståle G.' },
        at: '2026-07-01T10:00:00.000Z',
      },
      { id: 'c1', s: 'utsatt', t: NÅ / 1000 - 60 },
      'Ståle G.',
      [...STEG],
      [],
      NÅ,
    )
    expect(status.tildelt).toEqual({ utsatt: 'Ståle G.' })
    expect(status.state).toBe('utsatt')
    // Posisjonen festes bare når klokka sendte en.
    expect(status.gps).toBeUndefined()
  })
})

describe('byggKlokkepakke og byggKlokkedelta', () => {
  const revisjon = {
    id: 'rev-1',
    eventId: 'evt-1',
    kind: 'løype',
    n: 2,
    uploadedAt: '2026-07-01T10:00:00.000Z',
    event: {
      title: 'Testløp',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      controls: [
        {
          id: 'c1',
          kind: 'normal',
          code: '31',
          x: 0,
          y: 0,
          descriptions: [{ box: 'D', ref: '1.3', text: 'A'.repeat(80) }],
        },
        {
          id: 'c2',
          kind: 'normal',
          code: '32',
          x: 10,
          y: 10,
          descriptions: [],
        },
      ],
      courses: [],
    },
  } as unknown as CourseRevision

  const oppsett = {
    steg: ['planlagt', 'utsatt', 'kontrollert', 'innhentet'] as ('planlagt' | 'utsatt' | 'kontrollert' | 'innhentet')[],
    punkter: [
      { id: 'c1', lat: 58.1234567, lon: 8.7654321 },
      { id: 'c2', lat: 58.2, lon: 8.8 },
    ],
  }

  it('kapper beskrivelser, runder til 5 desimaler og tar med utstyr, tildeling og egen utsetting', () => {
    const pakke = byggKlokkepakke(
      'Testløp',
      revisjon,
      [
        {
          controlId: 'c1',
          state: 'utsatt',
          enheter: 2,
          stativ: true,
          utført: { utsatt: { by: 'Ståle G.', at: '2026-07-02T10:00:00.000Z' } },
          tildelt: { kontrollert: 'Kari', innhentet: 'ståle g.' },
        },
        {
          controlId: 'c2',
          state: 'planlagt',
          tildelt: { utsatt: 'Ståle G.' },
        },
      ],
      oppsett,
      'Ståle G.',
    )

    expect(pakke.p[0][2]).toBe(58.12346)
    expect(pakke.p[0][3]).toBe(8.76543)
    expect(pakke.p[0][5].length).toBe(60)
    expect(pakke.p[0][5].endsWith('...')).toBe(true)
    expect(pakke.p[0][6]).toBe('2 enh. + stativ')
    expect(pakke.p[1].length).toBe(6)
    expect(pakke.eu).toEqual([0])
    expect(pakke.tm).toEqual({ innhentet: [0], utsatt: [1] })

    const delta = byggKlokkedelta(pakke)
    expect(delta).toEqual({
      m: pakke.m,
      gm: pakke.gm,
      st: 'up',
      eu: [0],
      tm: { innhentet: [0], utsatt: [1] },
    })
  })

  it('beholder gm når bare statuser endres, men bytter gm når utstyr eller kode endres', () => {
    const a = byggKlokkepakke('Testløp', revisjon, [], oppsett)
    const b = byggKlokkepakke(
      'Testløp',
      revisjon,
      [{ controlId: 'c1', state: 'utsatt' }],
      oppsett,
    )
    const c = byggKlokkepakke(
      'Testløp',
      revisjon,
      [{ controlId: 'c1', state: 'utsatt', stativ: true }],
      oppsett,
    )
    expect(b.gm).toBe(a.gm)
    expect(b.m).not.toBe(a.m)
    expect(c.gm).not.toBe(a.gm)
  })
})

describe('sjekkpunktene på klokka', () => {
  const NÅ = Date.parse('2026-07-02T12:00:00.000Z')
  const oppgave = (id: string, trinn: Oppgave['trinn'], n: number, deletedAt?: string): Oppgave => ({
    id,
    eventId: 'evt-1',
    trinn,
    tekst: `Sjekk ${id}`,
    n,
    at: '2026-07-01T10:00:00.000Z',
    ...(deletedAt ? { deletedAt } : {}),
  })
  const oppgaver = [
    oppgave('o2', 'utsatt', 1),
    oppgave('o1', 'utsatt', 0),
    oppgave('o3', 'kontrollert', 0),
    oppgave('o4', 'prøveløpt', 0),
    oppgave('o5', 'utsatt', 2, '2026-07-01T11:00:00.000Z'),
  ]
  const revisjon = {
    id: 'rev-1',
    kind: 'løype',
    n: 1,
    event: {
      controls: [
        { id: 'c1', kind: 'normal', code: '31', x: 0, y: 0, descriptions: [] },
        { id: 'c2', kind: 'normal', code: '32', x: 1, y: 1, descriptions: [] },
      ],
      courses: [],
    },
  } as unknown as CourseRevision
  const oppsett = {
    steg: ['planlagt', 'utsatt', 'kontrollert'] as ControlState[],
    punkter: [
      { id: 'c1', lat: 58, lon: 8 },
      { id: 'c2', lat: 58.1, lon: 8.1 },
    ],
  }

  it('sender sjekkpunktene på trinnene i bruk, og hakkene per post', () => {
    const pakke = byggKlokkepakke(
      'Testløp',
      revisjon,
      [
        { controlId: 'c1', state: 'planlagt' },
        {
          controlId: 'c2',
          state: 'utsatt',
          avkrysset: {
            o2: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' },
            ukjent: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' },
          },
        },
      ],
      oppsett,
      undefined,
      null,
      oppgaver,
    )
    expect(pakke.o).toEqual([
      ['o1', 'utsatt', 'Sjekk o1'],
      ['o2', 'utsatt', 'Sjekk o2'],
      ['o3', 'kontrollert', 'Sjekk o3'],
    ])
    expect(pakke.ak).toEqual([[1, 1]])
    expect(byggKlokkedelta(pakke).ak).toEqual([[1, 1]])
  })

  it('bytter gm når sjekkpunktene endres, og bare m når et hakk endres', () => {
    const a = byggKlokkepakke('T', revisjon, [], oppsett, undefined, null, oppgaver)
    const b = byggKlokkepakke(
      'T',
      revisjon,
      [{ controlId: 'c1', state: 'planlagt', avkrysset: { o1: { by: 'K', at: 'x' } } }],
      oppsett,
      undefined,
      null,
      oppgaver,
    )
    const c = byggKlokkepakke('T', revisjon, [], oppsett, undefined, null, oppgaver.slice(1))
    expect(b.gm).toBe(a.gm)
    expect(b.m).not.toBe(a.m)
    expect(c.gm).not.toBe(a.gm)
  })

  it('leser hakkene i meldingen', () => {
    expect(lesKlokkemeldinger([{ id: 'c1', s: 'utsatt', t: 1700000000, a: ['o1', 3, ''] }])).toEqual([
      { id: 'c1', s: 'utsatt', t: 1700000000, a: ['o1'] },
    ])
  })

  it('huker av og fjerner sjekkpunktene på trinnet klokka gikk gjennom', () => {
    const status = statusFraKlokke(
      {
        controlId: 'c1',
        state: 'planlagt',
        avkrysset: {
          o2: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' },
          o4: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' },
        },
      },
      { id: 'c1', s: 'utsatt', t: NÅ / 1000 - 60, a: ['o1'] },
      'Ståle G.',
      ['planlagt', 'utsatt', 'kontrollert', 'prøveløpt'],
      oppgaver,
      NÅ,
    )
    expect(status.avkrysset).toEqual({
      o1: { by: 'Ståle G.', at: '2026-07-02T11:59:00.000Z' },
      // Hakket på et høyere trinn ryddes bort når posten bare er satt ut.
      // o2 er på trinnet, men ikke med i lista fra klokka: ikke huket av.
    })
  })

  it('beholder hakket og hvem som satte det, når det sto fra før', () => {
    const status = statusFraKlokke(
      {
        controlId: 'c1',
        state: 'planlagt',
        avkrysset: { o1: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' } },
      },
      { id: 'c1', s: 'utsatt', t: NÅ / 1000 - 60, a: ['o1', 'o2'] },
      'Ståle G.',
      ['planlagt', 'utsatt'],
      oppgaver,
      NÅ,
    )
    expect(status.avkrysset).toEqual({
      o1: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' },
      o2: { by: 'Ståle G.', at: '2026-07-02T11:59:00.000Z' },
    })
  })

  it('lar hakkene være uten lista fra klokka', () => {
    const før = {
      controlId: 'c1',
      state: 'planlagt' as const,
      avkrysset: { o1: { by: 'Kari', at: '2026-07-01T12:00:00.000Z' } },
    }
    const status = statusFraKlokke(
      før,
      { id: 'c1', s: 'utsatt', t: NÅ / 1000 - 60 },
      'Ståle G.',
      ['planlagt', 'utsatt'],
      oppgaver,
      NÅ,
    )
    expect(status.avkrysset).toEqual(før.avkrysset)
  })
})
