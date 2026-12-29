import { describe, expect, it } from 'vitest'
import { buerForNyeGjennomganger } from './buerundt'
import { legNøkkel, strekkbiter } from './legs'
import { bueRundtPost, leggTilKnekk, leggTilStrekklipp, startUtkast } from './loypelegging'
import { buerIStrekket } from './bueform'
import { strekkPåKartet } from './strekkpaakartet'
import { parIRekken } from './klypeo'
import type { Control, EventData } from './types'

const post = (id: string, x: number, y: number, kind: Control['kind'] = 'normal'): Control => ({
  id,
  kind,
  x,
  y,
  ...(kind === 'normal' ? { code: id } : {}),
  descriptions: [],
})
/** Strekket 5 → 6 går gjennom p og q, som står på den andre siden av kartet. */
const event = (): EventData => ({
  title: 'T',
  mapFile: 'kart.ocd',
  mapFiles: ['kart.ocd'],
  mapScale: 10000,
  printScale: 10000,
  controls: [post('s', 0, -40, 'start'), post('5', 0, 0), post('6', 60, 0), post('p', 20, 1), post('q', 40, -1), post('m', 60, -40, 'finish')],
  courses: [{ id: 'c', name: 'A', controlIds: ['s', '5', '6', 'p', 'q', 'm'], lengthM: 0 }],
  legs: [],
})
const R = 4
const medBuer = () => {
  let u = startUtkast(event())
  for (const id of ['p', 'q']) u = bueRundtPost(u, '5', '6', u.event.controls.find((c) => c.id === id)!, R)
  return u
}
const n = legNøkkel('5', '6')
const vis = (e: EventData, ider: string[]) => strekkPåKartet(e, 'c', new Set(ider), parIRekken(ider))

describe('strekkPåKartet', () => {
  it('kjenner igjen buene, og ikke knekk lagt for hånd', () => {
    const u = medBuer()
    const leg = u.event.legs![0]!
    expect(buerIStrekket(leg, u.event.controls).map((b) => b.postId)).toEqual(['p', 'q'])
    // Tre knekk rundt posten, men ikke med like steg på en sirkel.
    const knekt = { ...leg, bends: [{ x: 16, y: 0 }, { x: 20, y: 5 }, { x: 25, y: 0 }] }
    expect(buerIStrekket(knekt, u.event.controls)).toEqual([])
  })

  it('kjenner igjen en bue som ligger inne i en annen', () => {
    const e = { ...event(), controls: event().controls.map((c) => (c.id === 'q' ? { ...c, x: 26, y: 3 } : c)) }
    for (const rekke of [['p', 'q'], ['q', 'p']]) {
      let u = startUtkast(e)
      for (const id of rekke) u = bueRundtPost(u, '5', '6', e.controls.find((c) => c.id === id)!, R)
      const leg = u.event.legs![0]!
      const buer = buerIStrekket(leg, e.controls)
      expect(buer.flatMap((b) => b.plasser).sort((a, b) => a - b)).toEqual(leg.bends.map((_, i) => i))
    }
  })

  it('tar bort buen rundt en post som ikke er på kartet, og lar den andre stå', () => {
    const u = medBuer()
    const alle = u.event.legs![0]!
    expect(vis(u.event, ['s', '5', '6', 'p', 'q', 'm']).get(n)).toBe(alle)
    expect(vis(u.event, ['s', '5', '6']).get(n)!.bends).toEqual([])
    const bareQ = strekkPåKartet(u.event, 'c', new Set(['5', '6', 'q']), parIRekken(['5', '6'])).get(n)!
    expect(buerIStrekket(bareQ, u.event.controls).map((b) => b.postId)).toEqual(['q'])
    // Løypa selv er som før.
    expect(u.event.legs![0]).toBe(alle)
  })

  it('beholder knekk løypeleggeren har lagt selv', () => {
    const u = leggTilKnekk(medBuer(), '5', '6', { x: 30, y: 12 })
    expect(vis(u.event, ['s', '5', '6']).get(n)!.bends).toEqual([{ x: 30, y: 12 }])
  })

  it('tar med klippet der buen krysset et annet strekk, og lar et klipp for hånd stå', () => {
    // 5 → 6 går rett gjennom p når p kommer med, og buen krysser p → m.
    const før = startUtkast({ ...event(), courses: [{ id: 'c', name: 'A', controlIds: ['s', '5', '6', 'm'], lengthM: 0 }] })
    const med = { ...før, event: { ...før.event, courses: event().courses.map((l) => ({ ...l, controlIds: ['s', '5', '6', 'q', 'p', 'm'] })) } }
    const u = buerForNyeGjennomganger(før, med, { radius: () => R, kryssluft: 1 })
    const klippet = u.event.legs!.filter((l) => l.klipp?.length)
    expect(klippet.map((l) => `${l.fromId}-${l.toId}`)).toEqual(['p-m'])
    // Uten 5 → 6 på kartet er det ikke noe å klippe for.
    const side2 = vis(u.event, ['q', 'p', 'm'])
    expect(side2.get(legNøkkel('p', 'm'))!.klipp).toEqual([])
    const forHånd = leggTilStrekklipp(startUtkast(event()), 'p', 'q', 9, 11)
    const beggeDeler = { ...forHånd.event, legs: [...forHånd.event.legs!, ...medBuer().event.legs!] }
    expect(vis(beggeDeler, ['p', 'q', 'm']).get(legNøkkel('p', 'q'))!.klipp).toEqual([{ fra: 9, lengde: 2 }])
  })

  it('flytter klippene med når strekket blir kortere', () => {
    const u = leggTilStrekklipp(medBuer(), '5', '6', 2, 4)
    const sist = leggTilStrekklipp(u, '5', '6', 64, 65)
    const leg = vis(sist.event, ['s', '5', '6']).get(n)!
    const [a, b] = [event().controls[1]!, event().controls[2]!]
    const biter = strekkbiter(a, b, 0, 0, leg)
    expect(biter).toHaveLength(3)
    expect(leg.klipp![0]).toMatchObject({ fra: 2 })
    expect(leg.klipp![1]!.fra).toBeLessThan(60)
  })
})
