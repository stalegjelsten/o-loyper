import { describe, expect, it } from 'vitest'
import { byggIofXml, iofIder } from './iofXml'
import type { Control, ControlKind, EventData } from './types'

const post = (
  id: string,
  x: number,
  y: number,
  kind: ControlKind = 'normal',
  code: string | undefined = kind === 'normal' ? id : undefined,
): Control => ({ id, kind, code, x, y, descriptions: [] })

/** Start, to poster og mål på rekke, 100 mm fra ende til ende i 1:10 000. */
const løp = (over: Partial<EventData> = {}): EventData => ({
  title: 'Sommercup',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [
    post('s', 0, 50, 'start'),
    post('31', 30, 50),
    post('32', 30, 10),
    post('m', 100, 10, 'finish'),
  ],
  courses: [
    {
      id: 'a',
      name: 'A-løypa',
      controlIds: ['s', '31', '32', 'm'],
      lengthM: 1400,
      climbM: 45,
      klasser: ['H21', 'D21'],
    },
  ],
  ...over,
})

const META = {
  navn: 'Sommercup 4',
  dato: '2026-07-29',
  laget: '2026-07-01T10:00:00.000Z',
}

/** Leser fila slik en mottaker ville gjort, så testene ikke henger på innrykk. */
const les = (tekst: string) => {
  const dok = new DOMParser().parseFromString(tekst, 'application/xml')
  expect(dok.querySelector('parsererror')).toBeNull()
  return dok
}

const tekster = (rot: ParentNode, velger: string) =>
  [...rot.querySelectorAll(velger)].map((e) => e.textContent)

describe('IOF XML', () => {
  it('er et CourseData-dokument i versjon 3.0, med arrangementet først', () => {
    const dok = les(byggIofXml(løp(), META))
    const rot = dok.documentElement

    expect(rot.localName).toBe('CourseData')
    expect(rot.namespaceURI).toBe('http://www.orienteering.org/datastandard/3.0')
    expect(rot.getAttribute('iofVersion')).toBe('3.0')
    expect(rot.getAttribute('createTime')).toBe(META.laget)
    expect(tekster(dok, 'Event > Name')).toEqual(['Sommercup 4'])
    expect(tekster(dok, 'Event > StartTime > Date')).toEqual(['2026-07-29'])
  })

  it('gir postene koden som id, og S1 og F1 til start og mål uten kode', () => {
    const dok = les(byggIofXml(løp(), META))

    expect(tekster(dok, 'RaceCourseData > Control > Id')).toEqual([
      'S1',
      '31',
      '32',
      'F1',
    ])
    expect(
      [...dok.querySelectorAll('RaceCourseData > Control')].map((e) =>
        e.getAttribute('type'),
      ),
    ).toEqual(['Start', 'Control', 'Control', 'Finish'])
  })

  it('gir posisjonene i kartets millimeter med y oppover, mot skjemaet, men som Condes, OCAD og Purple Pen', () => {
    const dok = les(byggIofXml(løp(), META))
    const punkt = (id: string) => {
      const p = [...dok.querySelectorAll('RaceCourseData > Control')]
        .find((e) => e.querySelector('Id')?.textContent === id)!
        .querySelector('MapPosition')!
      return [p.getAttribute('x'), p.getAttribute('y'), p.getAttribute('unit')]
    }

    // Skjemaet sier nedover, men da legger Livelox løypetrykket feil, siden
    // løypa blir speilvendt. Se `kartpunkt` i iofXml.ts før dette endres.
    expect(punkt('S1')).toEqual(['0', '50', 'mm'])
    expect(punkt('32')).toEqual(['30', '10', 'mm'])

    const hjørne = (navn: string) => {
      const h = dok.querySelector(`Map > ${navn}`)!
      return [h.getAttribute('x'), h.getAttribute('y')]
    }
    expect(hjørne('MapPositionTopLeft')).toEqual(['0', '50'])
    expect(hjørne('MapPositionBottomRight')).toEqual(['100', '10'])
    expect(tekster(dok, 'Map > Scale')).toEqual(['10000'])
  })

  it('gir postene GPS-posisjon foran kartposisjonen når georefereringen er med', () => {
    const uten = les(byggIofXml(løp(), META))
    expect(uten.querySelector('Position')).toBeNull()

    const dok = les(
      byggIofXml(løp(), {
        ...META,
        tilWgs84: (x, y) => ({ lat: 60 + y / 1e6, lon: 10 + x / 3e6 }),
      }),
    )
    const kontroller = [...dok.querySelectorAll('RaceCourseData > Control')]
    expect(kontroller.length).toBeGreaterThan(0)
    for (const k of kontroller) {
      const barn = [...k.children].map((e) => e.localName)
      expect(barn.slice(0, 3)).toEqual(['Id', 'Position', 'MapPosition'])
    }
    // Posten 32 står 30 mm til høyre for starten, så den ligger øst for den.
    const pos = (id: string) =>
      kontroller.find((e) => e.querySelector('Id')?.textContent === id)!.querySelector('Position')!
    const start = pos('S1')
    expect(Number(pos('32').getAttribute('lng'))).toBeGreaterThan(Number(start.getAttribute('lng')))
    expect(Number(start.getAttribute('lat'))).toBeGreaterThan(60)
    // Sju desimaler holder, om lag én centimeter.
    expect(start.getAttribute('lat')!.split('.')[1]?.length ?? 0).toBeLessThanOrEqual(7)
  })

  it('skriver løypa i rekkefølge, med lengde, stigning og strekklengder', () => {
    const dok = les(byggIofXml(løp(), META))
    const løype = dok.querySelector('Course')!

    expect(tekster(løype, 'Name')).toEqual(['A-løypa'])
    expect(tekster(løype, 'Length')).toEqual(['1400'])
    expect(tekster(løype, 'Climb')).toEqual(['45'])
    expect(tekster(løype, 'CourseControl > Control')).toEqual([
      'S1',
      '31',
      '32',
      'F1',
    ])
    // 30, 40 og 70 mm i 1:10 000. Starten har ikke noe strekk inn til seg.
    expect(tekster(løype, 'CourseControl > LegLength')).toEqual([
      '300',
      '400',
      '700',
    ])
  })

  it('måler strekket om knekkene, slik løypelengden er målt', () => {
    const dok = les(
      byggIofXml(
        løp({
          legs: [
            { fromId: '31', toId: '32', bends: [{ x: 60, y: 50 }], merking: 'ingen' },
          ],
        }),
        META,
      ),
    )
    // 30 mm bort til knekken og 50 mm skrått tilbake, mot 40 mm rett fram.
    expect(tekster(dok, 'CourseControl > LegLength')[1]).toBe('800')
  })

  it('utelater kartbyttet, men lar strekket beholde lengden gjennom det', () => {
    const event = løp()
    event.controls.splice(2, 0, post('bytte', 30, 30, 'map-exchange'))
    event.courses[0].controlIds = ['s', '31', 'bytte', '32', 'm']

    const dok = les(byggIofXml(event, META))
    expect(tekster(dok, 'RaceCourseData > Control > Id')).not.toContain('bytte')
    expect(tekster(dok, 'CourseControl > Control')).toEqual([
      'S1',
      '31',
      '32',
      'F1',
    ])
    expect(tekster(dok, 'CourseControl > LegLength')[1]).toBe('400')
  })

  it('knytter klassene til løypa, etter løypene', () => {
    const dok = les(byggIofXml(løp(), META))
    const tildelinger = [...dok.querySelectorAll('ClassCourseAssignment')]

    expect(tildelinger.map((t) => tekster(t, 'ClassName, CourseName'))).toEqual([
      ['H21', 'A-løypa'],
      ['D21', 'A-løypa'],
    ])
    // Skjemaet krever rekkefølgen, og en mottaker som validerer avviser ellers.
    expect(
      dok.querySelector('Course')!.compareDocumentPosition(tildelinger[0]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('utelater en løype uten poster, som skjemaet ikke godtar', () => {
    const event = løp()
    event.courses.push({
      id: 'tom',
      name: 'Tom',
      controlIds: [],
      lengthM: 0,
      klasser: ['N-åpen'],
    })

    const dok = les(byggIofXml(event, META))
    expect(tekster(dok, 'Course > Name')).toEqual(['A-løypa'])
    expect(tekster(dok, 'ClassCourseAssignment > ClassName')).not.toContain(
      'N-åpen',
    )
  })

  it('siterer tegn som ellers ville brutt dokumentet', () => {
    const event = løp()
    event.courses[0].name = 'H 17-20 & D <21>'
    const dok = les(byggIofXml(event, { navn: 'O-løp "Høst" & vår' }))

    expect(tekster(dok, 'Event > Name')).toEqual(['O-løp "Høst" & vår'])
    expect(tekster(dok, 'Course > Name')).toEqual(['H 17-20 & D <21>'])
    expect(dok.querySelector('Event > StartTime')).toBeNull()
  })

  it('gir samme fil hver gang for samme løype', () => {
    expect(byggIofXml(løp(), META)).toBe(byggIofXml(løp(), META))
  })

  it('tåler et arrangement uten poster', () => {
    const dok = les(byggIofXml(løp({ controls: [], courses: [] }), META))
    expect(dok.querySelector('Map')).toBeNull()
    expect(dok.querySelector('RaceCourseData')).not.toBeNull()
  })
})

describe('id-ene i fila', () => {
  it('nummererer hver rolle for seg, og lar koden vinne der den finnes', () => {
    const ider = iofIder([
      post('a', 0, 0, 'start'),
      post('b', 0, 0, 'start', 'S9'),
      post('c', 0, 0, 'start'),
      post('d', 0, 0, 'crossing-point'),
      post('e', 0, 0, 'map-issue'),
    ])
    expect([...ider]).toEqual([
      ['a', 'S1'],
      ['b', 'S9'],
      ['c', 'S2'],
      ['d', 'X1'],
    ])
  })
})
