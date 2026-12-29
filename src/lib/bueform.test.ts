import { describe, expect, it } from 'vitest'
import { alleVarianter } from './gafling'
import { bueRundtPost, lagGafling, leggTilKnekk, leggTilPost, nyLøype, settInnILøype, settMerking, startUtkast, type Løypeutkast } from './loypelegging'
import { løypedeler } from './loypedeler'
import { strekkmerking } from './merking'
import { parsePpen, skrivLøyperPpen } from './ppen'
import { belastningsrapport } from './rapporter'
import { utenBuer } from './bueform'

const TOM = `<?xml version="1.0" encoding="utf-8"?>
<course-scribe-event>
  <event id="1">
    <title>Tom</title>
    <map kind="OCAD" scale="10000">kart.ocd</map>
    <all-controls print-scale="10000" description-kind="symbols" />
  </event>
</course-scribe-event>`

/** Start → 31 → 32 → mål på rekke, 40 mm imellom, og 33 midt på strekket 31 → 32. */
function løype() {
  const l = nyLøype(startUtkast(parsePpen(TOM)), 'Lang')
  let u = l.utkast
  const ider: string[] = []
  for (const [kind, x] of [['start', 0], ['normal', 40], ['normal', 80], ['finish', 120]] as const) {
    const r = leggTilPost(u, kind, { x, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
    ider.push(r.id)
  }
  const midt = leggTilPost(u, 'normal', { x: 60, y: 1 })
  return { u: midt.utkast, id: l.id, ider, midt: midt.id }
}
const bue = (u: Løypeutkast, a: string, b: string, om: string) =>
  bueRundtPost(u, a, b, u.event.controls.find((c) => c.id === om)!, 4)

describe('lengden og buene rundt poster', () => {
  it('regner ikke med buen, men med knekk lagt for hånd', () => {
    const { u, ider, midt } = løype()
    expect(u.event.courses[0]!.lengthM).toBe(1200)
    const med = bue(u, ider[1]!, ider[2]!, midt)
    expect(med.event.legs![0]!.bends.length).toBeGreaterThan(3)
    expect(med.event.courses[0]!.lengthM).toBe(1200)
    // 40 mm rett blir 2 × √(10² + 15²) + … om knekken: lengre, og likt med og uten buen.
    const knekt = (v: Løypeutkast) => leggTilKnekk(v, ider[2]!, ider[3]!, { x: 100, y: 15 })
    expect(knekt(med).event.courses[0]!.lengthM).toBe(1300)
    expect(knekt(u).event.courses[0]!.lengthM).toBe(1300)
  })

  it('er den samme når løypefila leses igjen, og i delene og variantene', () => {
    const { u, id, ider, midt } = løype()
    const med = bue(u, ider[1]!, ider[2]!, midt)
    const lest = parsePpen(skrivLøyperPpen(TOM, med.event).text)
    expect(lest.legs![0]!.bends.length).toBeGreaterThan(3)
    expect(lest.courses[0]!.lengthM).toBe(1200)
    expect(løypedeler(lest, lest.courses[0]!)[0]!.lengdeM).toBe(1200)
    const gaflet = lagGafling(med, id, 1, 'gafling', 2).event
    expect(alleVarianter(gaflet, gaflet.courses[0]!).map((v) => v.lengdeM)).toEqual([1200, 1200])
    const strekk = belastningsrapport(lest).strekk.find((s) => s.lengdeM > 0 && s.antallLøyper > 0)
    expect(strekk?.lengdeM).toBe(400)
  })

  it('gir avstanden i postbeskrivelsen uten buen, også på et merket strekk', () => {
    const { u, id, ider } = løype()
    const r = leggTilPost(u, 'normal', { x: 100, y: 1 })
    const med = bue(r.utkast, ider[2]!, ider[3]!, r.id)
    const [siste, mål] = [ider[2]!, ider[3]!].map((x) => med.event.controls.find((c) => c.id === x)!)
    expect(strekkmerking(med.event, siste!, mål!, id).lengdeM).toBeCloseTo(400, 6)
    const merket = settMerking(med, ider[2]!, ider[3]!, 'hele')
    expect(strekkmerking(merket.event, siste!, mål!, id).merketM).toBeCloseTo(400, 6)
  })

  it('rører ikke et strekk uten bue', () => {
    const { u, ider } = løype()
    const leg = leggTilKnekk(u, ider[0]!, ider[1]!, { x: 20, y: 5 }).event.legs![0]!
    expect(utenBuer(leg, u.event.controls)).toBe(leg)
  })
})
