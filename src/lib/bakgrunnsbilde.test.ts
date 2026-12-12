import { describe, expect, it } from 'vitest'
import {
  MAKS_PIKSLER,
  dpiVed,
  flisavbildning,
  iBildet,
  planleggBilde,
} from './bakgrunnsbilde'
import { MAPANT, fliserSomDekker, flishjørner, mapantFlislengde, underlag } from './bakgrunnskart'
import { plasserMedWorldfil, pikselTilWgs84 } from './rasterkart'

// Om lag 2 × 2 km i Nordmarka.
const NORDMARKA = { vest: 10.70, øst: 10.736, sør: 60.0, nord: 60.018 }

describe('planleggBilde', () => {
  it('velger det dypeste nivået som holder bildet under grensene', () => {
    const plan = planleggBilde(NORDMARKA, 'topo')!
    expect(plan.z).toBe(17)
    expect(plan.epsg).toBe(25832)
    expect(plan.bredde * plan.høyde).toBeLessThanOrEqual(MAKS_PIKSLER)
    expect(plan.mpp).toBeCloseTo(0.597, 2)
    // Nord opp: ingen dreining, og radene går sørover.
    const [A, D, B, E] = plan.world
    expect(D).toBe(0)
    expect(B).toBe(0)
    expect(A).toBeGreaterThan(0)
    expect(E).toBe(-A)
    expect(dpiVed(plan, 10000)).toBeGreaterThan(400)
  })

  it('gir opp når området er for stort til å skrives ut skarpt', () => {
    expect(planleggBilde({ vest: 10, øst: 11, sør: 60, nord: 60.5 }, 'topo')).toBeNull()
  })

  it('legger bildet der utsnittet er, gjennom world-fila', () => {
    const plan = planleggBilde(NORDMARKA, 'topo')!
    const pl = plasserMedWorldfil(plan.world, plan, 10000, plan.epsg)
    const midt = pikselTilWgs84(pl, plan.bredde / 2, plan.høyde / 2)!
    expect(midt.lat).toBeCloseTo(60.009, 3)
    expect(midt.lon).toBeCloseTo(10.718, 3)
    // Utsnittets hjørner ligger innenfor bildet.
    const ov = iBildet(plan, NORDMARKA.vest, NORDMARKA.nord)
    const nh = iBildet(plan, NORDMARKA.øst, NORDMARKA.sør)
    expect(ov.x).toBeGreaterThanOrEqual(-0.01)
    expect(ov.y).toBeGreaterThanOrEqual(-0.01)
    expect(nh.x).toBeLessThanOrEqual(plan.bredde)
    expect(nh.y).toBeLessThanOrEqual(plan.høyde)
  })
})

describe('flisavbildning', () => {
  it('treffer det fjerde hjørnet av flisa innenfor en brøkdel av en piksel', () => {
    const plan = planleggBilde(NORDMARKA, 'topo')!
    const fliser = fliserSomDekker(NORDMARKA, plan.z)
    for (const f of [fliser[0]!, fliser[fliser.length - 1]!]) {
      const [a, b, c, d, e, g] = flisavbildning(plan, f)
      const [, , nh] = flishjørner(f)
      const ventet = iBildet(plan, nh![0], nh![1])
      expect(a * 256 + c * 256 + e).toBeCloseTo(ventet.x, 0)
      expect(b * 256 + d * 256 + g).toBeCloseTo(ventet.y, 0)
    }
  })
})

describe('MapAnt som kart', () => {
  const nett = underlag('mapant').nett

  it('lager bildet i UTM 33 med pikslene til flisene', () => {
    const plan = planleggBilde(NORDMARKA, 'mapant')!
    // Nordmarka ligger i sone 32, men MapAnt-flisene er i 33.
    expect(plan.epsg).toBe(25833)
    expect(plan.z).toBe(10)
    expect(plan.mpp).toBeCloseTo(1000 / 1024, 6)
    expect(plan.rett).toBe(true)
    // Hjørnet ligger på en flispiksel.
    const px = (plan.øst0 - MAPANT.origoØst) / plan.mpp
    const py = (MAPANT.origoNord - plan.nord0) / plan.mpp
    expect(px).toBeCloseTo(Math.round(px), 6)
    expect(py).toBeCloseTo(Math.round(py), 6)
    // Godt over 200 dpi i 1:10 000.
    expect(dpiVed(plan, 10000)).toBeGreaterThan(250)
  })

  it('legger flisene rett inn, på hele piksler, der de hører hjemme', () => {
    const plan = planleggBilde(NORDMARKA, 'mapant')!
    const fliser = nett.dekker(NORDMARKA, plan.z)
    expect(fliser.length).toBeGreaterThan(0)
    for (const f of fliser) {
      const [a, b, c, d, e, g] = flisavbildning(plan, f, 'mapant')
      expect([a, b, c, d]).toEqual([1, 0, 0, 1])
      expect(Number.isInteger(e) && Number.isInteger(g)).toBe(true)
      // Hjørnet øverst til venstre i flisa, regnet gjennom lengde og bredde.
      const [ov] = nett.hjørner(f)
      const ventet = iBildet(plan, ov![0], ov![1])
      expect(e).toBeCloseTo(ventet.x, 0)
      expect(g).toBeCloseTo(ventet.y, 0)
    }
    // Flisene dekker hele bildet.
    const l = mapantFlislengde(plan.z) / plan.mpp
    const xs = fliser.map((f) => flisavbildning(plan, f, 'mapant')[4])
    const ys = fliser.map((f) => flisavbildning(plan, f, 'mapant')[5])
    expect(Math.min(...xs)).toBeLessThanOrEqual(0)
    expect(Math.min(...ys)).toBeLessThanOrEqual(0)
    expect(Math.max(...xs) + l).toBeGreaterThanOrEqual(plan.bredde)
    expect(Math.max(...ys) + l).toBeGreaterThanOrEqual(plan.høyde)
  })

  it('går ett nivå grovere for et større område, og gir opp når det blir for grovt', () => {
    const stort = { vest: 10.6, øst: 10.7, sør: 60.0, nord: 60.05 }
    expect(planleggBilde(stort, 'mapant')!.z).toBe(9)
    expect(planleggBilde({ vest: 10, øst: 11, sør: 60, nord: 60.5 }, 'mapant')).toBeNull()
  })

  it('legger bildet der utsnittet er, gjennom world-fila', () => {
    const plan = planleggBilde(NORDMARKA, 'mapant')!
    const pl = plasserMedWorldfil(plan.world, plan, 10000, plan.epsg)
    const midt = pikselTilWgs84(pl, plan.bredde / 2, plan.høyde / 2)!
    expect(midt.lat).toBeCloseTo(60.009, 3)
    expect(midt.lon).toBeCloseTo(10.718, 3)
  })
})
