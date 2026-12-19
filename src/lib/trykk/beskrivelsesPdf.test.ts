import { inflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { beregnBeskrivelsesSider, beskrivelsesPdf } from './beskrivelsesPdf'
import type { Control, Course, EventData } from '../types'

const post = (id: string, kind: Control['kind'], code?: string): Control => ({
  id,
  kind,
  x: 0,
  y: 0,
  code,
  descriptions: kind === 'normal' ? [{ box: 'D', ref: '1.3' }] : [],
})

function lagEvent(antallPoster: number): EventData {
  const poster = [
    post('s', 'start'),
    ...Array.from({ length: antallPoster }, (_, i) => post(`p${i}`, 'normal', String(31 + i))),
    post('m', 'finish'),
  ]
  const løype: Course = {
    id: '1',
    name: 'A-lang',
    undertittel: 'H21',
    controlIds: poster.map((p) => p.id),
    lengthM: 5400,
    climbM: 180,
    tekstlinjer: [{ plass: 'bunn', tekst: 'God tur!' }],
  }
  return {
    title: 'Klubbløp',
    mapFile: 'kart.ocd',
    mapScale: 10000,
    controls: poster,
    courses: [løype],
  }
}

describe('beskrivelsesPdf', () => {
  it('pakker flere striper side om side og under hverandre på A4', () => {
    const event = lagEvent(10)
    const plan = beregnBeskrivelsesSider(event, {
      løyper: [{ løypeId: '1', kopier: 'fyll' }],
      ruteMm: 6,
    })
    // 8 ruter × 6 mm = 48 mm bredde -> 3 striper i bredden på A4 (190 mm tilgjengelig)
    // 16 rader × 6 mm = 96 mm høyde -> 2 rader i høyden (277 mm tilgjengelig) -> 6 per side
    expect(plan.perLøype[0]!.perRad).toBe(3)
    expect(plan.perLøype[0]!.raderPerSide).toBe(2)
    expect(plan.perLøype[0]!.perSide).toBe(6)
    expect(plan.siderTotalt).toBe(1)
    expect(plan.striperTotalt).toBe(6)
  })

  it('bryter ekstra lange løyper i to spalter så de får plass på arket', () => {
    const event = lagEvent(50)
    const plan = beregnBeskrivelsesSider(event, {
      løyper: [{ løypeId: '1', kopier: 2 }],
      ruteMm: 6,
    })
    expect(plan.perLøype[0]!.spalter).toBe(2)
    expect(plan.perLøype[0]!.stripeHøydeMm).toBeLessThanOrEqual(277)
  })

  it('lager gyldig flersidig vektor-PDF uten advarsler i alle tre moduser', async () => {
    const event = lagEvent(8)
    for (const modus of ['symboler', 'tekst', 'begge'] as const) {
      const res = await beskrivelsesPdf(event, {
        løyper: [{ løypeId: '1', kopier: 10 }],
        ruteMm: 6,
        modus,
        klippemerker: true,
      })
      const tekst = new TextDecoder('latin1').decode(res.pdf)
      expect(tekst.startsWith('%PDF-')).toBe(true)
      expect(tekst.trimEnd().endsWith('%%EOF')).toBe(true)
      expect(res.striper).toBe(10)
      expect(res.sider).toBeGreaterThanOrEqual(1)
      expect(res.advarsler).toEqual([])
    }
  })

  it('tegner hvit bunn før svart postbeskrivelse så teksten ikke dekkes over', async () => {
    const res = await beskrivelsesPdf(lagEvent(3), {
      løyper: [{ løypeId: '1', kopier: 1 }],
      ruteMm: 6,
      modus: 'symboler',
    })
    const rå = Buffer.from(res.pdf)
    const strømStart = rå.indexOf(Buffer.from('stream\n')) + 'stream\n'.length
    const strømSlutt = rå.indexOf(Buffer.from('\nendstream'), strømStart)
    const innhold = inflateSync(rå.subarray(strømStart, strømSlutt)).toString('latin1')
    const hvit = innhold.indexOf('0 0 0 0 k')
    const svart = innhold.indexOf('0 0 0 1 k')
    expect(hvit).toBeGreaterThanOrEqual(0)
    expect(svart).toBeGreaterThan(hvit)
  })
})
