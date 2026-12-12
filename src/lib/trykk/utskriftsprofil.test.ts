import { describe, expect, it } from 'vitest'
import type { Paatrykk } from '../kartnorm'
import type { Control, Course, EventData } from '../types'
import {
  aktivProfil,
  ledigNavn,
  medNyProfil,
  profilark,
  sammeInnhold,
  sammePåtrykk,
  sammeUtskrift,
  valgFraProfil,
  type Profilinnhold,
} from './utskriftsprofil'
import { arkmidt, plassertUtskrift, standardvalg, utskriftsoppsett, type Utskriftsvalg } from './utskriftsvalg'

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret' }

const post = (id: string, kind: Control['kind'], x: number, y: number): Control => ({
  id,
  kind,
  x,
  y,
  descriptions: [],
})
const LØYPE: Course = { id: '1', name: 'A', controlIds: ['s', 'a', 'm'], lengthM: 2000 }
const arrangement = (løype: Partial<Course> = {}): EventData => ({
  title: 'Testløp',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 'start', 0, 0), post('a', 'normal', 100, 60), post('m', 'finish', 50, 20)],
  courses: [{ ...LØYPE, ...løype }],
})
const valg = (over: Partial<Utskriftsvalg> = {}): Utskriftsvalg => ({
  løypeId: '1',
  målestokk: 10000,
  papir: 'a4-liggende',
  lilla: 'under',
  ...over,
})
const innhold = (over: Partial<Profilinnhold> = {}): Profilinnhold => ({
  løyper: {},
  lilla: 'under',
  strek: null,
  grupper: [],
  samle: null,
  ...over,
})

describe('profilark', () => {
  it('husker målestokken, arket og trykket, men ikke feltet på et felles ark', () => {
    const trykk = { lilla: 'over' as const, strek: 1.1, grupper: ['kurver' as never] }
    const ark = profilark(
      arrangement(),
      valg({ målestokk: 7500, papir: 'a3-liggende', trykk, felt: { bredde: 148, høyde: 210 } }),
      PAATRYKK,
    )
    expect(ark).toEqual({ målestokk: 7500, papir: 'a3-liggende', trykk })
  })

  it('tar med arket fra løypefila som det står, så oppsettet ikke følger fila', () => {
    const utskrift = plassertUtskrift({ x: 40, y: 25 }, { bredde: 297, høyde: 210 }, 10000, PAATRYKK)
    const event = arrangement({ utskrift })
    const ark = profilark(event, valg({ målestokk: 7500, papir: 'fil' }), PAATRYKK)
    expect(ark.papir).toBe('fil')
    expect(ark.ark).toEqual({ bredde: 297, høyde: 210 })
    expect(ark.midt).toEqual({ x: 40, y: 25 })
    expect(ark.målestokk).toBe(7500)
  })

  it('husker midten når et annet ark står over utsnittet i fila', () => {
    const utskrift = plassertUtskrift({ x: 40, y: 25 }, { bredde: 297, høyde: 210 }, 10000, PAATRYKK)
    const ark = profilark(arrangement({ utskrift }), valg({ papir: 'a3-stående' }), PAATRYKK)
    expect(ark.midt).toEqual({ x: 40, y: 25 })
    expect(ark.ark).toBeUndefined()
  })

  it('lar et ark uten plassering stå midt på løypa', () => {
    expect(profilark(arrangement(), valg(), PAATRYKK)).toEqual({ målestokk: 10000, papir: 'a4-liggende' })
  })
})

describe('valgFraProfil', () => {
  it('skriver arket tilbake i løypefila og gir det samme arket igjen', () => {
    const event = arrangement({
      utskrift: plassertUtskrift({ x: 40, y: 25 }, { bredde: 420, høyde: 297 }, 7500, PAATRYKK),
    })
    const fanget = profilark(event, valg({ målestokk: 7500, papir: 'fil' }), PAATRYKK)

    // Et annet oppsett har i mellomtiden lagt et A4 i 1:10 000 i fila.
    const annet = arrangement({
      utskrift: plassertUtskrift({ x: 60, y: 30 }, { bredde: 297, høyde: 210 }, 10000, PAATRYKK),
    })
    const r = valgFraProfil(annet, { løypeId: '1' }, fanget, 'under', PAATRYKK, true)
    expect(r.valg).toMatchObject({ løypeId: '1', målestokk: 7500, papir: 'fil' })
    expect(r.valg.midt).toBeUndefined()
    const tilbake = arrangement({ utskrift: r.utskrift })
    const o = utskriftsoppsett(tilbake, r.valg, PAATRYKK)
    expect(o.papir).toEqual({ bredde: 420, høyde: 297 })
    expect(arkmidt(o).x).toBeCloseTo(40)
    expect(arkmidt(o).y).toBeCloseTo(25)
    expect(sammeUtskrift(event.courses[0]!.utskrift, r.utskrift)).toBe(true)
    expect(sammeUtskrift(annet.courses[0]!.utskrift, r.utskrift)).toBe(false)
  })

  it('gir et vanlig ark med samme midte når fila ikke kan skrives', () => {
    const r = valgFraProfil(
      arrangement(),
      { løypeId: '1' },
      { målestokk: 7500, papir: 'fil', ark: { bredde: 297, høyde: 420 }, midt: { x: 40, y: 25 } },
      'under',
      PAATRYKK,
      false,
    )
    expect(r.utskrift).toBeUndefined()
    expect(r.valg).toMatchObject({ papir: 'a3-stående', midt: { x: 40, y: 25 }, målestokk: 7500 })
  })

  it('holder et ark uten plassering midt over løypa, også når fila har fått et utsnitt', () => {
    const fanget = profilark(arrangement(), valg({ papir: 'a3-liggende', målestokk: 7500 }), PAATRYKK)
    const uten = utskriftsoppsett(arrangement(), valg({ papir: 'a3-liggende', målestokk: 7500 }), PAATRYKK)
    const medUtsnitt = arrangement({
      utskrift: plassertUtskrift({ x: 90, y: 70 }, { bredde: 297, høyde: 210 }, 10000, PAATRYKK),
    })
    const r = valgFraProfil(medUtsnitt, { løypeId: '1' }, fanget, 'under', PAATRYKK, true)
    expect(r.utskrift).toBeUndefined()
    const o = utskriftsoppsett(medUtsnitt, r.valg, PAATRYKK)
    expect(arkmidt(o).x).toBeCloseTo(arkmidt(uten).x)
    expect(arkmidt(o).y).toBeCloseTo(arkmidt(uten).y)
  })

  it('tar med variant, del og løypas eget trykk', () => {
    const trykk = { lilla: 'over' as const, strek: 1, grupper: [] }
    const r = valgFraProfil(
      arrangement(),
      { løypeId: '1', variant: 'AB', del: 1 },
      { målestokk: 10000, papir: 'a4-stående', trykk },
      'under',
      PAATRYKK,
      true,
    )
    expect(r.valg).toMatchObject({ variant: 'AB', del: 1, lilla: 'over', trykk, papir: 'a4-stående' })
  })

  it('går rundt: valgene et fanget ark gir, fanges likt igjen', () => {
    const event = arrangement()
    const v = valg({ målestokk: 7500, papir: 'a3-liggende', midt: { x: 10, y: 20 }, lagtVed: { x: 50, y: 30 } })
    const fanget = profilark(event, v, PAATRYKK)
    const r = valgFraProfil(event, { løypeId: '1' }, fanget, 'under', PAATRYKK, true)
    expect(profilark(event, r.valg, PAATRYKK)).toEqual(fanget)
  })
})

describe('kartpåtrykket i et oppsett', () => {
  it('er likt uansett rekkefølgen på feltene, og løyper uten noe eget teller ikke', () => {
    const a = { felles: { modus: 'forstørret' as const, strekluft: 0.2 }, perLøype: { '1': {} } }
    const b = { felles: { strekluft: 0.2, modus: 'forstørret' as const } }
    expect(sammePåtrykk(a, b)).toBe(true)
    expect(sammePåtrykk(a, { felles: { modus: 'kart' as const, strekluft: 0.2 } })).toBe(false)
    expect(sammePåtrykk(b, { ...b, perLøype: { '1': { modus: 'kart' as const } } })).toBe(false)
    expect(sammePåtrykk(undefined, undefined)).toBe(true)
    expect(sammePåtrykk(undefined, b)).toBe(false)
  })

  it('skiller to oppsett som bare har ulikt påtrykk', () => {
    const med = innhold({ paatrykk: { felles: { modus: 'forstørret' } } })
    expect(sammeInnhold(med, innhold({ paatrykk: { felles: { modus: 'forstørret' } } }))).toBe(true)
    expect(sammeInnhold(med, innhold({ paatrykk: { felles: { modus: 'kart' } } }))).toBe(false)
    expect(sammeInnhold(med, innhold())).toBe(false)
  })

  it('skiller på kartfilteret, men ikke på et tomt', () => {
    const kurve = innhold({ filter: { skjul: ['stier', 'vegetasjon'] } })
    expect(sammeInnhold(kurve, innhold({ filter: { skjul: ['vegetasjon', 'stier'] } }))).toBe(true)
    expect(sammeInnhold(kurve, innhold())).toBe(false)
    expect(sammeInnhold(innhold({ filter: { skjul: [] } }), innhold())).toBe(true)
  })
})

describe('lista over oppsett', () => {
  it('legger til et nytt oppsett og tar det i bruk, med et ledig navn', () => {
    const en = medNyProfil({ liste: [] }, '1:7 500', innhold())
    const to = medNyProfil(en, '1:7 500', innhold({ strek: 1.1 }))
    expect(to.liste.map((p) => p.navn)).toEqual(['1:7 500', '1:7 500 (2)'])
    expect(aktivProfil(to)?.strek).toBe(1.1)
    expect(aktivProfil({ liste: to.liste })).toBeNull()
    expect(ledigNavn('1:7 500', to.liste, to.liste[0]!.id)).toBe('1:7 500')
    expect(ledigNavn('  ', [])).toBe('Oppsett')
  })

  it('ser at to oppsett er like uansett rekkefølgen på nøkler og grupper', () => {
    const event = arrangement()
    const a = innhold({
      løyper: { '1': profilark(event, standardvalg(event, '1', PAATRYKK), PAATRYKK), '': { målestokk: 10000, papir: 'utsnitt' } },
      grupper: ['a' as never, 'b' as never],
    })
    const b = innhold({
      løyper: { '': { papir: 'utsnitt', målestokk: 10000 }, '1': a.løyper['1']! },
      grupper: ['b' as never, 'a' as never],
    })
    expect(sammeInnhold(a, b)).toBe(true)
    expect(sammeInnhold(a, { ...b, strek: 1 })).toBe(false)
    expect(sammeInnhold(a, { ...b, løyper: { ...b.løyper, '1': { ...b.løyper['1']!, målestokk: 7500 } } })).toBe(false)
  })
})
