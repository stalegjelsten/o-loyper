import { describe, expect, it } from 'vitest'
import { hvittUtenfor, nøkkelhull } from './layoutverktoy'
import { layoutPåArket, layoutmålestokk, type Arkplass } from './layoutPaArket'
import { tilKartobjekter } from './kartoppsett'
import { TESTOPPSETT as STANDARDOPPSETT } from '../test/klubbprofil'
import type { EventData, Kartobjekt } from './types'

const arrangement = (objekter: Kartobjekt[]): EventData => ({
  title: 'Testløp',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [],
  courses: [
    { id: '1', name: 'Lang', controlIds: [], lengthM: 0 },
    { id: '2', name: 'Kort', controlIds: [], lengthM: 0, utskrift: { målestokk: 7500 } },
  ],
  objekter,
})

const ramme = (over: Partial<Kartobjekt> = {}): Kartobjekt => ({
  id: 'r',
  art: 'ramme',
  punkter: [
    { x: -100, y: -50 },
    { x: 100, y: 50 },
  ],
  ...over,
})

const ark = (over: Partial<Arkplass> = {}): Arkplass => ({
  midt: { x: 0, y: 0 },
  målestokk: 10000,
  kartmålestokk: 10000,
  ...over,
})

const A4L = { bredde: 297, høyde: 210 }
const A5S = { bredde: 148.5, høyde: 210 }

describe('layoutmålestokk', () => {
  it('bruker merket på objektet', () => {
    expect(layoutmålestokk(ramme({ målestokk: 4000 }), arrangement([]), 10000)).toBe(4000)
  })

  it('regner layout i én løype som lagt ut i løypas målestokk, og ellers i den vanlige', () => {
    const ev = arrangement([])
    expect(layoutmålestokk(ramme({ løyper: ['2'] }), ev, 10000)).toBe(7500)
    expect(layoutmålestokk(ramme({ løyper: ['1'] }), ev, 10000)).toBe(10000)
    expect(layoutmålestokk(ramme(), ev, 10000)).toBe(10000)
    expect(layoutmålestokk(ramme({ løyper: ['1', '2'] }), ev, 10000)).toBe(10000)
  })
})

describe('layoutPåArket: målestokken', () => {
  it('skalerer layout fra en annen målestokk om midten av arket, og merker den', () => {
    const ev = arrangement([ramme()])
    // Fra 1:10 000 til 1:7 500 krymper alt i kartet til tre firedeler.
    const ut = layoutPåArket(ev, '2', null, ark({ målestokk: 7500 }), 10000)
    expect(ut.objekter![0]).toMatchObject({
      punkter: [
        { x: -75, y: -37.5 },
        { x: 75, y: 37.5 },
      ],
      målestokk: 7500,
    })
    // Og tilbake igjen.
    expect(layoutPåArket(ut, '1', null, ark(), 10000).objekter![0]!.punkter).toEqual(ramme().punkter)
  })

  it('gir det samme arrangementet tilbake når layouten alt er på arket', () => {
    const ev = arrangement([ramme({ ark: A4L })])
    expect(layoutPåArket(ev, '1', null, ark({ midt: { x: 5, y: 5 }, papir: A4L }), 10000)).toBe(ev)
    // Et objekt uten ark regnes som lagt ut på arket det står på.
    const uten = arrangement([ramme()])
    expect(layoutPåArket(uten, '1', null, ark({ papir: A4L }), 10000)).toBe(uten)
  })

  it('lar layout i andre løyper stå', () => {
    const ev = arrangement([ramme({ løyper: ['1'] })])
    expect(layoutPåArket(ev, '2', null, ark({ målestokk: 5000 }), 10000)).toBe(ev)
  })

  it('holder et hvitt felt rundt ramma som et nøkkelhull', () => {
    const hull = [
      { x: -90, y: -40 },
      { x: 90, y: -40 },
      { x: 90, y: 40 },
      { x: -90, y: 40 },
    ]
    const o: Kartobjekt = {
      id: 'h',
      art: 'whiteout',
      punkter: hvittUtenfor(hull, { minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 }),
    }
    const ut = layoutPåArket(arrangement([o]), '1', null, ark({ målestokk: 5000 }), 10000)
    const delt = nøkkelhull(ut.objekter![0]!.punkter)
    expect(delt).not.toBeNull()
    expect(Math.max(...delt!.indre.map((p) => p.x))).toBeCloseTo(45)
  })

  it('lar ytterkanten av et hvitt felt utenfor kartet dekke like mye kart i en større målestokk', () => {
    const hull = [
      { x: -90, y: -40 },
      { x: 90, y: -40 },
      { x: 90, y: 40 },
      { x: -90, y: 40 },
    ]
    const ytre = { minX: -1000, minY: -800, maxX: 600, maxY: 1200 }
    const o: Kartobjekt = { id: 'h', art: 'whiteout', punkter: hvittUtenfor(hull, ytre) }
    // Fra 1:7 500 til 1:5 000: hullet krymper i kartet, ytterkanten står.
    const ut = layoutPåArket(
      arrangement([{ ...o, målestokk: 7500 }]),
      '1',
      null,
      ark({ målestokk: 5000, midt: { x: 0, y: 0 } }),
      10000,
    )
    const delt = nøkkelhull(ut.objekter![0]!.punkter)!
    expect(Math.max(...delt.indre.map((p) => p.x))).toBeCloseTo(60)
    expect(Math.min(...delt.ytre.map((p) => p.x))).toBeCloseTo(-1000)
    expect(Math.min(...delt.ytre.map((p) => p.y))).toBeCloseTo(-800)
    expect(Math.max(...delt.ytre.map((p) => p.x))).toBeCloseTo(600)
    expect(Math.max(...delt.ytre.map((p) => p.y))).toBeCloseTo(1200)

    // Fra 1:7 500 til 1:10 000 vokser den med arket.
    const større = layoutPåArket(
      arrangement([{ ...o, målestokk: 7500 }]),
      '1',
      null,
      ark({ målestokk: 10000 }),
      10000,
    )
    const ytreStørre = nøkkelhull(større.objekter![0]!.punkter)!.ytre
    expect(Math.min(...ytreStørre.map((p) => p.x))).toBeCloseTo((-1000 * 4) / 3)
  })
})

describe('layoutPåArket: innfelt kart', () => {
  it('er like stort på et annet ark, og viser det samme stedet', () => {
    // 60 × 40 mm øverst til høyre på et liggende A4-ark.
    const innfelt = { midt: { x: 12, y: 8 }, målestokk: 5000 }
    const o = ramme({ punkter: [{ x: 80, y: 95 }, { x: 140, y: 55 }], ark: A4L, innfelt })
    const ut = layoutPåArket(arrangement([o]), '1', null, ark({ papir: A5S }), 10000).objekter![0]!
    const [a, b] = ut.punkter
    expect(b!.x - a!.x).toBeCloseTo(60)
    expect(a!.y - b!.y).toBeCloseTo(40)
    expect(A5S.bredde / 2 - b!.x).toBeCloseTo(A4L.bredde / 2 - 140)
    expect(ut.innfelt).toEqual(innfelt)
  })
})

describe('layoutPåArket: arket', () => {
  // Et A4 liggende ark i 1:10 000 med midten i (0, 0): x −148,5 til 148,5 og
  // y −105 til 105 i kartet, som er millimeter på arket.
  const i = (d: number) => ({ minX: -148.5 + d, minY: -105 + d, maxX: 148.5 - d, maxY: 105 - d })

  it('legger ei ramme rundt arket rundt feltet', () => {
    const b = i(6)
    const o = ramme({ punkter: [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }], ark: A4L })
    const ut = layoutPåArket(arrangement([o]), '1', null, ark({ papir: A5S }), 10000).objekter![0]!
    // Feltet er 148,5 mm bredt: x −74,25 til 74,25. Ramma står 6 mm inn.
    expect(ut.punkter[0]!.x).toBeCloseTo(-74.25 + 6)
    expect(ut.punkter[1]!.x).toBeCloseTo(74.25 - 6)
    expect(ut.punkter[0]!.y).toBeCloseTo(-105 + 6)
    expect(ut.ark).toEqual(A5S)
  })

  it('flytter postbeskrivelsen med hjørnet den står i, og beholder rutene', () => {
    // Øvre høyre hjørne, 57 mm inn og 9 mm ned; ruta er 6 mm.
    const x = 148.5 - 57
    const y = 105 - 9
    const o: Kartobjekt = {
      id: 'b',
      art: 'beskrivelse',
      punkter: [
        { x, y },
        { x: x + 6, y },
      ],
      ark: A4L,
    }
    const ut = layoutPåArket(arrangement([o]), '1', null, ark({ papir: A5S }), 10000).objekter![0]!
    expect(ut.punkter[0]!.x).toBeCloseTo(74.25 - 57)
    expect(ut.punkter[0]!.y).toBeCloseTo(y)
    expect(ut.punkter[1]!.x - ut.punkter[0]!.x).toBeCloseTo(6)
  })

  it('flytter en tekstboks hel, uten å strekke den', () => {
    // En tittel øverst til venstre, bred nok til å gå inn i midtre tredjedel.
    const o: Kartobjekt = {
      id: 't',
      art: 'tekst',
      punkter: [
        { x: -148.5 + 6, y: 105 - 6 },
        { x: -148.5 + 122, y: 105 - 14 },
      ],
      tekst: '$(CourseName)',
      ark: A4L,
    }
    const ut = layoutPåArket(arrangement([o]), '1', null, ark({ papir: A5S }), 10000).objekter![0]!
    expect(ut.punkter[0]!.x).toBeCloseTo(-74.25 + 6)
    expect(ut.punkter[1]!.x - ut.punkter[0]!.x).toBeCloseTo(116)
  })

  it('følger målestokken og arket på en gang', () => {
    const b = i(6)
    const o = ramme({ punkter: [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY }], ark: A4L })
    // A5-feltet i 1:5 000 er halvparten så stort i kartet.
    const ut = layoutPåArket(arrangement([o]), '1', null, ark({ målestokk: 5000, papir: A5S }), 10000)
    const r = ut.objekter![0]!
    expect(r.punkter[0]!.x).toBeCloseTo((-74.25 + 6) / 2)
    expect(r.punkter[1]!.y).toBeCloseTo((105 - 6) / 2)
    expect(r).toMatchObject({ målestokk: 5000, ark: A5S })
  })
})

describe('layoutPåArket: det som hører sammen', () => {
  it('flytter tittelfeltet i HOK A4 stående samlet inn i et A5-felt', () => {
    const A4S = { bredde: 210, høyde: 297 }
    const hok = STANDARDOPPSETT.find((o) => o.navn === 'HOK A4 stående')!
    const objekter = tilKartobjekter(hok, {
      ark: { minX: -105, minY: -148.5, maxX: 105, maxY: 148.5 },
      tilKartMm: 1,
    }).map((o, i) => ({ ...o, id: String(i + 1), ark: A4S }))
    const ut = layoutPåArket(arrangement(objekter), '1', null, ark({ papir: A5S }), 10000).objekter!
    const før = (tekst: string) => objekter.find((o) => o.tekst === tekst)!.punkter[0]!
    const etter = (tekst: string) => ut.find((o) => o.tekst === tekst)!.punkter[0]!
    // Merket, arrangementet, kartopplysningene og nordpila står der de sto
    // i forhold til hverandre: alt i tittelfeltet er flyttet like langt.
    const flytt = etter('HOK logo.svg').x - før('HOK logo.svg').x
    for (const t of ['$(EventTitle)', '$(MapBlock)', 'HOK nordpil.png']) {
      expect(etter(t).x - før(t).x).toBeCloseTo(flytt)
    }
    // Tittelfeltet beholder bredden.
    const felt = (os: Kartobjekt[]) => os.filter((o) => o.art === 'whiteout')[1]!.punkter
    const bredde = (ps: { x: number }[]) => Math.max(...ps.map((p) => p.x)) - Math.min(...ps.map((p) => p.x))
    expect(bredde(felt(ut))).toBeCloseTo(bredde(felt(objekter)))
  })
})

describe('layoutPåArket: midten av arket', () => {
  it('flytter layout som er lagt ut på et ark med en annen midte, også felles layout', () => {
    const r = ramme({ målestokk: 10000, ark: A4L, arkmidt: { x: 0, y: 0 } })
    const ut = layoutPåArket(arrangement([r]), '1', null, ark({ papir: A4L, midt: { x: 30, y: -20 } }), 10000)
    expect(ut.objekter![0]!.punkter).toEqual([
      { x: -70, y: -70 },
      { x: 130, y: 30 },
    ])
    expect(ut.objekter![0]!.arkmidt).toEqual({ x: 30, y: -20 })
  })

  it('lar layout uten midte stå der den er lagt ut', () => {
    const ev = arrangement([ramme({ målestokk: 10000, ark: A4L })])
    expect(layoutPåArket(ev, '1', null, ark({ papir: A4L, midt: { x: 30, y: -20 } }), 10000)).toBe(ev)
  })

  it('tar arket dratt i utskriften fra midten objektet er lagt ut på', () => {
    const r = ramme({ målestokk: 10000, ark: A4L, arkmidt: { x: 10, y: 0 } })
    const ut = layoutPåArket(
      arrangement([r]),
      '1',
      null,
      ark({ papir: A4L, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }),
      10000,
    )
    expect(ut.objekter![0]!.punkter[0]).toEqual({ x: -80, y: -70 })
  })
})

describe('layoutPåArket: arket flyttet i utskriften', () => {
  it('flytter layouten med arket, også i samme målestokk og på samme ark', () => {
    const r = ramme({ målestokk: 10000, ark: A4L, løyper: ['1'] })
    const ut = layoutPåArket(
      arrangement([r]),
      '1',
      null,
      ark({ papir: A4L, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }),
      10000,
    )
    expect(ut.objekter![0]!.punkter).toEqual([
      { x: -70, y: -70 },
      { x: 130, y: 30 },
    ])
  })

  it('lar layouten stå uten lagtVed', () => {
    const ev = arrangement([ramme({ målestokk: 10000, ark: A4L })])
    expect(layoutPåArket(ev, '1', null, ark({ papir: A4L, midt: { x: 30, y: -20 } }), 10000)).toBe(ev)
  })

  it('flytter og skalerer på en gang', () => {
    const r = ramme({ målestokk: 10000, ark: A4L, løyper: ['1'] })
    const ut = layoutPåArket(
      arrangement([r]),
      '1',
      null,
      ark({ papir: A4L, målestokk: 5000, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }),
      10000,
    )
    expect(ut.objekter![0]!.punkter[0]!.x).toBeCloseTo(30 - 50)
    expect(ut.objekter![0]!.punkter[0]!.y).toBeCloseTo(-20 - 25)
  })

  it('lar løypas egne hvite felt i terrenget ligge på kartet', () => {
    const felt: Kartobjekt = {
      id: 'h',
      art: 'whiteout',
      løyper: ['1'],
      målestokk: 10000,
      ark: A4L,
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
    }
    const ev = arrangement([felt])
    expect(
      layoutPåArket(ev, '1', null, ark({ papir: A4L, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }), 10000),
    ).toBe(ev)
    // … også i en annen målestokk.
    expect(layoutPåArket(ev, '1', null, ark({ papir: A4L, målestokk: 5000 }), 10000)).toBe(ev)
  })

  it('lar et hvitt felt i terrenget som flere løyper deler, ligge på kartet', () => {
    const felt: Kartobjekt = {
      id: 'h',
      art: 'whiteout',
      løyper: ['0', '1', '2'],
      målestokk: 10000,
      ark: A4L,
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
    }
    const ev = arrangement([felt])
    expect(
      layoutPåArket(ev, '1', null, ark({ papir: A4L, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }), 10000),
    ).toBe(ev)
    expect(layoutPåArket(ev, '2', null, ark({ papir: A4L, målestokk: 5000 }), 10000)).toBe(ev)
  })

  it('flytter et hvitt felt som står i alle løyper, som en marg på arket', () => {
    const felt: Kartobjekt = {
      id: 'h',
      art: 'whiteout',
      målestokk: 10000,
      ark: A4L,
      punkter: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ],
    }
    const ev = arrangement([felt])
    expect(
      layoutPåArket(ev, '1', null, ark({ papir: A4L, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }), 10000),
    ).not.toBe(ev)
  })

  it('flytter et hvitt felt med tekst inni som layout', () => {
    const felt: Kartobjekt = {
      id: 'h',
      art: 'whiteout',
      løyper: ['1'],
      målestokk: 10000,
      ark: A4L,
      punkter: [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 20 },
        { x: 0, y: 20 },
      ],
    }
    const tekst: Kartobjekt = { id: 't', art: 'tekst', tekst: 'Tittel', løyper: ['1'], målestokk: 10000, ark: A4L, punkter: [{ x: 5, y: 15 }, { x: 15, y: 5 }] }
    const ut = layoutPåArket(
      arrangement([felt, tekst]),
      '1',
      null,
      ark({ papir: A4L, midt: { x: 30, y: -20 }, lagtVed: { x: 0, y: 0 } }),
      10000,
    )
    expect(ut.objekter![0]!.punkter[0]).toEqual({ x: 30, y: -20 })
    expect(ut.objekter![1]!.punkter[0]).toEqual({ x: 35, y: -5 })
  })

})
