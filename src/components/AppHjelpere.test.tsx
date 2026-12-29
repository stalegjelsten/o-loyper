import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mmToSynth, type MapCrs } from '../lib/geo'
import type { EventData } from '../lib/types'
import { helKartstørrelseM, lesKart } from './AppHjelpere'

const mock = vi.hoisted(() => ({
  rev: {} as Record<string, unknown>,
  finn: vi.fn(),
  husk: vi.fn(async (..._: unknown[]) => {}),
  les: vi.fn(),
}))
vi.mock('../lib/db', () => ({
  getRevision: async () => mock.rev,
  getMap: async () => ({ id: 'r1', name: 'kart.ocd', buffer: new ArrayBuffer(64) }),
}))
vi.mock('../lib/ferdigkart', () => ({ finnFerdigkart: mock.finn, huskFerdigkart: mock.husk }))
vi.mock('../lib/ocadMap', () => ({ loadOcadMap: mock.les }))

const crs: MapCrs = { easting: 450000, northing: 6470000, scale: 10000 }
const [vest, sør] = mmToSynth(0, 0, crs)
const [øst, nord] = mmToSynth(330, 520, crs)
const mapData = { bounds: [vest, sør, øst, nord] as [number, number, number, number], crs }
const uten = { event: { mapScale: 10000, controls: [] } as unknown as EventData }
const medPoster = { event: { mapScale: 10000, controls: [{ x: 1, y: 2 }] } as unknown as EventData }
const kropp = { minX: 0, minY: 0, maxX: 100, maxY: 100 }

describe('helKartstørrelseM', () => {
  it('gir størrelsen når hele kartet er lest', () => {
    const størrelse = helKartstørrelseM({ mapData, kartLestMed: null, courseRev: uten })
    expect(størrelse?.bredde).toBeCloseTo(3300, 0)
    expect(størrelse?.høyde).toBeCloseTo(5200, 0)
    expect(helKartstørrelseM({ mapData, kartLestMed: 'hele', courseRev: medPoster })).toEqual(størrelse)
  })

  it('gir ingenting når kartet er klippet til arbeidsområdet eller postene', () => {
    expect(helKartstørrelseM({ mapData, kartLestMed: kropp, courseRev: uten })).toBeNull()
    expect(helKartstørrelseM({ mapData, kartLestMed: null, courseRev: medPoster })).toBeNull()
  })

  it('gir størrelsen til et bildekart, som aldri klippes', () => {
    expect(helKartstørrelseM({ mapData: { ...mapData, bilder: [] }, kartLestMed: kropp, courseRev: medPoster })).not.toBeNull()
  })
})

describe('lesKart', () => {
  const lest = { bounds: [0, 0, 1, 1], objectCount: 1 }
  beforeEach(() => {
    vi.clearAllMocks()
    mock.rev = { id: 'r1', kind: 'kart' }
    mock.les.mockResolvedValue(lest)
    mock.finn.mockResolvedValue(null)
  })

  it('husker kartet første gang, og leser ikke kartfila neste gang', async () => {
    expect(await lesKart('r1', kropp as never)).toBe(lest)
    expect(mock.husk).toHaveBeenCalledWith('r1', kropp, lest, expect.any(Function))
    mock.finn.mockResolvedValue({ ...lest, husket: true })
    expect(await lesKart('r1', kropp as never)).toMatchObject({ husket: true })
    expect(mock.les).toHaveBeenCalledTimes(1)
  })

  it('hverken henter eller husker et låst kart fra kartarkivet', async () => {
    mock.rev = { id: 'r1', kind: 'kart', arkivkart: 'k1', låst: true }
    expect(await lesKart('r1', undefined)).toBe(lest)
    expect(mock.finn).not.toHaveBeenCalled()
    expect(mock.husk).not.toHaveBeenCalled()
  })

  it('spør på nytt om kartet er låst rett før det lagres', async () => {
    await lesKart('r1', undefined)
    const fortsatt = mock.husk.mock.calls[0]![3] as () => Promise<boolean>
    expect(await fortsatt()).toBe(true)
    mock.rev = { id: 'r1', kind: 'kart', arkivkart: 'k1', låst: true }
    expect(await fortsatt()).toBe(false)
  })

  it('husker ikke et kart som bare åpnes én gang', async () => {
    await lesKart('r1', undefined, false)
    expect(mock.husk).not.toHaveBeenCalled()
  })
})
