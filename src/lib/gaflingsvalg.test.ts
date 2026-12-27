import { describe, expect, it } from 'vitest'
import { alleVarianter } from './gafling'
import { antallForAlleGreinene, greinerIBruk, greinPåStedet, greinsteder, jevntUtvalg, medGrein } from './gaflingsvalg'
import type { Control, Course, EventData, Løypeledd } from './types'

const post = (id: string, kind: Control['kind'] = 'normal'): Control => ({ id, kind, code: id, x: 0, y: 0, descriptions: [] })

/** Så mange gaflinger etter hverandre, hver med `greiner` greiner. */
function gaflet(gaflinger: number, greiner: number): { event: EventData; løype: Course } {
  const controls = [post('s', 'start'), post('m', 'finish')]
  const ledd: Løypeledd[] = [{ id: 's', postId: 's', neste: '0-0' }]
  for (let g = 0; g < gaflinger; g++) {
    controls.push(post(`f${g}`), post(`t${g}`))
    const hoder = Array.from({ length: greiner }, (_, i) => `${g}-${i}`)
    const gafling = { type: 'gafling' as const, sluttLedd: `${g}m`, greiner: hoder }
    hoder.forEach((id) => {
      controls.push(post(`p${id}`))
      ledd.push({ id, postId: `f${g}`, neste: `${id}p`, gafling }, { id: `${id}p`, postId: `p${id}`, neste: `${g}m` })
    })
    ledd.push({ id: `${g}m`, postId: `t${g}`, neste: g < gaflinger - 1 ? `${g + 1}-0` : 'm' })
  }
  ledd.push({ id: 'm', postId: 'm' })
  const løype: Course = { id: '1', name: 'Lang', controlIds: [], lengthM: 0, førsteLedd: 's', ledd }
  return { løype, event: { title: '', mapFile: '', mapScale: 10000, controls, courses: [løype] } }
}

/** En sommerfugl med tre sløyfer fra posten x. */
function sommerfugl(): { event: EventData; løype: Course } {
  const controls = [post('s', 'start'), post('x'), post('a'), post('b'), post('c'), post('m', 'finish')]
  const gafling = { type: 'sløyfe' as const, sluttLedd: 'x0', greiner: ['x0', 'xa', 'xb', 'xc'] }
  const ledd: Løypeledd[] = [
    { id: 's', postId: 's', neste: 'x0' },
    { id: 'x0', postId: 'x', neste: 'm', gafling },
    ...['a', 'b', 'c'].flatMap((p): Løypeledd[] => [
      { id: `x${p}`, postId: 'x', neste: p, gafling },
      { id: p, postId: p, neste: 'x0' },
    ]),
    { id: 'm', postId: 'm' },
  ]
  const løype: Course = { id: '1', name: 'Lang', controlIds: [], lengthM: 0, førsteLedd: 's', ledd }
  return { løype, event: { title: '', mapFile: '', mapScale: 10000, controls, courses: [løype] } }
}

const koder = (e: { event: EventData; løype: Course }) => alleVarianter(e.event, e.løype)

describe('greinsteder', () => {
  it('gir gaflingene i rekkefølge, med bokstavene greinene har i variantkoden', () => {
    const { løype } = gaflet(2, 3)
    expect(greinsteder(løype).map((s) => [s.postId, s.slag, s.greiner.join(''), s.inni])).toEqual([
      ['f0', 'gafling', 'ABC', null],
      ['f1', 'gafling', 'DEF', null],
    ])
  })

  it('gir en sommerfugl som ett sted, der greina er sløyfa som løpes først', () => {
    const e = sommerfugl()
    const [sted, ...andre] = greinsteder(e.løype)
    expect(andre).toEqual([])
    expect(sted).toMatchObject({ postId: 'x', slag: 'sløyfe', greiner: ['A', 'B', 'C'] })
    expect(koder(e).map((v) => v.kode)).toEqual(['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'])
    expect(greinPåStedet({ kode: 'BCA' }, sted!)).toBe('B')
  })
})

describe('medGrein', () => {
  const e = gaflet(3, 2)
  const varianter = koder(e)
  const steder = greinsteder(e.løype)
  const alle = new Set(varianter.map((v) => v.kode))

  it('tar bort variantene som løper greina, og legger de samme tilbake', () => {
    const uten = medGrein(varianter, steder, alle, steder[0]!, 'B', false)
    expect([...uten].sort()).toEqual(['ACE', 'ACF', 'ADE', 'ADF'])
    expect([...greinerIBruk(varianter, steder, uten).get(steder[0]!.ledd)!]).toEqual(['A'])
    expect(medGrein(varianter, steder, uten, steder[0]!, 'B', true)).toEqual(alle)
  })

  it('tar bare med greinene som er i bruk på de andre stedene', () => {
    let v: Set<string> = medGrein(varianter, steder, alle, steder[1]!, 'D', false)
    v = medGrein(varianter, steder, v, steder[0]!, 'B', false)
    expect([...v].sort()).toEqual(['ACE', 'ACF'])
    v = medGrein(varianter, steder, v, steder[0]!, 'B', true)
    expect([...v].sort()).toEqual(['ACE', 'ACF', 'BCE', 'BCF'])
  })

  it('tar med alle med greina når ingenting er valgt', () => {
    expect(medGrein(varianter, steder, new Set(), steder[2]!, 'E', true).size).toBe(4)
  })
})

describe('utvalg', () => {
  it('får med alle greinene på så få varianter som mulig', () => {
    const e = gaflet(5, 3)
    const varianter = koder(e)
    const steder = greinsteder(e.løype)
    expect(varianter).toHaveLength(243)
    expect(antallForAlleGreinene(varianter, steder)).toBe(3)
    expect(new Set([...jevntUtvalg(varianter, steder, 3)].join('')).size).toBe(15)
  })

  it('bruker hver grein like ofte', () => {
    const e = gaflet(4, 3)
    const utvalg = [...jevntUtvalg(koder(e), greinsteder(e.løype), 12)]
    expect(utvalg).toHaveLength(12)
    const brukt = new Map<string, number>()
    for (const b of utvalg.join('')) brukt.set(b, (brukt.get(b) ?? 0) + 1)
    expect([...brukt.values()]).toEqual(Array(12).fill(4))
  })

  it('tar ikke varianter som har nesten alt felles', () => {
    const e = gaflet(6, 2)
    const utvalg = [...jevntUtvalg(koder(e), greinsteder(e.løype), 8)]
    const felles = (a: string, b: string) => [...a].filter((x) => b.includes(x)).length
    // Med åtte av 64 går det an at ingen to deler mer enn halvparten av greinene.
    for (const a of utvalg) for (const b of utvalg) if (a !== b) expect(felles(a, b)).toBeLessThanOrEqual(3)
  })

  it('lar ikke alle begynne med den samme sløyfa i en sommerfugl', () => {
    const e = sommerfugl()
    const steder = greinsteder(e.løype)
    expect(antallForAlleGreinene(koder(e), steder)).toBe(1)
    expect(new Set([...jevntUtvalg(koder(e), steder, 3)].map((k) => k[0])).size).toBe(3)
  })

  it('gir alle når det spørres om flere enn det finnes', () => {
    const e = gaflet(2, 2)
    expect(jevntUtvalg(koder(e), greinsteder(e.løype), 99).size).toBe(4)
  })
})
