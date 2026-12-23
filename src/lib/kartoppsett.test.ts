import { describe, expect, it } from 'vitest'
import {
  arknavn,
  fraKartobjekter,
  lesKartoppsett,
  oppsettFraArrangement,
  skrivKartoppsett,
  tilKartobjekter,
  vindusark,
  type Arkramme,
} from './kartoppsett'
import { lagreMittOppsett, mineOppsett, slettMittOppsett } from './kartoppsettBibliotek'
import { TESTOPPSETT as STANDARDOPPSETT } from '../test/klubbprofil'
import { brukOppsett, objekterFor, startUtkast } from './loypelegging'
import { nøkkelhull } from './layoutverktoy'
import type { EventData, Kartobjekt } from './types'

/** Et A4-ark stående, i 1:10 000 på et 1:15 000-kart: 2/3 kartmm per arkmm. */
const RAMME: Arkramme = { ark: { minX: 100, minY: 0, maxX: 240, maxY: 198 }, tilKartMm: 2 / 3 }

describe('lesKartoppsett', () => {
  it('leser formatnavnet og godtar alias og kodeblokk', () => {
    const gammelt = lesKartoppsett(
      '```json\n{"format":"o-loyper-kartoppsett","versjon":1,"navn":"Test","objekter":[{"art":"postbeskrivelse","punkter":[{"x":5,"y":5}],"rute":6}]}\n```',
    )
    expect(gammelt.navn).toBe('Test')
    expect(gammelt.format).toBe('o-loyper-kartoppsett')
    expect(gammelt.objekter[0]).toEqual({ art: 'beskrivelse', punkter: [{ x: 5, y: 5 }], rute: 6 })

    const nytt = lesKartoppsett(
      '{"format":"o-loyper-kartoppsett","versjon":1,"navn":"Ny","objekter":[{"art":"ramme","punkter":[{"x":0,"y":0},{"x":10,"y":10}]}]}',
    )
    expect(nytt.navn).toBe('Ny')
    expect(nytt.format).toBe('o-loyper-kartoppsett')
  })

  it('godtar en bar liste med objekter', () => {
    const o = lesKartoppsett('[{"art":"ramme","punkter":[{"x":0,"y":0},{"x":10,"y":10}]}]', 'Fil')
    expect(o.navn).toBe('Fil')
    expect(o.objekter).toHaveLength(1)
  })

  it('forklarer hva som er galt', () => {
    expect(() => lesKartoppsett('ikke json')).toThrow('JSON')
    expect(() => lesKartoppsett('{"objekter":[{"art":"sirkel","punkter":[]}]}')).toThrow('ukjent art')
    expect(() =>
      lesKartoppsett('{"objekter":[{"art":"ramme","punkter":[{"x":0,"y":0}]}]}'),
    ).toThrow('minst 2')
    expect(() =>
      lesKartoppsett('{"objekter":[{"art":"ramme","anker":"oppe","punkter":[{"x":0,"y":0},{"x":1,"y":1}]}]}'),
    ).toThrow('ukjent anker')
  })

  it('kan lese alle standardoppsettene etter en rundtur', () => {
    for (const o of STANDARDOPPSETT) {
      expect(lesKartoppsett(skrivKartoppsett(o))).toEqual(o)
    }
  })
})

describe('tilKartobjekter', () => {
  it('plasserer punkter fra ankeret, med y nedover på arket', () => {
    const [ramme] = tilKartobjekter(
      lesKartoppsett(
        JSON.stringify({
          objekter: [
            {
              art: 'ramme',
              punkter: [
                { x: 6, y: 6 },
                { x: -6, y: -6, anker: 'nederst-høyre' },
              ],
            },
          ],
        }),
      ),
      RAMME,
    )
    expect(ramme!.punkter[0]!.x).toBeCloseTo(104)
    expect(ramme!.punkter[0]!.y).toBeCloseTo(194)
    expect(ramme!.punkter[1]!.x).toBeCloseTo(236)
    expect(ramme!.punkter[1]!.y).toBeCloseTo(4)
    expect(ramme!.farge).toBe('purple')
    expect(ramme!.linje).toEqual({ slag: 'single', bredde: 0.35 })
  })

  it('gir postbeskrivelsen rutestørrelsen i kartets millimeter', () => {
    const [b] = tilKartobjekter(
      lesKartoppsett('[{"art":"beskrivelse","punkter":[{"x":0,"y":0}],"rute":6}]'),
      RAMME,
    )
    expect(b!.punkter[1]!.x - b!.punkter[0]!.x).toBeCloseTo(4)
  })

  it('lager et nøkkelhull for et hvitt felt som dekker utenfor', () => {
    const [h] = tilKartobjekter(STANDARDOPPSETT.find((o) => o.navn === 'Sprint')!, RAMME)
    expect(h!.art).toBe('whiteout')
    expect(nøkkelhull(h!.punkter)).not.toBeNull()
  })
})

describe('fraKartobjekter', () => {
  it('forankrer i nærmeste hjørne og gir samme plassering tilbake', () => {
    const objekter: Kartobjekt[] = [
      { id: '1', art: 'tekst', punkter: [{ x: 200, y: 190 }, { x: 230, y: 185 }], tekst: 'Hei', farge: 'black' },
      { id: '2', art: 'beskrivelse', punkter: [{ x: 104, y: 194 }, { x: 108, y: 194 }] },
    ]
    const oppsett = fraKartobjekter(objekter, RAMME, 'Mitt')
    expect(oppsett.objekter[0]!.anker).toBe('øverst-høyre')
    expect(oppsett.objekter[1]!.rute).toBe(6)
    expect(oppsett.objekter[1]!.anker).toBeUndefined()
    const tilbake = tilKartobjekter(oppsett, RAMME)
    expect(tilbake[0]!.punkter[0]!.x).toBeCloseTo(200, 0)
    expect(tilbake[0]!.punkter[1]!.y).toBeCloseTo(185, 0)
    expect(tilbake[1]!.punkter).toEqual([
      { x: expect.closeTo(104, 1), y: expect.closeTo(194, 1) },
      { x: expect.closeTo(108, 1), y: expect.closeTo(194, 1) },
    ])
  })

  it('flytter oppsettet riktig til et større ark', () => {
    const oppsett = fraKartobjekter(
      [{ id: '1', art: 'tekst', punkter: [{ x: 230, y: 10 }, { x: 238, y: 2 }], tekst: 'Logo' }],
      RAMME,
      'Hjørne',
    )
    expect(oppsett.objekter[0]!.anker).toBe('nederst-høyre')
    const større: Arkramme = { ark: { minX: 0, minY: 0, maxX: 400, maxY: 300 }, tilKartMm: 2 / 3 }
    const [t] = tilKartobjekter(oppsett, større)
    expect(t!.punkter[1]!.x).toBeCloseTo(398)
    expect(t!.punkter[1]!.y).toBeCloseTo(2)
  })
})

describe('oppsettFraArrangement', () => {
  const event = {
    title: 'Fra fil',
    mapFile: 'kart.ocd',
    mapScale: 10000,
    controls: [],
    courses: [{ id: 'c1', name: 'A', controlIds: [], lengthM: 0 }],
    objekter: [
      { id: '1', art: 'ramme', punkter: [{ x: 10, y: 10 }, { x: 20, y: 20 }], løyper: ['c1'] },
    ],
    utskrift: { område: { minX: 0, minY: 0, maxX: 210, maxY: 297 }, målestokk: 10000 },
  } satisfies EventData

  it('henter layouten til en løype, og feiler uten layout', () => {
    const o = oppsettFraArrangement(event, 'c1', 'Fra fil')
    expect(o.objekter).toHaveLength(1)
    expect(() => oppsettFraArrangement(event, null, 'x')).toThrow('ingen layout')
  })
})

describe('brukOppsett', () => {
  const event: EventData = {
    title: 'T',
    mapFile: 'k',
    mapScale: 10000,
    controls: [],
    courses: [{ id: 'c1', name: 'A', controlIds: [], lengthM: 0 }],
    objekter: [
      { id: '1', art: 'ramme', punkter: [], løyper: ['c1'] },
      { id: '2', art: 'ramme', punkter: [] },
    ],
  }
  const ny = { art: 'tekst' as const, punkter: [], tekst: 'Ny' }

  it('legger objektene i løypa og erstatter bare det som var løypas eget', () => {
    const u = brukOppsett(startUtkast(event), [ny], 'c1', true)
    const ids = u.event.objekter!.map((o) => o.id)
    expect(ids).toEqual(['2', '3'])
    expect(u.event.objekter![1]!.løyper).toEqual(['c1'])
  })

  it('legger objektene i alle løyper uten å røre resten', () => {
    const u = brukOppsett(startUtkast(event), [ny], null)
    expect(u.event.objekter).toHaveLength(3)
    expect(u.event.objekter![2]!.løyper).toBeUndefined()
  })
})

describe('mine oppsett', () => {
  it('lagrer, erstatter på navn og sletter', () => {
    const data = new Map<string, string>()
    const lager = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
    lagreMittOppsett({ ...STANDARDOPPSETT[0]!, navn: 'A' }, lager)
    lagreMittOppsett({ ...STANDARDOPPSETT[1]!, navn: 'A' }, lager)
    expect(mineOppsett(lager)).toHaveLength(1)
    expect(mineOppsett(lager)[0]!.objekter).toEqual(STANDARDOPPSETT[1]!.objekter)
    expect(slettMittOppsett('A', lager)).toEqual([])
  })
})

describe('HOK-oppsettene', () => {
  it('finnes for A4 og A3, stående og liggende, med riktig ark', () => {
    const hok = STANDARDOPPSETT.filter((o) => o.navn.startsWith('HOK A') && o.ark)
    expect(hok.map((o) => `${o.navn}: ${arknavn(o.ark!)}`)).toEqual([
      'HOK A4 stående: A4 stående',
      'HOK A4 liggende: A4 liggende',
      'HOK A3 stående: A3 stående',
      'HOK A3 liggende: A3 liggende',
    ])
  })

  it('har et oppsett for felt som får plass i et A6-felt', () => {
    const felt = STANDARDOPPSETT.find((o) => o.navn.startsWith('HOK felt'))!
    const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: 105, maxY: 148.5 }, tilKartMm: 1 }
    const objekter = tilKartobjekter(felt, ramme)
    const beskrivelse = objekter.find((o) => o.art === 'beskrivelse')!
    // Åtte ruter à 6 mm, innenfor ramma 4 mm fra kanten.
    expect(beskrivelse.punkter[0]!.x).toBeGreaterThan(4)
    expect(beskrivelse.punkter[0]!.x + 8 * 6).toBeLessThan(105 - 4)
    for (const o of objekter.filter((x) => x.art !== 'whiteout')) {
      for (const p of o.punkter) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThanOrEqual(105)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeLessThanOrEqual(148.5)
      }
    }
  })

  it('holder alt innenfor arket det er laget for', () => {
    for (const o of STANDARDOPPSETT.filter((o) => o.ark)) {
      const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: o.ark!.bredde, maxY: o.ark!.høyde }, tilKartMm: 1 }
      for (const obj of tilKartobjekter(o, ramme).filter((x) => x.art !== 'whiteout')) {
        for (const p of obj.punkter) {
          expect(p.x).toBeGreaterThanOrEqual(0)
          expect(p.x).toBeLessThanOrEqual(o.ark!.bredde)
          expect(p.y).toBeGreaterThanOrEqual(0)
          expect(p.y).toBeLessThanOrEqual(o.ark!.høyde)
        }
      }
    }
  })

  const hok = STANDARDOPPSETT.find((o) => o.navn === 'HOK A4 stående')!

  it('står på samme sted på arket i alle målestokker', () => {
    // A4 stående i 1:10 000 og 1:4 000 på et 1:10 000-kart.
    for (const tilKartMm of [1, 0.4]) {
      const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: 210 * tilKartMm, maxY: 297 * tilKartMm }, tilKartMm }
      const objekter = tilKartobjekter(hok, ramme)
      const logo = objekter.find((o) => o.tekst === 'HOK logo.svg')!
      expect(logo.punkter[0]!.x / tilKartMm).toBeCloseTo(9)
      expect((ramme.ark.maxY - logo.punkter[0]!.y) / tilKartMm).toBeCloseTo(9)
      // Nordpila står i tittelfeltet, innenfor høyre kant av det.
      const pil = objekter.find((o) => o.tekst === 'HOK nordpil.png')!
      expect(Math.max(...pil.punkter.map((p) => p.x)) / tilKartMm).toBeCloseTo(119)
      expect((ramme.ark.maxY - Math.max(...pil.punkter.map((p) => p.y))) / tilKartMm).toBeCloseTo(12.9)
      for (const o of objekter.filter((o) => o.art !== 'whiteout')) {
        for (const p of o.punkter) {
          expect(p.x).toBeGreaterThanOrEqual(0)
          expect(p.x).toBeLessThanOrEqual(ramme.ark.maxX + 1e-9)
          expect(p.y).toBeGreaterThanOrEqual(0)
          expect(p.y).toBeLessThanOrEqual(ramme.ark.maxY + 1e-9)
        }
      }
    }
  })

  it('gjentar ikke løypenavn og lengde, som står i postbeskrivelsen', () => {
    for (const o of STANDARDOPPSETT.filter((o) => o.navn.startsWith('HOK A') && o.ark)) {
      const tekster = o.objekter.map((x) => x.tekst ?? '').join(' ')
      expect(tekster).not.toMatch(/\$\((CourseName|CourseLength|ClassList)\)/)
      expect(tekster).toContain('$(EventTitle)')
      // Målestokken står i kartopplysningene.
      expect(tekster).toContain('$(MapBlock)')
    }
  })

  it('har kartopplysningene og nordpila i tittelfeltet øverst, og ingenting nederst', () => {
    for (const o of STANDARDOPPSETT.filter((o) => o.navn.startsWith('HOK A') && o.ark)) {
      const ramme: Arkramme = { ark: { minX: 0, minY: 0, maxX: o.ark!.bredde, maxY: o.ark!.høyde }, tilKartMm: 1 }
      const objekter = tilKartobjekter(o, ramme)
      // Kartmillimeter har y oppover: feltet er den hvite firkanten i øvre venstre hjørne.
      const felt = objekter.filter((x) => x.art === 'whiteout')[1]!
      const xs = felt.punkter.map((p) => p.x)
      const ys = felt.punkter.map((p) => p.y)
      for (const tekst of ['HOK logo.svg', '$(EventTitle)', '$(MapBlock)', 'HOK nordpil.png']) {
        const obj = objekter.find((x) => x.tekst === tekst)!
        for (const p of obj.punkter) {
          expect(p.x).toBeGreaterThanOrEqual(Math.min(...xs))
          expect(p.x).toBeLessThanOrEqual(Math.max(...xs))
          expect(p.y).toBeGreaterThanOrEqual(Math.min(...ys))
          expect(p.y).toBeLessThanOrEqual(Math.max(...ys))
        }
      }
      // Bare ramma og postbeskrivelsen rekker ned i den nedre halvdelen av arket.
      const nede = objekter.filter(
        (x) => !['whiteout', 'linje', 'beskrivelse'].includes(x.art) && x.punkter.some((p) => p.y < o.ark!.høyde / 2),
      )
      expect(nede).toEqual([])
      expect(objekter.some((x) => x.tekst?.includes('Orienteringsklubb'))).toBe(false)
    }
  })
})

describe('layout i «Alle poster»', () => {
  const event: EventData = {
    title: 'T',
    mapFile: 'k',
    mapScale: 10000,
    controls: [],
    courses: [
      { id: 'c1', name: 'A', controlIds: [], lengthM: 0 },
      { id: 'c2', name: 'B', controlIds: [], lengthM: 0 },
    ],
    objekter: [
      { id: '1', art: 'beskrivelse', punkter: [], løyper: ['c1'] },
      { id: '2', art: 'beskrivelse', punkter: [], løyper: ['c2'] },
      { id: '3', art: 'beskrivelse', punkter: [], løyper: ['0'] },
      { id: '4', art: 'ramme', punkter: [] },
    ],
  }

  it('viser bare det som står overalt eller hører til «Alle poster»', () => {
    expect(objekterFor(event, null).map((o) => o.id)).toEqual(['3', '4'])
    expect(objekterFor(event, 'c1').map((o) => o.id)).toEqual(['1', '4'])
  })

  it('erstatter layouten til «Alle poster» uten å røre løypenes', () => {
    const u = brukOppsett(startUtkast(event), [], null, true)
    expect(u.event.objekter!.map((o) => o.id)).toEqual(['1', '2'])
  })
})

describe('kartvinduer', () => {
  const tekst = JSON.stringify({
    navn: 'To kart',
    vinduer: [
      { punkter: [{ x: 5, y: 30 }, { x: -1, y: -5, anker: 'nederst' }] },
      { punkter: [{ x: 1, y: 30, anker: 'øverst' }, { x: -5, y: -5, anker: 'nederst-høyre' }] },
    ],
    objekter: [
      { art: 'tekst', punkter: [{ x: 5, y: 5 }, { x: 100, y: 12 }], tekst: '$(EventTitle)' },
      { art: 'beskrivelse', vindu: 2, anker: 'øverst-høyre', punkter: [{ x: -60, y: 32 }] },
    ],
  })

  it('leser vinduene og hvilket vindu et objekt hører til', () => {
    const o = lesKartoppsett(tekst)
    expect(o.vinduer).toHaveLength(2)
    expect(o.objekter[1]!.vindu).toBe(2)
    expect(lesKartoppsett(skrivKartoppsett(o))).toEqual(o)
  })

  it('avviser et objekt i et vindu som ikke finnes', () => {
    const feil = JSON.parse(tekst) as { objekter: { vindu?: number }[] }
    feil.objekter[1]!.vindu = 3
    expect(() => lesKartoppsett(JSON.stringify(feil))).toThrow('vindu 3 finnes ikke')
  })

  it('legger vinduene og layouten på arket, med y oppover', () => {
    const v = vindusark(lesKartoppsett(tekst), { bredde: 297, høyde: 210 })
    expect(v.vinduer).toEqual([
      { minX: 5, minY: 5, maxX: 147.5, maxY: 180 },
      { minX: 149.5, minY: 5, maxX: 292, maxY: 180 },
    ])
    expect(v.felles).toHaveLength(1)
    expect(v.perVindu[0]).toHaveLength(0)
    expect(v.perVindu[1]![0]!.art).toBe('beskrivelse')
  })

  it('har et HOK-oppsett for kartbytte som passer på A4 og A3 liggende', () => {
    const hok = STANDARDOPPSETT.find((o) => o.navn.startsWith('HOK kartbytte'))!
    for (const ark of [
      { bredde: 297, høyde: 210 },
      { bredde: 420, høyde: 297 },
    ]) {
      const v = vindusark(hok, ark)
      const [venstre, høyre] = v.vinduer as [(typeof v.vinduer)[0], (typeof v.vinduer)[0]]
      // Side om side, med et skille mellom, innenfor ramma.
      expect(venstre.maxX).toBeLessThan(høyre.minX)
      expect(venstre.minX).toBeGreaterThan(6)
      expect(høyre.maxX).toBeLessThan(ark.bredde - 6)
      // Hver postbeskrivelse står inni sitt vindu, 8 ruter à 6 mm.
      v.perVindu.forEach((objekter, i) => {
        const b = objekter.find((o) => o.art === 'beskrivelse')!
        const w = v.vinduer[i]!
        expect(b.punkter[0]!.x).toBeGreaterThan(w.minX)
        expect(b.punkter[0]!.x + 48).toBeLessThan(w.maxX)
        expect(b.punkter[0]!.y).toBeLessThan(w.maxY)
      })
      // Merket og nordpila står én gang.
      expect(v.felles.filter((o) => o.art === 'bilde')).toHaveLength(2)
    }
  })
})
