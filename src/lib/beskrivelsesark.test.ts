import { describe, expect, it } from 'vitest'
import { beskrivelsesark } from './beskrivelsesark'
import type { Control, Course, EventData } from './types'

const post = (id: string, kind: Control['kind'], code?: string): Control => ({
  id,
  kind,
  x: 0,
  y: 0,
  code,
  descriptions: kind === 'normal' ? [{ box: 'D', ref: '1.3' }] : [],
})

const POSTER = [
  post('s', 'start'),
  ...Array.from({ length: 7 }, (_, i) => post(`p${i}`, 'normal', String(31 + i))),
  post('m', 'finish'),
]
const LØYPE: Course = { id: '1', name: 'A', controlIds: POSTER.map((c) => c.id), lengthM: 3100 }
const EVENT: EventData = {
  title: 'Testløp',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: POSTER,
  courses: [LØYPE],
}

describe('beskrivelsesark', () => {
  it('har to rader hode og én rad per post, åtte ruter bredt', () => {
    const ark = beskrivelsesark(EVENT, LØYPE)
    expect(ark).toMatchObject({ kolonner: 8, rader: 11 })
    expect(ark.svg).toContain('viewBox="-4 -4 808 1108"')
    expect(ark.svg.match(/<rect /g)).toHaveLength(1)
    expect(ark.svg).toContain('>3.1 km<')
  })

  it('deler radene jevnt på spalter ved siden av hverandre', () => {
    const ark = beskrivelsesark(EVENT, LØYPE, 2)
    // Elleve rader: seks i den første spalta, fem i den andre, med en halv rute mellom.
    expect(ark).toMatchObject({ kolonner: 16.5, rader: 6 })
    expect(ark.svg).toContain('<g transform="translate(850 0)">')
    expect(ark.svg).toContain('width="800" height="600"')
    expect(ark.svg).toContain('width="800" height="500"')
    // Hodet står bare i den første.
    expect(ark.svg.match(/>Testløp</g)).toHaveLength(1)
    expect(ark.svg.indexOf('>Testløp<')).toBeLessThan(ark.svg.indexOf('translate(850 0)'))
  })

  it('lager ikke flere spalter enn det er rader til', () => {
    const kort: Course = { ...LØYPE, controlIds: ['s', 'm'] }
    const ark = beskrivelsesark({ ...EVENT, courses: [kort] }, kort, 6)
    expect(ark.rader).toBe(1)
    expect(ark.svg.match(/<rect /g)).toHaveLength(4)
  })

  it('tar med undertittelrad og egne tekstlinjer på riktig plass', () => {
    const medEkstra: Course = {
      ...LØYPE,
      undertittel: 'H21, D21',
      tekstlinjer: [
        { plass: 'topp', tekst: 'Husk kompass' },
        { plass: 'før-post', postId: 'p0', tekst: 'Kryss veien forsiktig' },
        { plass: 'bunn', tekst: 'Maksid 90 min' },
      ],
    }
    const ark = beskrivelsesark({ ...EVENT, courses: [medEkstra] }, medEkstra)
    // 11 grunnrader + 1 undertittel + 3 tekstlinjer = 15 rader
    expect(ark.rader).toBe(15)
    expect(ark.svg).toContain('>H21, D21<')
    expect(ark.svg).toContain('>Husk kompass<')
    expect(ark.svg).toContain('>Kryss veien forsiktig<')
    expect(ark.svg).toContain('>Maksid 90 min<')
    expect(ark.svg.indexOf('>Husk kompass<')).toBeLessThan(ark.svg.indexOf('>Kryss veien forsiktig<'))
    expect(ark.svg.indexOf('>Kryss veien forsiktig<')).toBeLessThan(ark.svg.indexOf('>Maksid 90 min<'))
  })

  it('støtter tekstmodus (12 ruter) og symboler+tekst (17 ruter)', () => {
    const tekst = beskrivelsesark(EVENT, LØYPE, 1, { modus: 'tekst' })
    expect(tekst.kolonner).toBe(12)
    expect(tekst.svg).toContain('>Søkk<')

    const begge = beskrivelsesark(EVENT, LØYPE, 1, { modus: 'begge' })
    expect(begge.kolonner).toBe(17)
    expect(begge.svg).toContain('>Søkk<')
    // Inneholder også IOF-symbolgruppe i venstre del
    expect(begge.svg).toContain('translate(300 0)')
  })
})
