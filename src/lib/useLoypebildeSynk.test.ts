import { describe, expect, it } from 'vitest'
import { planleggLøypebilder } from './useLoypebildeSynk'
import type { Paatrykk } from './kartnorm'
import type { Control, ControlKind, EventData, Georef } from './types'

const post = (id: string, x: number, y: number, kind: ControlKind = 'normal'): Control => ({
  id,
  kind,
  code: kind === 'normal' ? id : undefined,
  x,
  y,
  descriptions: [],
})

const løp = (): EventData => ({
  title: 'Trening',
  mapFile: 'kart.ocd',
  mapScale: 10000,
  controls: [post('s', 0, 50, 'start'), post('31', 30, 50), post('32', 30, 10), post('m', 100, 10, 'finish')],
  courses: [
    { id: '1', name: 'Lang', controlIds: ['s', '31', '32', 'm'], lengthM: 4400 },
    { id: '2', name: 'Kort', controlIds: ['s', '31', 'm'], lengthM: 2400 },
    // En id som ikke kan stå i adressen til kartarkivet.
    { id: 'a/b', name: 'Rar', controlIds: ['s', '32', 'm'], lengthM: 2000 },
  ],
})

const PAATRYKK: Paatrykk = { kartmålestokk: 10000, utskriftsmålestokk: 10000, modus: 'kart' }
const GEOREF = { epsg: 32632, scale: 10000, refX: 0, refY: 0, refEast: 600000, refNorth: 6640000, grivasjon: 0 } as unknown as Georef
const KART = { kartRevId: 'kart-1' }

describe('løypebildene', () => {
  it('tegner hver løype med en id kartarkivet godtar', async () => {
    const planer = await planleggLøypebilder(løp(), PAATRYKK, GEOREF, KART, {})
    expect(planer.map((p) => p.løypeId)).toEqual(['1', '2'])
    expect(planer[0]!.side.løypeId).toBe('1')
    expect(planer[0]!.fv).not.toBe(planer[1]!.fv)
  })

  it('tegner hele arket løypa får i utskriften, med layouten', async () => {
    const event: EventData = {
      ...løp(),
      objekter: [
        { id: 'ramme', art: 'ramme', punkter: [{ x: -50, y: 20 }, { x: -30, y: 30 }] },
        { id: 'tekst', art: 'tekst', punkter: [{ x: 100, y: 20 }, { x: 120, y: 30 }] },
      ],
    }
    const [plan] = await planleggLøypebilder(event, PAATRYKK, GEOREF, KART, {})
    expect(plan!.side.papir).toBeDefined()
    expect(plan!.side.utenKart).toBeUndefined()
    expect(plan!.side.event.objekter?.map((o) => o.id)).toEqual(['ramme', 'tekst'])
    expect(plan!.side).not.toHaveProperty('rotasjon')
    expect(plan!.side).not.toHaveProperty('speilet')
  })

  it('gir nytt merke bare for løypa som er endret', async () => {
    const før = await planleggLøypebilder(løp(), PAATRYKK, GEOREF, KART, {})
    const endret = løp()
    endret.courses[1] = { ...endret.courses[1]!, controlIds: ['s', '32', 'm'] }
    const etter = await planleggLøypebilder(endret, PAATRYKK, GEOREF, KART, {})
    expect(etter[0]!.fv).toBe(før[0]!.fv)
    expect(etter[1]!.fv).not.toBe(før[1]!.fv)
    // Et annet kart tegner alle på nytt.
    const nyttKart = await planleggLøypebilder(løp(), PAATRYKK, GEOREF, { kartRevId: 'kart-2' }, {})
    expect(nyttKart.every((p, i) => p.fv !== før[i]!.fv)).toBe(true)
  })
})
