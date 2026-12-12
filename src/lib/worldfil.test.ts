import { describe, expect, it } from 'vitest'
import { mmToWorld } from './geo'
import type { Georef } from './types'
import { bildestørrelse, prjFil, tilProjeksjon, worldfil } from './worldfil'

const projisert: Georef = {
  kind: 'projeksjon',
  epsg: 25832,
  easting: 600000,
  northing: 6640000,
  scale: 10000,
  grivation: 3,
}

/** Piksel (kol, rad) gjennom world-fila. */
function gjennom(wf: string, kol: number, rad: number): [number, number] {
  const [A, D, B, E, C, F] = wf.trim().split(/\r\n/).map(Number) as [number, number, number, number, number, number]
  return [A * kol + B * rad + C, D * kol + E * rad + F]
}

describe('worldfil', () => {
  it('fører midten av en piksel dit kartet sier', () => {
    const proj = tilProjeksjon(projisert)!
    expect(proj.epsg).toBe(25832)
    const område = { minX: -100, minY: -50, maxX: 200, maxY: 150 }
    const skala = 10
    const wf = worldfil(proj.affin, område, skala)
    for (const [kol, rad] of [[0, 0], [1000, 0], [0, 800], [2999, 1999]] as const) {
      const x = område.minX + (kol + 0.5) / skala
      const y = område.maxY - (rad + 0.5) / skala
      const [e, n] = mmToWorld(x, y, projisert)
      const [we, wn] = gjennom(wf, kol, rad)
      expect(we).toBeCloseTo(e, 4)
      expect(wn).toBeCloseTo(n, 4)
    }
  })

  it('tar kalibreringens Helmert-transform', () => {
    const kal: Georef = { kind: 'kalibrering', epsg: 32633, points: [], a: 9.9, b: 0.7, tx: 300000, ty: 7000000, rmseM: 1 }
    const proj = tilProjeksjon(kal)!
    const wf = worldfil(proj.affin, { minX: 0, minY: 0, maxX: 100, maxY: 100 }, 2)
    const x = 0.25
    const y = 100 - 0.25
    const [we, wn] = gjennom(wf, 0, 0)
    expect(we).toBeCloseTo(9.9 * x - 0.7 * y + 300000, 6)
    expect(wn).toBeCloseTo(0.7 * x + 9.9 * y + 7000000, 6)
  })

  it('gir ingenting for en kalibrering uten UTM-sone', () => {
    expect(tilProjeksjon({ kind: 'kalibrering', points: [], a: 1, b: 0, tx: 0, ty: 0, rmseM: 0 })).toBeNull()
  })

  it('setter ned oppløsningen for store kart', () => {
    const liten = bildestørrelse({ minX: 0, minY: 0, maxX: 100, maxY: 100 }, 300)!
    expect(liten.nedskalert).toBe(false)
    expect(liten.bredde).toBe(Math.floor((100 * 300) / 25.4))
    const stor = bildestørrelse({ minX: 0, minY: 0, maxX: 600, maxY: 400 }, 300)!
    expect(stor.nedskalert).toBe(true)
    expect(stor.bredde * stor.høyde).toBeLessThanOrEqual(12_000_000)
  })

  it('skriver .prj for UTM', () => {
    expect(prjFil(25832)).toContain('ETRS_1989_UTM_Zone_32N')
    expect(prjFil(25832)).toContain('"Central_Meridian",9.0')
    expect(prjFil(32733)).toContain('"False_Northing",10000000.0')
    expect(prjFil(4326)).toBeNull()
  })
})

describe('arketIKartet', () => {
  it('fører pikslene på arket til kartet der feltet tegnes', async () => {
    const { arketIKartet, feltPåLerret } = await import('./trykk/tilLerret')
    const felt = {
      liste: [] as never,
      farger: [],
      side: {
        bredde: 210,
        høyde: 297,
        utsnitt: { minX: 100, minY: 200, maxX: 290, maxY: 477 },
        x: 10,
        y: 10,
        forstørrelse: 1.5,
        tittel: '',
      },
    }
    const ark = { bredde: 297, høyde: 420, felt: [felt] }
    const skala = 300 / 25.4
    const k = arketIKartet(ark, skala)!
    const p = feltPåLerret(felt, ark.høyde, skala)
    // Øvre venstre piksel i feltet er øvre venstre hjørne av utsnittet.
    expect(k.minX + p.x / k.skala).toBeCloseTo(100, 9)
    expect(k.maxY - p.y / k.skala).toBeCloseTo(477, 9)
    expect(k.skala).toBeCloseTo(skala * 1.5, 9)
    expect(arketIKartet({ ...ark, felt: [felt, felt] }, skala)).toBeNull()
  })
})
