import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import { hvittUtenfor } from '../layoutverktoy'
import type { Control, Course, EventData } from '../types'
import { TESTOPPSETT as STANDARDOPPSETT } from '../../test/klubbprofil'
import {
  alleArk,
  arkfordeling,
  arkMedMidt,
  arkMedVinduer,
  midtPåLøypa,
  perArk,
  arkIKartet,
  arkmidt,
  feltplass,
  feltstørrelse,
  samleark,
  samlenavn,
  samletFilnavn,
  gjeldendeArk,
  gjeldendeArkplass,
  layoutForUtskrift,
  layoutFlyttFor,
  omPåtrykket,
  papirvalg,
  passendeMålestokk,
  medKartform,
  plassertUtskrift,
  pdfFilnavn,
  sammeArk,
  standardvalg,
  utskriftsoppsett,
  type Utskriftsvalg,
} from './utskriftsvalg'

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret' }

const post = (id: string, kind: Control['kind'], x: number, y: number): Control => ({
  id,
  kind,
  x,
  y,
  descriptions: [],
})

// En løype som er 100 mm bred og 60 mm høy i kartet.
const POSTER = [post('s', 'start', 0, 0), post('a', 'normal', 100, 60), post('m', 'finish', 50, 20)]
const LØYPE: Course = { id: '1', name: 'A: lang/kort', controlIds: ['s', 'a', 'm'], lengthM: 2000 }

const arrangement = (over: Partial<EventData> = {}, løype: Partial<Course> = {}): EventData => ({
  title: 'Testløp',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [...POSTER, post('x', 'normal', 300, -200)],
  courses: [{ ...LØYPE, ...løype }],
  ...over,
})

const valg = (over: Partial<Utskriftsvalg> = {}): Utskriftsvalg => ({
  løypeId: '1',
  målestokk: 10000,
  papir: 'a4-liggende',
  lilla: 'under',
  ...over,
})

const midtAv = (b: { minX: number; minY: number; maxX: number; maxY: number }) => ({
  x: (b.minX + b.maxX) / 2,
  y: (b.minY + b.maxY) / 2,
})

describe('standardvalg og papirvalg', () => {
  it('åpner med A4 i den retningen løypa ligger', () => {
    expect(standardvalg(arrangement(), '1', PAATRYKK)).toEqual(valg())
    const høy = arrangement({ controls: [post('s', 'start', 0, 0), post('a', 'normal', 20, 150), post('m', 'finish', 10, 10)] })
    expect(standardvalg(høy, '1', PAATRYKK).papir).toBe('a4-stående')
  })

  it('følger utsnittet og målestokken løypefila har satt', () => {
    const utskrift = { område: { minX: -10, minY: -10, maxX: 200, maxY: 150 }, målestokk: 7500 }
    const ev = arrangement({}, { utskrift })
    expect(standardvalg(ev, '1', PAATRYKK)).toMatchObject({ papir: 'fil', målestokk: 7500 })
    expect(papirvalg(ev, '1')[0]).toBe('fil')
    // Alle poster har sitt eget oppsett, og her har fila ikke noe.
    expect(papirvalg(ev, null)).not.toContain('fil')
    expect(standardvalg(ev, null, PAATRYKK).målestokk).toBe(10000)
  })

  it('lar lilla dekke når løypefila har slått av blandingen', () => {
    expect(standardvalg(arrangement({ blandLilla: false }), '1', PAATRYKK).lilla).toBe('over')
  })
})

describe('omPåtrykket', () => {
  it('tar med postene i løypa, knekkene og layouten som hører til', () => {
    const ev = arrangement({
      legs: [{ fromId: 's', toId: 'a', bends: [{ x: 50, y: 90 }], merking: 'ingen' }],
      objekter: [
        { id: '1', art: 'tekst', punkter: [{ x: -30, y: 70 }, { x: -10, y: 65 }] },
        { id: '2', art: 'tekst', punkter: [{ x: -90, y: 0 }, { x: -80, y: 5 }], løyper: ['2'] },
      ],
    })
    expect(omPåtrykket(ev, '1')).toEqual({ minX: -30, minY: 0, maxX: 100, maxY: 90 })
    // Uten løype er alle postene med, også den som ikke står i noen løype.
    expect(omPåtrykket(ev, null)).toMatchObject({ maxX: 300, minY: -200 })
  })

  it('tar bare med hullet i et hvitt felt som dekker alt utenfor et område', () => {
    const ramme = [
      { x: -20, y: -20 },
      { x: 120, y: -20 },
      { x: 120, y: 80 },
      { x: -20, y: 80 },
    ]
    const hvitt = hvittUtenfor(ramme, { minX: -2000, minY: -2000, maxX: 2000, maxY: 2000 })
    const ev = arrangement({ objekter: [{ id: '1', art: 'whiteout', punkter: hvitt }] })
    expect(omPåtrykket(ev, '1')).toEqual({ minX: -20, minY: -20, maxX: 120, maxY: 80 })
    expect(utskriftsoppsett(ev, valg(), PAATRYKK).passer).toBe(true)
  })

  it('gir ingenting når det ikke er noe å trykke', () => {
    expect(omPåtrykket(arrangement({ controls: [], courses: [] }), null)).toBeNull()
  })
})

describe('utskriftsoppsett', () => {
  it('fyller et fast ark med kart, med løypa på midten', () => {
    const o = utskriftsoppsett(arrangement(), valg(), PAATRYKK)
    expect(o.papir).toEqual({ bredde: 297, høyde: 210 })
    expect(o.utsnitt).toEqual({ minX: 50 - 148.5, minY: 30 - 105, maxX: 50 + 148.5, maxY: 30 + 105 })
    // Løypa med 15 mm luft på hver side.
    expect(o.innhold).toEqual({ bredde: 130, høyde: 90 })
    expect(o.passer).toBe(true)
  })

  it('forstørrer løypa med målestokken, og sier fra når den ikke får plass', () => {
    const o = utskriftsoppsett(arrangement(), valg({ målestokk: 3000 }), PAATRYKK)
    // 100 mm i kartet er 333 mm på arket i 1:3 000.
    expect(o.innhold.bredde).toBeCloseTo(100 * (10 / 3) + 30)
    expect(o.passer).toBe(false)
    expect(o.utsnitt.maxX - o.utsnitt.minX).toBeCloseTo(297 * 0.3)
    expect(utskriftsoppsett(arrangement(), valg({ målestokk: 3000, papir: 'a3-liggende' }), PAATRYKK).passer).toBe(true)
  })

  it('lar løypa gå helt ut til det skriveren ikke når, men ikke lenger', () => {
    // 287 mm mellom postene får akkurat plass på A4 liggende; 288 gjør det ikke.
    const med = (bredde: number) =>
      arrangement({ controls: [post('s', 'start', 0, 0), post('a', 'normal', bredde, 10), post('m', 'finish', 5, 5)] })
    expect(utskriftsoppsett(med(287), valg(), PAATRYKK).passer).toBe(true)
    expect(utskriftsoppsett(med(288), valg(), PAATRYKK).passer).toBe(false)
  })

  it('lager arket etter utsnittet når det blir bedt om det', () => {
    const o = utskriftsoppsett(arrangement(), valg({ papir: 'utsnitt', målestokk: 5000 }), PAATRYKK)
    expect(o.utsnitt).toEqual({ minX: -7.5, minY: -7.5, maxX: 107.5, maxY: 67.5 })
    expect(o.papir).toEqual({ bredde: 230, høyde: 150 })
    expect(o.passer).toBe(true)
  })

  it('bruker utsnittet og arket fra løypefila', () => {
    const utskrift = {
      område: { minX: -20, minY: -10, maxX: 277, maxY: 200 },
      ark: { bredde: 297, høyde: 210 },
      målestokk: 10000,
    }
    const ev = arrangement({}, { utskrift })
    const o = utskriftsoppsett(ev, valg({ papir: 'fil' }), PAATRYKK)
    expect(o.papir).toEqual({ bredde: 297, høyde: 210 })
    expect(o.utsnitt).toEqual(utskrift.område)
    expect(o.passer).toBe(true)
    // I en større målestokk krymper arket rundt midten av utsnittet, og der
    // ligger løypa for langt ut mot kanten.
    expect(utskriftsoppsett(ev, valg({ papir: 'fil', målestokk: 7500 }), PAATRYKK).passer).toBe(false)
  })

  it('legger et fast ark over det lagrede utsnittet, og sjekker bare at løypa får plass', () => {
    // Et utsnitt som er mye større enn A4 — som hele kartet.
    const utskrift = { område: { minX: -1000, minY: -1000, maxX: 1100, maxY: 1060 } }
    const ev = arrangement({}, { utskrift })
    const o = utskriftsoppsett(ev, valg({ papir: 'a4-liggende' }), PAATRYKK)
    expect(o.utsnitt).toEqual({ minX: 50 - 148.5, minY: 30 - 105, maxX: 50 + 148.5, maxY: 30 + 105 })
    expect(o.passer).toBe(true)
  })

  it('sier fra når arket er plassert så løypa havner utenfor', () => {
    const utskrift = { område: { minX: 60, minY: -100, maxX: 357, maxY: 110 }, ark: { bredde: 297, høyde: 210 } }
    const o = utskriftsoppsett(arrangement({}, { utskrift }), valg({ papir: 'fil' }), PAATRYKK)
    expect(o.utsnitt).toEqual(utskrift.område)
    expect(o.passer).toBe(false)
  })

  it('gir tilbake det samme arket når det er plassert for hånd', () => {
    const papir = { bredde: 297, høyde: 210 }
    const utskrift = plassertUtskrift({ x: 40, y: 25 }, papir, 7500, PAATRYKK)
    // 297 mm på arket i 1:7 500 er 222,75 mm i et kart tegnet for 1:10 000.
    expect(utskrift.område!.maxX - utskrift.område!.minX).toBeCloseTo(222.75)
    expect(utskrift).toMatchObject({ ark: papir, målestokk: 7500 })
    const ev = arrangement({}, { utskrift })
    expect(standardvalg(ev, '1', PAATRYKK)).toMatchObject({ papir: 'fil', målestokk: 7500 })
    const o = utskriftsoppsett(ev, valg({ papir: 'fil', målestokk: 7500 }), PAATRYKK)
    expect(o.utsnitt.minX).toBeCloseTo(utskrift.område!.minX)
    expect(o.utsnitt.maxY).toBeCloseTo(utskrift.område!.maxY)
    expect(o.papir).toEqual(papir)
    expect(o.passer).toBe(true)
  })

  it('flytter ikke arket når layout som følger arket, flyttes', () => {
    // Et hvitt felt lagt ut på arket (med arkmidt) ute ved kanten. Arket står
    // midt over løypa, uansett hvor feltet dras.
    const felt = (x: number) =>
      arrangement({
        objekter: [
          {
            id: 'h',
            art: 'whiteout',
            punkter: [
              { x, y: 0 },
              { x: x + 20, y: 20 },
            ],
            arkmidt: { x: 50, y: 30 },
          },
        ],
      })
    const før = utskriftsoppsett(felt(150), valg(), PAATRYKK).utsnitt
    const etter = utskriftsoppsett(felt(170), valg(), PAATRYKK).utsnitt
    expect(før).toEqual({ minX: 50 - 148.5, minY: 30 - 105, maxX: 50 + 148.5, maxY: 30 + 105 })
    expect(etter).toEqual(før)
    const lagd = (x: number) => utskriftsoppsett(felt(x), valg({ papir: 'utsnitt' }), PAATRYKK).utsnitt
    expect(midtAv(lagd(170))).toEqual(midtAv(lagd(150)))
  })

  it('legger arket midt over layout som står fast i kartet', () => {
    // Uten arkmidt står feltet der det står i kartet, og arket legges rundt det også.
    const ev = arrangement({
      objekter: [{ id: 'h', art: 'whiteout', punkter: [{ x: 150, y: 0 }, { x: 170, y: 20 }] }],
    })
    expect(midtAv(utskriftsoppsett(ev, valg(), PAATRYKK).utsnitt)).toEqual({ x: 85, y: 30 })
  })

  it('kaster når det ikke er noe å skrive ut', () => {
    expect(() =>
      utskriftsoppsett(arrangement({ controls: [], courses: [] }), valg({ løypeId: null }), PAATRYKK),
    ).toThrow(/ingen poster/)
  })
})

describe('plass-sjekken med kartoppsett', () => {
  // A4 liggende over løypa: midten er (50, 30), og arket går fra x −98,5 til
  // 198,5 og y −75 til 135 i 1:10 000.
  const kant = (d: number) => [
    { x: -98.5 + d, y: -75 + d },
    { x: 198.5 - d, y: -75 + d },
    { x: 198.5 - d, y: 135 - d },
    { x: -98.5 + d, y: 135 - d },
  ]
  const hvitMarg = (d: number) => ({
    id: 'hvitt',
    art: 'whiteout' as const,
    punkter: hvittUtenfor(kant(d), { minX: -5000, minY: -5000, maxX: 5000, maxY: 5000 }),
  })
  const ramme = (d: number) => ({
    id: 'ramme',
    art: 'ramme' as const,
    punkter: [kant(d)[0]!, kant(d)[2]!],
  })

  it('regner ikke layout helt ut til kanten av arket som løype', () => {
    // Ramma står helt ute ved kanten, der skriveren ikke når. Den er lagt på
    // arket, og hindrer ikke løypa i å få plass.
    const o = utskriftsoppsett(arrangement({ objekter: [ramme(0), hvitMarg(4)] }), valg(), PAATRYKK)
    expect(o.løypaPasser).toBe(true)
    expect(o.layoutPasser).toBe(true)
    expect(o.passer).toBe(true)
    expect(o.ramme).toBe(true)
    expect(o.plass).toEqual({ bredde: 297 - 10, høyde: 210 - 10 })
  })

  it('sier at løypa ikke får plass når den går inn under det hvite feltet', () => {
    const ev = arrangement({
      controls: [post('s', 'start', 0, 0), post('a', 'normal', 195, 60), post('m', 'finish', 50, 20)],
      objekter: [hvitMarg(8)],
    })
    const o = utskriftsoppsett(ev, valg({ midt: { x: 50, y: 30 } }), PAATRYKK)
    // Innenfor skriverkanten, men ikke innenfor ramma 8 mm inn.
    expect(o.løypaPasser).toBe(false)
    expect(o.layoutPasser).toBe(true)
    expect(o.plass.bredde).toBeCloseTo(297 - 16)
  })

  it('oppgir løypa uten luft og uten layout', () => {
    const o = utskriftsoppsett(arrangement({ objekter: [ramme(0)] }), valg({ målestokk: 3000 }), PAATRYKK)
    expect(o.løype!.bredde).toBeCloseTo(100 * (10 / 3))
    expect(o.løype!.høyde).toBeCloseTo(60 * (10 / 3))
    expect(o.løypaPasser).toBe(false)
  })

  it('sier fra om layout som går utenfor arket, for seg', () => {
    // Lagt for et større ark (eller en mindre målestokk): ramma går 20 mm utenfor.
    const o = utskriftsoppsett(arrangement({ objekter: [ramme(-20)] }), valg(), PAATRYKK)
    expect(o.løypaPasser).toBe(true)
    expect(o.layoutPasser).toBe(false)
    expect(o.passer).toBe(false)
  })
})

describe('samme kartoppsett i ulik målestokk', () => {
  // Ramma og det hvite feltet er lagt på et A4 liggende ark i 1:10 000, med
  // midten i (50, 30), 6 mm inn fra kanten: i kartet 285 × 198 mm.
  const inn = (d: number) => ({ minX: 50 - 148.5 + d, minY: 30 - 105 + d, maxX: 50 + 148.5 - d, maxY: 30 + 105 - d })
  const hjørner = (b: { minX: number; minY: number; maxX: number; maxY: number }) => [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY },
  ]
  const oppsett = [
    { id: 'r', art: 'ramme' as const, punkter: [hjørner(inn(6))[0]!, hjørner(inn(6))[2]!], målestokk: 10000 },
    {
      id: 'h',
      art: 'whiteout' as const,
      punkter: hvittUtenfor(hjørner(inn(6)), { minX: -5000, minY: -5000, maxX: 5000, maxY: 5000 }),
      målestokk: 10000,
    },
  ]
  const midt = { x: 50, y: 30 }

  it('lar layouten følge arket når løypa skrives ut i en annen målestokk', () => {
    const ev = arrangement({ objekter: oppsett })
    // Løypa er 100 × 60 mm i kartet; i 1:7 500 blir den 133 × 80 mm på arket.
    const o = utskriftsoppsett(ev, valg({ målestokk: 7500, midt }), PAATRYKK)
    expect(o.layoutPasser).toBe(true)
    expect(o.løypaPasser).toBe(true)
    // Plassen innenfor ramma er den samme på papiret som i 1:10 000.
    expect(o.plass.bredde).toBeCloseTo(297 - 12)
    expect(o.plass.høyde).toBeCloseTo(210 - 12)

    const lagt = layoutForUtskrift(ev, valg({ målestokk: 7500, midt }), o, PAATRYKK)
    const r = lagt.objekter!.find((x) => x.id === 'r')!
    // 6 mm inn fra kanten på arket er 4,5 mm i kartet i 1:7 500.
    expect(r.punkter[0]!.x).toBeCloseTo(o.utsnitt.minX + 4.5)
    expect(r.punkter[1]!.y).toBeCloseTo(o.utsnitt.maxY - 4.5)
    expect(r.målestokk).toBe(7500)
  })

  it('legger oppsettet på feltet når flere løyper deler ark', () => {
    // Oppsettet er lagt ut på A4 liggende; løypa skrives i et A5-felt (2 per A4).
    const ev = arrangement({ objekter: oppsett.map((o) => ({ ...o, ark: { bredde: 297, høyde: 210 } })) })
    const felt = { bredde: 148.5, høyde: 210 }
    const v = valg({ felt, målestokk: 15000, midt })
    const o = utskriftsoppsett(ev, v, PAATRYKK)
    expect(o.layoutPasser).toBe(true)
    // Ramma står 6 mm inn fra kanten av feltet.
    expect(o.plass.bredde).toBeCloseTo(148.5 - 12)
    const r = layoutForUtskrift(ev, v, o, PAATRYKK).objekter!.find((x) => x.id === 'r')!
    expect(r.punkter[0]!.x).toBeCloseTo(o.utsnitt.minX + 6 * 1.5)
    expect(r.punkter[1]!.x).toBeCloseTo(o.utsnitt.maxX - 6 * 1.5)
    // Uten merket ark regnes layouten som lagt ut på arket løypa ellers får,
    // A4 liggende her, og følger med inn i feltet den også.
    expect(utskriftsoppsett(arrangement({ objekter: oppsett }), v, PAATRYKK).layoutPasser).toBe(true)
  })

  it('ville ellers gått utenfor arket', () => {
    // Uten skaleringen sto ramma 285 mm bred i kartet, som i 1:7 500 er 380 mm på arket.
    const ev = arrangement({ objekter: oppsett })
    const o = utskriftsoppsett(ev, valg({ målestokk: 7500, midt }), PAATRYKK)
    expect(o.utsnitt.maxX - o.utsnitt.minX).toBeCloseTo(297 * 0.75)
    expect(inn(6).maxX - inn(6).minX).toBeGreaterThan(o.utsnitt.maxX - o.utsnitt.minX)
  })
})

describe('arket flyttet for hånd', () => {
  it('står med midten der det er flyttet, også over et lagret utsnitt', () => {
    const o = utskriftsoppsett(arrangement(), valg({ midt: { x: 0, y: 0 } }), PAATRYKK)
    expect(o.utsnitt).toEqual({ minX: -148.5, minY: -105, maxX: 148.5, maxY: 105 })
    expect(o.passer).toBe(true)

    const fil = arrangement({}, {
      utskrift: { område: { minX: 0, minY: 0, maxX: 100, maxY: 100 }, ark: { bredde: 100, høyde: 100 } },
    })
    const f = utskriftsoppsett(fil, valg({ papir: 'fil', midt: { x: 10, y: 20 } }), PAATRYKK)
    expect(f.utsnitt).toEqual({ minX: -40, minY: -30, maxX: 60, maxY: 70 })
    expect(f.passer).toBe(false)
  })

  it('flytter også et ark som er tilpasset løypa, og sier fra når løypa havner utenfor', () => {
    const o = utskriftsoppsett(arrangement(), valg({ papir: 'utsnitt', midt: { x: 60, y: 30 } }), PAATRYKK)
    expect(o.papir).toEqual({ bredde: 130, høyde: 90 })
    expect(o.utsnitt).toEqual({ minX: -5, minY: -15, maxX: 125, maxY: 75 })
    expect(o.passer).toBe(true)
    expect(utskriftsoppsett(arrangement(), valg({ papir: 'utsnitt', midt: { x: 80, y: 30 } }), PAATRYKK).passer).toBe(
      false,
    )
  })

  it('arket i kartet er like stort som papiret, midt over utsnittet', () => {
    const o = utskriftsoppsett(arrangement(), valg(), PAATRYKK)
    expect(arkIKartet(o, 2)).toEqual({ minX: 50 - 74.25, minY: 30 - 52.5, maxX: 50 + 74.25, maxY: 30 + 52.5 })
    expect(arkmidt(o)).toEqual({ x: 50, y: 30 })
  })

  it('viser arket der det er flyttet, når valgene sendes med', () => {
    expect(gjeldendeArk(arrangement(), '1', PAATRYKK, valg({ midt: { x: 0, y: 0 } }))).toEqual({
      minX: -148.5,
      minY: -105,
      maxX: 148.5,
      maxY: 105,
    })
  })
})

describe('pdfFilnavn', () => {
  it('samler flere løyper under ett navn', () => {
    expect(samletFilnavn('Høst/løp', 3)).toBe('Høst-løp 3 løyper.pdf')
  })

  it('bytter ut tegn et filnavn ikke kan ha, og beholder norske bokstaver', () => {
    expect(pdfFilnavn('Høstløp 1/2', arrangement(), valg({ målestokk: 7500 }))).toBe(
      'Høstløp 1-2 A- lang-kort 1-7500.pdf',
    )
    expect(pdfFilnavn('Høstløp', arrangement(), valg({ løypeId: null }))).toBe('Høstløp Alle poster 1-10000.pdf')
  })
})

describe('arket slik det står nå', () => {
  it('er A4 liggende midt over løypa i utskriftsmålestokken', () => {
    // Løypa er 100 × 60 mm med midten i (50, 30); A4 liggende i 1:10 000 er 297 × 210 mm.
    expect(gjeldendeArk(arrangement(), '1', PAATRYKK)).toEqual({ minX: -98.5, minY: -75, maxX: 198.5, maxY: 135 })
    // I 1:15 000 dekker arket mer av kartet.
    const ark = gjeldendeArk(arrangement(), '1', { ...PAATRYKK, utskriftsmålestokk: 15000 })!
    expect(ark.maxX - ark.minX).toBeCloseTo(445.5)
  })

  it('følger utsnittet som er plassert for løypa', () => {
    const utskrift = plassertUtskrift({ x: 0, y: 0 }, { bredde: 210, høyde: 297 }, 10000, PAATRYKK)
    expect(gjeldendeArk(arrangement({}, { utskrift }), '1', PAATRYKK)).toEqual(utskrift.område)
  })

  it('alle arkene til sammen, eller alle postene uten løyper', () => {
    const to = arrangement({
      courses: [LØYPE, { id: '2', name: 'B', controlIds: ['x'], lengthM: 500 }],
    })
    const b = alleArk(to, PAATRYKK)!
    expect(b.minX).toBe(-98.5)
    expect(b.maxX).toBe(300 + 148.5)
    expect(b.minY).toBe(-200 - 105)
    expect(alleArk(arrangement({ courses: [] }), PAATRYKK)).toEqual(gjeldendeArk(arrangement({ courses: [] }), null, PAATRYKK))
    expect(alleArk(arrangement({ controls: [], courses: [] }), PAATRYKK)).toBeNull()
  })
})

describe('samme ark på flere løyper', () => {
  // A lang går fra (0, 0) til (100, 60); B er en kortere løype innenfor den, og
  // X ligger langt unna.
  const tre = arrangement({
    courses: [
      LØYPE,
      { id: '2', name: 'B', controlIds: ['s', 'm'], lengthM: 500 },
      { id: '3', name: 'X', controlIds: ['x'], lengthM: 500 },
    ],
  })

  it('setter en løype som får plass på det samme arket, med samme plassering', () => {
    const fra = valg({ målestokk: 7500, papir: 'a3-stående', midt: { x: 40, y: 20 } })
    const ny = sammeArk(tre, fra, '2', PAATRYKK)
    expect(ny).toMatchObject({ løypeId: '2', målestokk: 7500, papir: 'a3-stående', midt: { x: 40, y: 20 } })
    expect(utskriftsoppsett(tre, ny, PAATRYKK).utsnitt).toEqual(utskriftsoppsett(tre, fra, PAATRYKK).utsnitt)
  })

  it('tar med plasseringen også når arket ikke er flyttet', () => {
    // A lang står midt over seg selv; B, som er mindre, skal stå på det samme arket.
    const ny = sammeArk(tre, valg(), '2', PAATRYKK)
    expect(utskriftsoppsett(tre, ny, PAATRYKK).utsnitt).toEqual(utskriftsoppsett(tre, valg(), PAATRYKK).utsnitt)
  })

  it('flytter arket med også når løypa går utenfor, så rammen står likt', () => {
    const fra = valg({ målestokk: 7500 })
    const ny = sammeArk(tre, fra, '3', PAATRYKK)
    expect(ny).toMatchObject({ løypeId: '3', målestokk: 7500, papir: 'a4-liggende' })
    const o = utskriftsoppsett(tre, ny, PAATRYKK)
    expect(o.utsnitt).toEqual(utskriftsoppsett(tre, fra, PAATRYKK).utsnitt)
    expect(o.passer).toBe(false)
  })

  it('har ingen felles plassering når arket er tilpasset hver løype', () => {
    expect(sammeArk(tre, valg({ papir: 'utsnitt', midt: { x: 1, y: 2 } }), '2', PAATRYKK).midt).toBeUndefined()
  })

  it('bruker et vanlig ark når arket kommer fra fila, og løypa ikke har noe lagret', () => {
    const utskrift = plassertUtskrift({ x: 50, y: 30 }, { bredde: 210, høyde: 297 }, 10000, PAATRYKK)
    const ev = { ...tre, courses: tre.courses.map((c) => (c.id === '1' ? { ...c, utskrift } : c)) }
    const ny = sammeArk(ev, valg({ papir: 'fil' }), '2', PAATRYKK)
    expect(ny).toMatchObject({ papir: 'a4-stående', midt: { x: 50, y: 30 } })
  })
})

describe('flere løyper på samme ark', () => {
  it('legger to stående felt side om side på et liggende A4', () => {
    const ark = samleark({ ark: 'a4', antall: 2, felt: 'stående' })
    expect(ark).toEqual({ bredde: 297, høyde: 210, kolonner: 2, rader: 1 })
    expect(feltstørrelse(ark)).toEqual({ bredde: 148.5, høyde: 210 })
    expect(feltplass(ark, 0)).toEqual({ ark: 0, x: 0, y: 0 })
    expect(feltplass(ark, 1)).toEqual({ ark: 0, x: 148.5, y: 0 })
    // Den tredje løypa begynner på neste ark.
    expect(feltplass(ark, 2)).toEqual({ ark: 1, x: 0, y: 0 })
  })

  it('legger to liggende felt over hverandre på et stående A4, det første øverst', () => {
    const ark = samleark({ ark: 'a4', antall: 2, felt: 'liggende' })
    expect(ark).toEqual({ bredde: 210, høyde: 297, kolonner: 1, rader: 2 })
    expect(feltplass(ark, 0)).toEqual({ ark: 0, x: 0, y: 148.5 })
    expect(feltplass(ark, 1)).toEqual({ ark: 0, x: 0, y: 0 })
  })

  it('deler arket i fire felt med samme retning som arket', () => {
    expect(samleark({ ark: 'a3', antall: 4, felt: 'stående' })).toEqual({
      bredde: 297,
      høyde: 420,
      kolonner: 2,
      rader: 2,
    })
    const ark = samleark({ ark: 'a4', antall: 4, felt: 'liggende' })
    expect(feltstørrelse(ark)).toEqual({ bredde: 148.5, høyde: 105 })
    expect(feltplass(ark, 3)).toEqual({ ark: 0, x: 148.5, y: 0 })
    expect(samlenavn({ ark: 'a4', antall: 4 })).toBe('4 ruter på A4 (A6)')
    expect(samlenavn({ ark: 'a3', antall: 2 })).toBe('2 ruter på A3 (A4)')
  })

  it('deler arket i tre, seks og åtte ruter', () => {
    expect(samleark({ ark: 'a4', antall: 3, felt: 'stående' })).toEqual({ bredde: 297, høyde: 210, kolonner: 3, rader: 1 })
    expect(samleark({ ark: 'a4', antall: 6, felt: 'liggende' })).toEqual({ bredde: 210, høyde: 297, kolonner: 2, rader: 3 })
    expect(feltstørrelse(samleark({ ark: 'a4', antall: 8, felt: 'stående' }))).toEqual({ bredde: 74.25, høyde: 105 })
    expect(samlenavn({ ark: 'a4', antall: 8 })).toBe('8 ruter på A4 (A7)')
    expect(samlenavn({ ark: 'a4', antall: 3 })).toBe('3 ruter på A4 (99 × 210 mm)')
  })

  it('lar feltet gå foran arkvalget, også «tilpasset utsnittet»', () => {
    const felt = { bredde: 148.5, høyde: 210 }
    for (const papir of ['a4-liggende', 'utsnitt'] as const) {
      const o = utskriftsoppsett(arrangement(), valg({ papir, felt }), PAATRYKK)
      expect(o.papir).toEqual(felt)
      expect(o.utsnitt.maxX - o.utsnitt.minX).toBeCloseTo(148.5)
      expect(o.utsnitt.maxY - o.utsnitt.minY).toBeCloseTo(210)
    }
  })
})

describe('største målestokk som passer', () => {
  const MÅLESTOKKER = [15000, 10000, 7500, 5000, 4000]
  const felt = { bredde: 148.5, høyde: 210 }

  it('foreslår den største målestokken der løypa får plass midt i feltet', () => {
    // Løypa er 100 × 60 mm i kartet, og 200 × 120 mm i 1:5 000: for bred
    // for et stående A5-felt. I 1:7 500 er den 133 mm, og går inn.
    const v = valg({ målestokk: 5000, felt })
    expect(utskriftsoppsett(arrangement(), v, PAATRYKK).passer).toBe(false)
    const f = passendeMålestokk(arrangement(), v, PAATRYKK, MÅLESTOKKER)
    expect(f).toEqual({ målestokk: 7500, midt: { x: 50, y: 30 } })
    expect(utskriftsoppsett(arrangement(), { ...v, ...f }, PAATRYKK).passer).toBe(true)
  })

  it('beholder målestokken når løypa bare står skjevt, og forstørrer aldri', () => {
    const v = valg({ målestokk: 10000, felt, midt: { x: 400, y: 400 } })
    expect(passendeMålestokk(arrangement(), v, PAATRYKK, MÅLESTOKKER)?.målestokk).toBe(10000)
  })

  it('gir opp når ingen målestokk er liten nok', () => {
    const v = valg({ målestokk: 5000, felt: { bredde: 30, høyde: 30 } })
    expect(passendeMålestokk(arrangement(), v, PAATRYKK, MÅLESTOKKER)).toBeNull()
  })

  it('legger ruta midt på løypa når arket i fila ville satt poster utenfor', () => {
    const område = { minX: -40, minY: -200, maxX: 170, maxY: 97 }
    const event = arrangement({}, { utskrift: { område, ark: { bredde: 210, høyde: 297 } } })
    const v = valg({ målestokk: 10000, papir: 'fil' })
    const midtX = (u: { minX: number; maxX: number }) => (u.minX + u.maxX) / 2
    const midtY = (u: { minY: number; maxY: number }) => (u.minY + u.maxY) / 2
    // Et helt ark står der fila har det.
    expect(midtY(utskriftsoppsett(event, v, PAATRYKK).utsnitt)).toBeCloseTo(-51.5)
    // I ei rute der løypa ellers falt utenfor, står den midt på.
    const rute = utskriftsoppsett(event, { ...v, felt }, PAATRYKK)
    expect(rute.løypaPasser).toBe(true)
    expect(midtX(rute.utsnitt)).toBeCloseTo(50)
    // Er det plass der arket i fila står, flyttes ingenting.
    const stor = utskriftsoppsett(event, { ...v, felt: { bredde: 297, høyde: 420 } }, PAATRYKK)
    expect(midtY(stor.utsnitt)).toBeCloseTo(-51.5)
  })

  it('lar et forbudt område for alle løypene verken flytte ruta eller gi advarsel', () => {
    const område = { minX: 0, minY: -100, maxX: 100, maxY: 160 }
    const event = arrangement(
      { symboler: [{ id: 'f', art: 'forbudt-område', punkter: [{ x: 900, y: 900 }, { x: 950, y: 900 }, { x: 950, y: 950 }] }] },
      { utskrift: { område, ark: { bredde: 210, høyde: 297 } } },
    )
    const u = utskriftsoppsett(event, valg({ målestokk: 10000, papir: 'fil', felt }), PAATRYKK)
    expect(u.løypaPasser).toBe(true)
    expect((u.utsnitt.minX + u.utsnitt.maxX) / 2).toBeCloseTo(50)
    // Det samme uten et ark i løypefila.
    const uten = { ...event, courses: event.courses.map(({ utskrift: _, ...l }) => l) }
    const v = utskriftsoppsett(uten, valg({ målestokk: 10000, papir: 'a4-stående', felt }), PAATRYKK)
    expect(v.løypaPasser).toBe(true)
    expect((v.utsnitt.minX + v.utsnitt.maxX) / 2).toBeCloseTo(50)
  })

  it('legger ruta midt på draget, som bare har arvet arket til hele løypa', () => {
    const event = arrangement(
      { controls: [...POSTER, post('b', 'normal', 300, 0), post('m2', 'finish', 310, 0)] },
      {
        controlIds: ['s', 'a', 'b', 'm2'],
        kartbytter: [{ plass: 2, drag: 'kartbytte' }],
        utskrift: { område: { minX: 0, minY: -100, maxX: 297, maxY: 110 }, ark: { bredde: 297, høyde: 210 } },
      },
    )
    const u = utskriftsoppsett(event, valg({ målestokk: 10000, papir: 'fil', felt, del: 1 }), PAATRYKK)
    expect((u.utsnitt.minX + u.utsnitt.maxX) / 2).toBeCloseTo(305)
    expect(u.løypaPasser).toBe(true)
  })

  it('regner hver del ved et kartbytte for seg', () => {
    // Del 1 går s–a–b (300 mm bred), del 2 b–m (bare 10 mm).
    const event = arrangement(
      { controls: [...POSTER, post('b', 'normal', 300, 0), post('m2', 'finish', 310, 0)] },
      { controlIds: ['s', 'a', 'b', 'm2'], kartbytter: [{ plass: 2 }] },
    )
    const del1 = passendeMålestokk(event, valg({ målestokk: 10000, felt, del: 0 }), PAATRYKK, [30000, ...MÅLESTOKKER])
    const del2 = passendeMålestokk(event, valg({ målestokk: 4000, felt, del: 1, midt: { x: 0, y: 0 } }), PAATRYKK, MÅLESTOKKER)
    expect(del1?.målestokk).toBe(30000)
    expect(del2?.målestokk).toBe(4000)
  })
})

describe('ark med kartvinduer', () => {
  const hok = STANDARDOPPSETT.find((o) => o.navn.startsWith('HOK kartbytte'))!

  it('gir feltene etter vinduene i oppsettet, to på hvert ark', () => {
    const ark = arkMedVinduer('a4', hok)
    expect(ark).toMatchObject({ bredde: 297, høyde: 210 })
    expect(perArk(ark)).toBe(2)
    const [a, b] = ark.vinduer!
    expect(feltstørrelse(ark, 0)).toEqual({ bredde: a!.maxX - a!.minX, høyde: a!.maxY - a!.minY })
    expect(feltplass(ark, 1)).toEqual({ ark: 0, x: b!.minX, y: b!.minY })
    // Den tredje løypa (eller delen) begynner på neste ark.
    expect(feltplass(ark, 2)).toEqual({ ark: 1, x: a!.minX, y: a!.minY })
    expect(ark.layout!.perVindu).toHaveLength(2)
    expect(new Set([...ark.layout!.felles, ...ark.layout!.perVindu.flat()].map((o) => o.id)).size).toBe(
      ark.layout!.felles.length + ark.layout!.perVindu.flat().length,
    )
  })

  it('gir større vinduer på A3', () => {
    expect(feltstørrelse(arkMedVinduer('a3', hok)).bredde).toBeGreaterThan(feltstørrelse(arkMedVinduer('a4', hok)).bredde + 60)
  })
})

describe('kartsenter', () => {
  const utskrift = {
    område: { minX: 0, minY: 0, maxX: 210 * 0.75, maxY: 297 * 0.75 },
    ark: { bredde: 210, høyde: 297 },
    målestokk: 5000,
  }

  it('flytter arket til midten, i samme målestokk og på samme ark', () => {
    const ev = arrangement({}, { utskrift })
    const f = arkMedMidt(ev, '1', PAATRYKK, { x: 50, y: 30 }, undefined)!
    expect(f.utskrift.målestokk).toBe(5000)
    expect(f.utskrift.ark).toEqual({ bredde: 210, høyde: 297 })
    const o = f.utskrift.område!
    expect((o.minX + o.maxX) / 2).toBeCloseTo(50)
    expect((o.minY + o.maxY) / 2).toBeCloseTo(30)
    // I 1:5 000 er arket halvparten så stort i kartet som på papiret.
    expect(o.maxX - o.minX).toBeCloseTo(105)
    expect(f.dx).toBeCloseTo(50 - 210 * 0.375)
    expect(f.dy).toBeCloseTo(30 - 297 * 0.375)
  })

  it('lar en løype som følger standardmålestokken, fortsette med det', () => {
    const f = arkMedMidt(arrangement(), '1', PAATRYKK, { x: 50, y: 30 })!
    expect(f.utskrift.målestokk).toBeUndefined()
    expect(f.utskrift.ark).toEqual({ bredde: 297, høyde: 210 })
    const ev = arrangement({}, { utskrift: f.utskrift })
    expect(standardvalg(ev, '1', PAATRYKK)).toMatchObject({ papir: 'fil', målestokk: 10000 })
  })

  it('setter løypa midt på arket, eller midt i hullet i layouten', () => {
    const ev = arrangement({}, { utskrift })
    expect(midtPåLøypa(ev, '1', PAATRYKK)).toEqual({ x: 50, y: 30 })

    // Et hvitt felt med hullet 10 mm under midten av arket på papiret.
    const midt = { x: 210 * 0.375, y: 297 * 0.375 }
    const hull = [
      { x: midt.x - 40, y: midt.y - 50 - 5 },
      { x: midt.x + 40, y: midt.y - 50 - 5 },
      { x: midt.x + 40, y: midt.y + 50 - 5 },
      { x: midt.x - 40, y: midt.y + 50 - 5 },
    ]
    const medHull = arrangement(
      {
        objekter: [
          {
            id: 'h',
            art: 'whiteout',
            løyper: ['1'],
            målestokk: 5000,
            ark: { bredde: 210, høyde: 297 },
            punkter: hvittUtenfor(hull, { minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 }),
          },
        ],
      },
      { utskrift },
    )
    const m = midtPåLøypa(medHull, '1', PAATRYKK)!
    expect(m.x).toBeCloseTo(50)
    expect(m.y).toBeCloseTo(35)
  })
})

describe('arket flyttet i forhåndsvisningen', () => {
  const r = {
    id: 'r',
    art: 'ramme' as const,
    løyper: ['1'],
    målestokk: 10000,
    ark: { bredde: 297, høyde: 210 },
    punkter: [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
    ],
  }

  it('tar layouten med når arket er dratt, og bare da', () => {
    const ev = arrangement({ objekter: [r] })
    const fra = valg()
    const o = utskriftsoppsett(ev, fra, PAATRYKK)
    const m = arkmidt(o)
    const dratt = valg({ midt: { x: m.x + 20, y: m.y }, lagtVed: m })
    const lagt = layoutForUtskrift(ev, dratt, utskriftsoppsett(ev, dratt, PAATRYKK), PAATRYKK)
    expect(lagt.objekter![0]!.punkter[0]!.x).toBeCloseTo(20)
    // Samme ark for flere løyper: midten er satt, men layouten står.
    const felles = valg({ midt: { x: m.x + 20, y: m.y } })
    const stående = layoutForUtskrift(ev, felles, utskriftsoppsett(ev, felles, PAATRYKK), PAATRYKK)
    expect(stående.objekter![0]!.punkter[0]!.x).toBeCloseTo(0)
    expect(utskriftsoppsett(ev, dratt, PAATRYKK).layoutPasser).toBe(
      utskriftsoppsett(ev, fra, PAATRYKK).layoutPasser,
    )
  })

  it('flytter layouten på arket med layoutFlytt, også fra løypefila', () => {
    const ev = arrangement({ objekter: [r] })
    const o = utskriftsoppsett(ev, valg(), PAATRYKK)
    const m = arkmidt(o)
    // Arket ti millimeter til høyre i kartet, og layouten ti millimeter til
    // venstre på arket: den står der den stod i kartet.
    const alt = valg({ midt: { x: m.x + 10, y: m.y }, lagtVed: m, layoutFlytt: { x: -10, y: 5 } })
    const lagt = layoutForUtskrift(ev, alt, utskriftsoppsett(ev, alt, PAATRYKK), PAATRYKK)
    expect(lagt.objekter![0]!.punkter[0]!.x).toBeCloseTo(0)
    // Fem millimeter ned på arket er fem millimeter sør i kartet.
    expect(lagt.objekter![0]!.punkter[0]!.y).toBeCloseTo(-5)
    expect(layoutFlyttFor(ev, alt)).toEqual({ x: -10, y: 5 })
    // Et ark laget etter innholdet har ingen plass å flytte layouten på.
    expect(layoutFlyttFor(ev, { ...alt, papir: 'utsnitt' })).toBeNull()
    // Null er ingen flytting, og går foran løypefila.
    expect(layoutFlyttFor(ev, { ...alt, layoutFlytt: { x: 0, y: 0 } })).toBeNull()
  })

  it('lar layouten i løypeleggeren stå der den er lagt ut', () => {
    const ev = arrangement({ objekter: [r] })
    const m = arkmidt(utskriftsoppsett(ev, valg(), PAATRYKK))
    const plass = gjeldendeArkplass(ev, '1', PAATRYKK, valg({ midt: { x: m.x + 20, y: m.y }, lagtVed: m }))
    expect(plass?.lagtVed).toBeUndefined()
  })
})

describe('omLøypa med korridor', () => {
  it('legger arket rundt en korridor, også når løypa ikke har poster', async () => {
    const { omLøypa } = await import('./utskriftsvalg')
    const ev = {
      title: 'Korridor',
      mapFile: 'kart.ocd',
      mapScale: 10000,
      controls: [],
      courses: [{ id: '1', name: 'Korridor', controlIds: [] }],
      objekter: [
        {
          id: '9',
          art: 'korridor' as const,
          punkter: [{ x: 0, y: 0 }, { x: 40, y: 0 }],
          bredder: [6, 6],
          løyper: ['1'],
        },
      ],
    } as unknown as Parameters<typeof omLøypa>[0]
    expect(omLøypa(ev, '1')).toEqual({ minX: -3, minY: -3, maxX: 43, maxY: 3 })
    expect(omLøypa({ ...ev, objekter: [] }, '1')).toBeNull()
  })
})

describe('medKartform', () => {
  // Løypa er 100 × 60 mm, og ligger midt på et liggende A4-ark.
  const oppsett = (v: Utskriftsvalg) => utskriftsoppsett(arrangement(), v, PAATRYKK)

  it('lar oppsettet stå når kartet er rett og firkantet', () => {
    const o = oppsett(valg())
    expect(medKartform(arrangement(), valg(), o, undefined, PAATRYKK)).toBe(o)
  })

  it('sier fra når løypa går utenfor sirkelen på et rundt kart', () => {
    const v = valg({ papir: 'a4-liggende' })
    const o = oppsett(v)
    expect(o.løypaPasser).toBe(true)
    // Hjørnene av løypa er 58 mm fra midten: innenfor 100 mm, utenfor 50 mm.
    const stor = medKartform(arrangement(), v, o, { rundt: true }, PAATRYKK)
    expect(stor).toMatchObject({ løypaPasser: true, passer: true, rundt: true })
    const liten = medKartform(arrangement(), v, o, { rundt: true, diameter: 100 }, PAATRYKK)
    expect(liten).toMatchObject({ løypaPasser: false, passer: false, rundt: true })
  })

  it('regner med dreiningen når løypa holdes mot arket', () => {
    // 250 mm bred og 20 mm høy: får plass liggende, men ikke dreid 90°.
    const ev = arrangement({
      controls: [post('s', 'start', 0, 0), post('a', 'normal', 250, 20), post('m', 'finish', 125, 10)],
    })
    const v = valg({ papir: 'a4-liggende' })
    const o = utskriftsoppsett(ev, v, PAATRYKK)
    expect(o.løypaPasser).toBe(true)
    expect(medKartform(ev, v, o, { grader: 90, frø: 'a' }, PAATRYKK).løypaPasser).toBe(false)
    expect(medKartform(ev, v, o, { grader: 180, frø: 'a' }, PAATRYKK).løypaPasser).toBe(true)
    expect(medKartform(ev, v, o, { speilet: true }, PAATRYKK).løypaPasser).toBe(true)
  })
})

describe('arkfordeling', () => {
  it('fyller de felles arkene i rekkefølge uten egne ark', () => {
    expect(arkfordeling([false, false, false], 2)).toEqual([
      { eget: false, sider: [0, 1] },
      { eget: false, sider: [2] },
    ])
  })

  it('gir en løype med eget ark et ark for seg, og lar de andre dele', () => {
    // Kort, lang, kort, kort: de korte deler ark, den lange står alene etter arket den første korte åpnet.
    expect(arkfordeling([false, true, false, false], 2)).toEqual([
      { eget: false, sider: [0, 2] },
      { eget: true, sider: [1] },
      { eget: false, sider: [3] },
    ])
  })

  it('gir bare egne ark når alle har eget ark', () => {
    expect(arkfordeling([true, true], 4)).toEqual([
      { eget: true, sider: [0] },
      { eget: true, sider: [1] },
    ])
  })
})
