import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readCourseFile } from './courseFile'
import { kanLagresIOcad } from './ocadKonvertering'
import { erOcad9Oppsett, parseOcadCourses, type OcadFileLike, type ParameterString } from './ocadCourse'
import { lesOcadFil } from './ocadLes'
import type { EventData } from './types'

/**
 * Løypefiler fra OCAD 9: koden og beskrivelsen står i strenger som peker på
 * objektene, ikke på objektene selv. Se docs/ocad9-loypefil.md.
 */

const ps = (obj: number, first: string, pairs: [string, string][]): ParameterString => ({
  _first: first,
  _pairs: pairs.map(([code, value]) => ({ code, value })),
  _obj: obj,
})

/** Et objekt på plass `i` i indeksen, med koordinater i mm. */
const objekt = (i: number, sym: number, ...punkter: [number, number][]) => ({
  sym: sym * 1000,
  coordinates: punkter.map(([x, y]) => [x * 100, y * 100]),
  objIndex: { _index: i },
})

const SYMBOLER = [
  { symNum: 701000, csMode: 1, csObjType: 0, type: 1, description: 'Start' },
  { symNum: 702000, csMode: 1, csObjType: 1, type: 1, description: 'Control point' },
  { symNum: 703000, csMode: 0, csObjType: 5, type: 4, description: 'Course: Control number' },
  { symNum: 704000, csMode: 0, csObjType: 0, type: 2, description: 'Connection line' },
  { symNum: 705000, csMode: 1, csObjType: 3, type: 2, description: 'Marked route' },
  { symNum: 706000, csMode: 1, csObjType: 2, type: 1, description: 'Finish' },
]

function fil(over: Partial<OcadFileLike> = {}): OcadFileLike {
  return {
    objects: [
      objekt(0, 701, [0, 0]),
      objekt(1, 702, [10, 0]),
      objekt(2, 702, [10, 10]),
      objekt(3, 706, [0, 10]),
      // «Alle poster»: en kopi av posten uten egen kode.
      objekt(4, 702, [10, 0]),
    ],
    symbols: SYMBOLER,
    parameterStrings: {
      '1': [
        ps(1, 'S1', [['Y', 's']]),
        ps(2, '31', [['Y', 'c'], ['d', '1.10']]),
        ps(3, '32', [['Y', 'c']]),
        ps(4, 'F1', [['Y', 'f']]),
      ],
      '2': [ps(0, 'A', [['s', 'S1'], ['c', '31'], ['c', '32'], ['f', 'F1']])],
      '7': [ps(5, '<All>', [['o', '31']])],
    },
    getCrs: () => ({ easting: 0, northing: 0, scale: 10000, code: null, name: null }),
    ...over,
  }
}

describe('løypefiler fra OCAD 9', () => {
  it('kjenner igjen oppsettet', () => {
    expect(erOcad9Oppsett(fil())).toBe(true)
    expect(erOcad9Oppsett(fil({ parameterStrings: {} }))).toBe(false)
  })

  it('leser postene og løypa fra strengene som peker på objektene', () => {
    const event = parseOcadCourses(fil())
    expect(event.controls.map((c) => [c.kind, c.code ?? null, c.x, c.y])).toEqual([
      ['start', null, 0, 0],
      ['normal', '31', 10, 0],
      ['normal', '32', 10, 10],
      ['finish', null, 0, 10],
    ])
    expect(event.courses).toHaveLength(1)
    expect(event.courses[0]!.controlIds).toHaveLength(4)
  })

  it('leser beskrivelsen etter 2004-normen, som OCAD 9 bruker', () => {
    const event = parseOcadCourses(fil())
    expect(event.controls[1]!.descriptions).toEqual([{ box: 'D', ref: '1.10' }])
  })

  it('leser knekk fra forbindelseslinja i løypevisningen', () => {
    const f = fil()
    f.objects.push(objekt(5, 704, [1, 0], [5, 3], [9, 0]))
    f.parameterStrings['7'] = [ps(6, 'A', [['f', 'S1'], ['t', '31']])]
    const leg = parseOcadCourses(f).legs!.find((l) => l.toId.endsWith('31'))!
    expect(leg.bends).toEqual([{ x: 5, y: 3 }])
    expect(leg.courseId).toBe('A')
  })

  it('gjør et strekk delt i to linjer om til ett strekk med et klipp', () => {
    const f = fil()
    f.objects.push(objekt(5, 704, [11, 0], [11, 4]), objekt(6, 704, [11, 6], [11, 9]))
    f.objects[1] = objekt(1, 702, [11, 0])
    f.objects[2] = objekt(2, 702, [11, 10])
    f.parameterStrings['7'] = [
      ps(6, 'A', [['f', '31'], ['t', '32']]),
      ps(7, 'A', [['f', '31'], ['t', '32']]),
    ]
    const legs = parseOcadCourses(f).legs!.filter((l) => l.fromId.endsWith('31'))
    expect(legs).toHaveLength(1)
    expect(legs[0]!.bends).toEqual([])
    expect(legs[0]!.klipp).toEqual([{ fra: 4, lengde: 2 }])
  })

  it('leser klipp i ringen fra de ekstra koordinatene på posten', () => {
    const f = fil()
    // x og y er hele tall: der klippet begynner og slutter, i tideler av grader.
    const klipp = Object.assign([716 >> 8, 1031 >> 8], { xFlags: 716 & 0xff, yFlags: 1031 & 0xff })
    const øst = Object.assign([-158 >> 8, 101 >> 8], { xFlags: -158 & 0xff, yFlags: 101 & 0xff })
    f.objects[1] = { ...objekt(1, 702, [10, 0]), coordinates: [[1000, 0], klipp, øst] }
    const post = parseOcadCourses(f).controls[1]!
    expect(post.ringklipp).toEqual([
      { fra: 71.6, til: 103.1 },
      { fra: 344.2, til: 370.1 },
    ])
  })

  it('lagres i OCAD-fila så lenge skriveren tar det, ellers ikke', () => {
    const før = { ...parseOcadCourses(fil()), ocadVersjon: 9 } as EventData
    const flyttet = { ...før, controls: før.controls.map((c) => ({ ...c, x: c.x + 1 })) }
    expect(kanLagresIOcad(før, flyttet)).toBe(true)
    const kartbytte = {
      ...før,
      controls: [...før.controls, { id: 'k', kind: 'map-exchange' as const, x: 0, y: 0, descriptions: [] }],
    }
    expect(kanLagresIOcad(før, kartbytte)).toBe(false)
  })
})

/** Prøvefilene fra OCAD 9 (se docs/ocad9-loypefil.md). Settes med OCAD_PROVEFILER=mappe. */
const MAPPE = process.env.OCAD_PROVEFILER ?? '.'

async function les(navn: string) {
  const bytes = readFileSync(`${MAPPE}/${navn}`)
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  return parseOcadCourses((await lesOcadFil(buffer as ArrayBuffer)) as unknown as OcadFileLike)
}

const kode = (event: EventData, id: string) => event.controls.find((c) => c.id === id)?.code ?? id

describe.skipIf(!existsSync(`${MAPPE}/00-grunnlag.ocd`))('prøvefilene fra OCAD 9', () => {
  const løype = (event: EventData) =>
    event.courses.map((c) => `${c.id}: ${c.controlIds.map((id) => kode(event, id)).join(' ')}`)

  it('grunnfila', async () => {
    const event = await les('00-grunnlag.ocd')
    expect(løype(event)).toEqual(['A: ocad:S1 31 32 33 ocad:F1'])
    expect(event.courses[0]!.lengthM).toBeGreaterThan(0)
  })

  it('ny post, slettet post, ny rekkefølge og ny løype', async () => {
    expect(løype(await les('1.ocd'))).toEqual(['A: ocad:S1 31 32 34 33 ocad:F1'])
    expect((await les('2.ocd')).controls.map((c) => c.code).filter(Boolean)).toContain('34')
    expect((await les('3.ocd')).controls.map((c) => c.code)).not.toContain('32')
    expect(løype(await les('4.ocd'))).toEqual(['A: ocad:S1 31 33 32 ocad:F1'])
    expect(løype(await les('5.ocd'))).toEqual([
      'A: ocad:S1 31 32 33 ocad:F1',
      'B: ocad:S1 31 33 ocad:F1',
    ])
  })

  it('klassen gir løypa navn', async () => {
    expect((await les('7.ocd')).courses[0]!.name).toBe('H21')
  })

  it('knekk', async () => {
    const leg = (await les('10.ocd')).legs!.find((l) => l.toId === 'ocad:31')!
    expect(leg.bends).toHaveLength(1)
  })

  it('merket løype', async () => {
    const leg = (await les('11.ocd')).legs!.find((l) => l.merking !== 'ingen')!
    expect([leg.fromId, leg.toId]).toEqual(['ocad:32', 'ocad:33'])
  })

  it('klipp i strekket', async () => {
    const leg = (await les('13.ocd')).legs!.find((l) => l.fromId === 'ocad:31')!
    expect(leg.klipp).toHaveLength(1)
    expect(leg.bends).toEqual([])
  })

  it('klipp i ringen', async () => {
    const post = (n: string) => les(n).then((e) => e.controls.find((c) => c.code === '31')!)
    expect((await post('00-grunnlag.ocd')).ringklipp).toBeUndefined()
    const [nord] = (await post('24.ocd')).ringklipp!
    expect((nord!.fra + nord!.til) / 2).toBeCloseTo(87.35, 1)
    const [øst] = (await post('25.ocd')).ringklipp!
    expect(((øst!.fra + øst!.til) / 2) % 360).toBeCloseTo(357.15, 1)
    const [vest] = (await post('23.ocd')).ringklipp!
    expect((vest!.fra + vest!.til) / 2).toBeCloseTo(180.15, 1)
  })

  it('postnummer flyttet for hånd', async () => {
    expect((await les('10.ocd')).courses[0]!.nummerplass).toBeUndefined()
    const plass = (await les('20.ocd')).courses[0]!.nummerplass!
    expect(Object.keys(plass)).toEqual(['ocad:31'])
    expect(plass['ocad:31']!.x).toBeCloseTo(8.54, 1)
    expect(plass['ocad:31']!.y).toBeCloseTo(6.99, 1)
  })

  it('påtrykk', async () => {
    expect((await les('30.ocd')).symboler?.map((s) => s.art)).toEqual(['forbudt-område'])
    expect((await les('32.ocd')).symboler).toHaveLength(1)
  })

  it('den ekte løypefila', async () => {
    const event = await les('Kvaase 11.03.2026.ocd')
    expect(event.courses).toHaveLength(1)
    expect(event.courses[0]!.controlIds.length).toBe(20)
    expect(event.controls.find((c) => c.code === '38')!.descriptions.length).toBe(2)
  })

  it('readCourseFile tar imot fila og merker versjonen', async () => {
    const bytes = readFileSync(`${MAPPE}/00-grunnlag.ocd`)
    const { event } = await readCourseFile(new File([bytes], '00-grunnlag.ocd'))
    expect(event.ocadVersjon).toBe(9)
    expect(event.controls).toHaveLength(5)
  })
})
