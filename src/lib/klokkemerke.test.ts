import { describe, expect, it } from 'vitest'
import {
  erKartfeil,
  finnKlokkemerke,
  gpsTilMm,
  kommentarFraKlokke,
  lesKlokkemerker,
  merkeFraLenke,
  merkeKategori,
  ventendeKlokkemerker,
  type Passpunkt,
} from './klokkemerke'
import { mmToWgs84, fitGeoref } from './geo'

describe('lesKlokkemerker', () => {
  it('leser markeringene og hopper over avkryssinger og tull', () => {
    expect(
      lesKlokkemerker([
        { id: 'c1', s: 'utsatt', t: 1700000000 },
        { m: 'kart', t: 1700000000, g: [58.1, 8.0, 10] },
        { m: 'ukjent', t: 1700000000, g: [58.1, 8.0, 10] },
        { m: 'sti', t: 1700000000 },
        { m: 'sti', t: 1700000000, g: [91, 8, 10] },
        null,
      ]),
    ).toEqual([{ m: 'kart', t: 1700000000, g: [58.1, 8.0, 10] }])
  })

  it('gir en tom liste for det som ikke er en liste', () => {
    expect(lesKlokkemerker({ m: 'kart' })).toEqual([])
  })
})

describe('gpsTilMm', () => {
  it('finner tilbake kartmillimeterne georefereringen ga, også på et dreid kart', () => {
    // En kalibrering med dreining og 1:10 000, og postene regnet ut av den.
    const georef = fitGeoref(
      [
        { x: 0, y: 0, lat: 58.15, lon: 8.0 },
        { x: 100, y: 20, lat: 58.1508, lon: 8.0185 },
        { x: -30, y: 150, lat: 58.1636, lon: 7.9998 },
      ],
      10000,
    )
    const poster = [
      { x: 0, y: 0 },
      { x: 80, y: 10 },
      { x: 40, y: 120 },
      { x: -50, y: 60 },
    ]
    const pass: Passpunkt[] = poster.map((p) => ({ ...p, ...mmToWgs84(georef, p.x, p.y) }))
    const tilMm = gpsTilMm(pass)!

    const mål = mmToWgs84(georef, 25, 70)
    const tilbake = tilMm(mål.lat, mål.lon)
    // Innenfor 0,1 mm, som er én meter i 1:10 000 — langt under det GPS-en treffer.
    expect(Math.abs(tilbake.x - 25)).toBeLessThan(0.1)
    expect(Math.abs(tilbake.y - 70)).toBeLessThan(0.1)
  })

  it('trenger minst to punkter på hvert sitt sted', () => {
    expect(gpsTilMm([{ x: 0, y: 0, lat: 58, lon: 8 }])).toBeNull()
    expect(
      gpsTilMm([
        { x: 0, y: 0, lat: 58, lon: 8 },
        { x: 10, y: 0, lat: 58, lon: 8 },
      ]),
    ).toBeNull()
  })
})

describe('kommentarFraKlokke', () => {
  const tilMm = () => ({ x: 12.3456, y: -7 })
  const NÅ = Date.parse('2026-07-02T12:00:00.000Z')

  it('blir en åpen kommentar med kategorien som tekst', () => {
    const t = Date.parse('2026-07-02T10:00:00.000Z') / 1000
    const k = kommentarFraKlokke({ m: 'kart', t, g: [58.1, 8.2, 10] }, 'Kari', 'e1', tilMm, 'r1', NÅ)
    expect(k).toMatchObject({
      eventId: 'e1',
      geometry: { kind: 'lapp', at: { x: 12.35, y: -7 } },
      text: 'Kartfeil (markert på klokka, ±10 m)',
      type: 'kommentar',
      revisionId: 'r1',
      by: 'Kari',
      at: '2026-07-02T10:00:00.000Z',
      status: 'åpen',
      replies: [],
    })
  })

  it('gir samme id for samme markering, og en annen for en annen person', () => {
    const merke = { m: 'sti' as const, t: 1700000000, g: [58.1, 8.2, 10] as [number, number, number] }
    const a = kommentarFraKlokke(merke, 'Kari', 'e1', tilMm, undefined, NÅ)
    expect(kommentarFraKlokke(merke, 'Kari', 'e1', tilMm, undefined, NÅ).id).toBe(a.id)
    expect(kommentarFraKlokke(merke, 'Ola', 'e1', tilMm, undefined, NÅ).id).not.toBe(a.id)
  })

  it('merker sti, vegetasjon og kartfeil som noe som gjelder kartet', () => {
    const t = 1700000000
    for (const m of ['kart', 'sti', 'veg'] as const) {
      const k = kommentarFraKlokke({ m, t, g: [58.1, 8.2, 10] }, 'Kari', 'e1', tilMm, undefined, NÅ)
      expect(k.kategori).toBe('kart')
    }
  })

  it('lar fare og annet stå uten kartkategori', () => {
    const t = 1700000000
    for (const m of ['fare', 'annet'] as const) {
      const k = kommentarFraKlokke({ m, t, g: [58.1, 8.2, 10] }, 'Kari', 'e1', tilMm, undefined, NÅ)
      expect(k).not.toHaveProperty('kategori')
    }
    expect(erKartfeil('fare')).toBe(false)
    expect(erKartfeil('veg')).toBe(true)
  })

  it('setter et tidspunkt fram i tid til nå', () => {
    const k = kommentarFraKlokke({ m: 'fare', t: NÅ / 1000 + 3600, g: [58, 8, 50] }, 'Kari', 'e1', tilMm, undefined, NÅ)
    expect(k.at).toBe('2026-07-02T12:00:00.000Z')
  })
})

describe('merkelenka fra klokka', () => {
  it('leser arrangement og tidspunkt, fra hel lenke og fra fragment', () => {
    expect(merkeFraLenke('https://eksempel.no/#/merke/abc-123/1700000000')).toEqual({
      eventId: 'abc-123',
      t: 1700000000,
    })
    expect(merkeFraLenke('#/merke/abc/5')).toEqual({ eventId: 'abc', t: 5 })
  })

  it('avviser alt annet', () => {
    expect(merkeFraLenke('#/del/ABCDEF')).toBeNull()
    expect(merkeFraLenke('#/merke/abc')).toBeNull()
    expect(merkeFraLenke('#/merke/abc/ikke-tall')).toBeNull()
    expect(merkeFraLenke('#/merke//17')).toBeNull()
    expect(merkeFraLenke('#/merke/abc%/17')).toBeNull()
    expect(merkeFraLenke('')).toBeNull()
  })

  it('finner kommentaren serveren laget av markeringen', () => {
    const merke = { m: 'sti' as const, t: 1700000000, g: [58.1, -8.2, 10] as [number, number, number] }
    const kommentar = kommentarFraKlokke(merke, 'Kari', 'e1', () => ({ x: 1, y: 2 }))
    const andre = [{ id: 'klokke-abc-1700000001-5810000-820000' }, { id: 'lapp-1700000000-x' }]
    expect(finnKlokkemerke([...andre, kommentar], 1700000000)).toBe(kommentar)
    expect(finnKlokkemerke(andre, 1700000000)).toBeUndefined()
  })
})

describe('ventendeKlokkemerker', () => {
  const nå = 1700003600_000
  const lag = (t: number, navn = 'Kari') =>
    kommentarFraKlokke({ m: 'kart', t, g: [58.1, 8.2, 10] }, navn, 'e1', () => ({ x: 1, y: 2 }), undefined, nå)
  const fersk = lag(1700000000)
  const nyere = lag(1700003000)

  it('gir dine urørte, ferske markeringer, nyeste først', () => {
    expect(ventendeKlokkemerker([fersk, nyere], 'Kari', new Set(), nå)).toEqual([nyere, fersk])
    expect(merkeKategori(fersk)).toBe('Kartfeil')
  })

  it('hopper over andres, gamle, sette og dem noen har rørt', () => {
    const utelatt = [
      lag(1700000000, 'Ola'),
      lag(1700000000 - 13 * 3600),
      { ...fersk, text: 'Stien er borte' },
      { ...fersk, status: 'løst' as const },
      { ...fersk, replies: [{ id: 'r', text: 'ok', at: fersk.at }] },
      { ...fersk, id: 'lapp-1' },
    ]
    expect(ventendeKlokkemerker(utelatt, 'Kari', new Set(), nå)).toEqual([])
    expect(ventendeKlokkemerker([fersk], 'Kari', new Set([fersk.id]), nå)).toEqual([])
    expect(ventendeKlokkemerker([fersk], undefined, new Set(), nå)).toEqual([])
  })
})

describe('strekk fra klokka', () => {
  const tilMm = (lat: number, lon: number) => ({ x: lon * 100, y: lat * 100 })

  it('leser punktene etter starten, og dropper et ødelagt strekk men beholder punktet', () => {
    expect(
      lesKlokkemerker([
        { m: 'sti', t: 1700000000, g: [58.1, 8.0, 10], l: [58.2, 8.1, 58.3, 8.2] },
        { m: 'sti', t: 1700000001, g: [58.1, 8.0, 10], l: [58.2, 8.1, 58.3] },
        { m: 'sti', t: 1700000002, g: [58.1, 8.0, 10], l: [95, 8.1] },
      ]),
    ).toEqual([
      { m: 'sti', t: 1700000000, g: [58.1, 8.0, 10], l: [58.2, 8.1, 58.3, 8.2] },
      { m: 'sti', t: 1700000001, g: [58.1, 8.0, 10] },
      { m: 'sti', t: 1700000002, g: [58.1, 8.0, 10] },
    ])
  })

  it('blir en kommentar med strekket som geometri, med starten først', () => {
    const k = kommentarFraKlokke(
      { m: 'sti', t: 1700000000, g: [1, 2, 10], l: [1, 3, 2, 3] },
      'Kari',
      'e1',
      tilMm,
    )
    expect(k.geometry).toEqual({
      kind: 'strekk',
      punkter: [
        { x: 200, y: 100 },
        { x: 300, y: 100 },
        { x: 300, y: 200 },
      ],
    })
    // Teksten er den samme som for et punkt, så «Skriv mer» kjenner den igjen.
    expect(k.text).toBe('Sti/vei stemmer ikke (markert på klokka, ±10 m)')
  })
})
