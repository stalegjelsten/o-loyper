import { describe, expect, it } from 'vitest'
import { målestokkTekst, type Paatrykk } from '../kartnorm'
import { TESTOPPSETT as STANDARDOPPSETT } from '../../test/klubbprofil'
import type { Control, EventData, Kartobjekt } from '../types'
import {
  fordelingFor,
  løypetegning,
  medArklayout,
  påSamleark,
  type Kartkilde,
  type Løypetegning,
  type Sidevalg,
} from './loypePdf'
import type { Primitiv, Strek, Tekst } from './tegneliste'
import { arkMedVinduer } from './utskriftsvalg'

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'forstørret' }
const post = (id: string, kind: Control['kind'], x: number, y: number): Control => ({
  id,
  kind,
  x,
  y,
  descriptions: [],
})
const EVENT: EventData = {
  title: 'Klubbtrening',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 'start', 0, 0), post('a', 'normal', 50, 40), post('m', 'finish', 80, 10)],
  courses: [
    { id: '1', name: 'Lang', controlIds: ['s', 'a', 'm'], lengthM: 2000 },
    { id: '2', name: 'Kort', controlIds: ['s', 'm'], lengthM: 900 },
  ],
}
const side = (løypeId: string): Sidevalg => ({ event: EVENT, løypeId, paatrykk: PAATRYKK, lilla: 'over' })
const tekster = (lag: Primitiv[]) =>
  lag.filter((p): p is Tekst => p.t === 'tekst').flatMap((t) => t.linjer)

describe('medArklayout', () => {
  const hok = STANDARDOPPSETT.find((o) => o.navn.startsWith('HOK kartbytte'))!
  const samleark = arkMedVinduer('a4', hok)

  it('legger felles layout én gang og layouten i hvert vindu med sin løype', async () => {
    const a = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [side('1'), side('2')])
    // Felles, og ett lag per vindu, over hele arket i millimeter.
    expect(a[0]!.felt).toHaveLength(3)
    expect(a[0]!.felt[0]!.side).toMatchObject({ x: 0, y: 0, forstørrelse: 1 })
    const [felles, første, andre] = a[0]!.felt.map((f) => [...f.liste.lag.values()].flat())
    expect(tekster(felles!).join(' ')).toContain('Klubbtrening')
    // Etiketten i vinduet har løypa der, uten et skilletegn som henger igjen.
    expect(tekster(første!)).toContain('Lang')
    expect(tekster(andre!)).toContain('Kort')
  })

  it('har ikke løypenavnet i stripa øverst, bare i vinduene', async () => {
    const a = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [side('1'), side('2')])
    const felles = [...a[0]!.felt[0]!.liste.lag.values()].flat()
    expect(tekster(felles).join(' ')).not.toContain('Lang')
  })

  it('tegner ikke oppsettets postbeskrivelse i et vindu der løypa har fått satt ut sin egen', async () => {
    const tellBeskrivelser = (f: { liste: { lag: Map<number, Primitiv[]> } }) =>
      tekster([...f.liste.lag.values()].flat()).filter((t) => t === 'Klubbtrening').length
    const egen: Sidevalg = {
      ...side('1'),
      event: { ...EVENT, objekter: [{ id: 'b', art: 'beskrivelse', løyper: ['1'], punkter: [{ x: 0, y: 0 }] }] },
    }
    const uten = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [side('1'), side('2')])
    const med = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [egen, side('2')])
    expect(tellBeskrivelser(uten[0]!.felt[1]!)).toBe(1)
    expect(tellBeskrivelser(med[0]!.felt[1]!)).toBe(0)
    // Det andre vinduet har fortsatt sin.
    expect(tellBeskrivelser(med[0]!.felt[2]!)).toBe(1)
  })

  it('skriver målestokken ved løypenavnet i vinduene når de har ulik målestokk', async () => {
    const i7500: Sidevalg = { ...side('2'), paatrykk: { ...PAATRYKK, utskriftsmålestokk: 7500 } }
    const navn = (a: Awaited<ReturnType<typeof medArklayout>>, k: number) =>
      tekster([...a[0]!.felt[k]!.liste.lag.values()].flat())
    const lik = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [side('1'), side('2')])
    expect(navn(lik, 1)).toContain('Lang')
    const ulik = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [side('1'), i7500])
    expect(navn(ulik, 1)).toContain(`Lang · ${målestokkTekst(10000)}`)
    expect(navn(ulik, 2)).toContain(`Kort · ${målestokkTekst(7500)}`)
  })

  it('lar et vindu uten løype stå tomt', async () => {
    const a = await medArklayout([{ bredde: 297, høyde: 210, felt: [] }], samleark, [side('1')])
    expect(a[0]!.felt).toHaveLength(2)
  })

  it('legger ikke oppsettet på en løype med eget ark, og fyller vinduene med de andre', async () => {
    const tre = { ...EVENT, courses: [...EVENT.courses, { id: '3', name: 'Mellom', controlIds: ['s', 'a', 'm'], lengthM: 1500 }] }
    const s = (id: string): Sidevalg => ({ ...side(id), event: tre })
    const sider = [s('1'), { ...s('2'), egetArk: true }, s('3')]
    const tomt = () => ({ bredde: 297, høyde: 210, felt: [] })
    const a = await medArklayout([tomt(), tomt()], samleark, sider)
    // Det felles arket har Lang og Mellom i vinduene; arket for Kort er urørt.
    const vinduer = a[0]!.felt.slice(1).map((f) => tekster([...f.liste.lag.values()].flat()))
    expect(vinduer[0]).toContain('Lang')
    expect(vinduer[1]).toContain('Mellom')
    expect(a[1]!.felt).toHaveLength(0)
  })
})

describe('påSamleark', () => {
  const tegning = (bredde: number, høyde: number) =>
    ({ liste: {}, farger: [], side: { bredde, høyde, x: 0, y: 0 } }) as unknown as Løypetegning
  const ark = { bredde: 297, høyde: 210, kolonner: 2, rader: 1 }

  it('setter en løype med eget ark alene på arket den er tegnet for', () => {
    const tegnet = [tegning(148.5, 210), tegning(210, 297), tegning(148.5, 210)]
    const a = påSamleark(tegnet, ark, fordelingFor([{}, { egetArk: true }, {}], ark))
    expect(a.map((x) => [x.bredde, x.høyde, x.felt.length])).toEqual([
      [297, 210, 2],
      [210, 297, 1],
    ])
    // Den andre korte står i det høyre feltet.
    expect(a[0]!.felt[1]!.side.x).toBeCloseTo(148.5)
  })
})

describe('løypetegning: speilvendt kart', () => {
  // Uten kart tegnes bare løypa, og kartkilden brukes ikke.
  const kilde = { t: 'raster', bilde: new ArrayBuffer(0), plassering: {} } as unknown as Kartkilde
  const utsnitt = { minX: -20, minY: -20, maxX: 100, maxY: 60 }
  const bokser = async (speilet: boolean) => {
    const t = await løypetegning(kilde, { ...side('1'), utsnitt, utenKart: true, ...(speilet ? { speilet } : {}) })
    const alle = [...t.liste.lag.values()].flat()
    const xer = alle
      .filter((p): p is Strek => p.t === 'strek')
      .flatMap((s) => s.bane.filter((_, i) => i % 3 === 1))
    return { minX: Math.min(...xer), maxX: Math.max(...xer), tekst: alle.find((p): p is Tekst => p.t === 'tekst')! }
  }

  it('speiler løypa om midten av utsnittet, med postnummeret rett vei', async () => {
    const rett = await bokser(false)
    const speilet = await bokser(true)
    // Midten av utsnittet er x = 40: det som lå lengst vest, ligger lengst øst.
    expect(speilet.maxX).toBeCloseTo(80 - rett.minX, 6)
    expect(speilet.minX).toBeCloseTo(80 - rett.maxX, 6)
    expect(speilet.tekst.x).toBeCloseTo(80 - rett.tekst.x, 6)
    expect(speilet.tekst.vinkel).toBeCloseTo(0)
    expect(speilet.tekst.linjer).toEqual(rett.tekst.linjer)
  })
})

describe('løypetegning: kartet uten løyper (Livelox)', () => {
  const kilde = { t: 'raster', bilde: new ArrayBuffer(0), plassering: {} } as unknown as Kartkilde
  const utsnitt = { minX: -20, minY: -20, maxX: 100, maxY: 60 }
  const tittel: Kartobjekt = {
    id: 't',
    art: 'tekst',
    punkter: [{ x: 0, y: 50 }, { x: 60, y: 45 }],
    tekst: '$(EventTitle) $(CourseName)',
    farge: 'black',
    skrift: { navn: 'Arial', fet: false, kursiv: false, høyde: 3 },
  }
  const beskrivelse: Kartobjekt = { id: 'b', art: 'beskrivelse', punkter: [{ x: 70, y: 50 }, { x: 75, y: 50 }] }
  const event: EventData = { ...EVENT, objekter: [tittel, beskrivelse] }
  const tegn = async (utenLøype: boolean) => {
    const t = await løypetegning(kilde, {
      event,
      løypeId: null,
      paatrykk: PAATRYKK,
      lilla: 'over',
      utsnitt,
      utenKart: true,
      ...(utenLøype ? { utenLøype } : {}),
    })
    return [...t.liste.lag.values()].flat()
  }

  it('tegner layouten, men ikke postene, postbeskrivelsen eller løypenavnet', async () => {
    const med = await tegn(false)
    const uten = await tegn(true)
    expect(tekster(med)).toContain('Klubbtrening Alle poster')
    expect(tekster(uten).map((t) => t.trim())).toEqual(['Klubbtrening'])
    // Postringene og postbeskrivelsen er streker; uten løype er det ingen.
    expect(med.some((p) => p.t === 'strek')).toBe(true)
    expect(uten.some((p) => p.t === 'strek')).toBe(false)
  })
})
