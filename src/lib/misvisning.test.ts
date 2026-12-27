import { describe, expect, it } from 'vitest'
import proj4 from 'proj4'
import {
  børRettes,
  børVarsles,
  desimalår,
  graderTekst,
  kartnordGrader,
  lesLøpsdato,
  magnetiskNord,
  misvisningFor,
} from './misvisning'
import type { ProjectedGeoref } from './types'

describe('magnetiskNord', () => {
  // Et utvalg av testverdiene NOAA gir med WMM2025: år, høyde (km), bredde,
  // lengde og misvisningen, rundet til to desimaler.
  const fasit: [number, number, number, number, number][] = [
    [2025.0, 28, 89, -121, -99.77],
    [2025.0, 48, 80, -96, -29.91],
    [2025.0, 54, 82, 87, 54.89],
    [2025.0, 65, 43, 93, 0.5],
    [2025.0, 51, -33, 109, -5.49],
    [2025.0, 0 + 18, 0, 21, 1.29],
    [2025.5, 69, 38, -144, 12.93],
    [2025.5, 50, -70, -133, 57.21],
    [2026.0, 83, 86, -46, -30.61],
    [2026.0, 82, -64, 87, -81.74],
    [2026.5, 12, -79, 115, -137.58],
    [2027.0, 61, 59, -77, -16.48],
    [2027.5, 8, 62, 53, 19.39],
    [2028.0, 75, 79, 125, -18.59],
    [2028.5, 55, 86, 70, 67.64],
    [2029.0, 58, 32, 19, 4.11],
    [2029.0, 41, 42, -19, -4.13],
    [2029.5, 63, 88, 26, 36.52],
    [2029.5, 33, 17, 5, 0.89],
  ]
  it.each(fasit)('treffer NOAA i %s, %s km, %s° %s°', (år, høyde, lat, lon, d) => {
    expect(magnetiskNord(lat, lon, år, høyde)).toBeCloseTo(d, 1)
    expect(Math.abs(magnetiskNord(lat, lon, år, høyde) - d)).toBeLessThan(0.006)
  })

  it('går østover i Sør-Norge', () => {
    const før = magnetiskNord(58.2, 8.1, 2025)
    const etter = magnetiskNord(58.2, 8.1, 2030)
    expect(før).toBeGreaterThan(0)
    expect(etter).toBeGreaterThan(før)
  })
})

describe('datoene', () => {
  it('regner desimalår', () => {
    expect(desimalår(new Date(Date.UTC(2026, 0, 1)))).toBe(2026)
    expect(desimalår(new Date(Date.UTC(2026, 6, 2, 12)))).toBeCloseTo(2026.5, 2)
  })
  it('leser løpsdatoen', () => {
    expect(lesLøpsdato('2026-07-02')?.getUTCMonth()).toBe(6)
    expect(lesLøpsdato('')).toBeNull()
    expect(lesLøpsdato(null)).toBeNull()
  })
})

const utm32 = proj4('+proj=utm +zone=32 +datum=WGS84 +units=m +no_defs', proj4.WGS84)

/** Et georeferert kart i UTM 32 med referansepunktet på `lat`, `lon`. */
function kart(lat: number, lon: number, grivation: number): ProjectedGeoref {
  const [easting, northing] = utm32.inverse([lon, lat])
  return { kind: 'projeksjon', epsg: 32632, easting: easting!, northing: northing!, scale: 10000, grivation }
}

describe('kartnordGrader', () => {
  it('er grivasjonen på midtmeridianen', () => {
    expect(kartnordGrader(kart(58.2, 9, 3), { x: 0, y: 0 })!).toBeCloseTo(3, 2)
  })

  it('tar med meridiankonvergensen utenfor midtmeridianen', () => {
    // Vest for midtmeridianen ligger rutenettets nord vest for geografisk nord.
    const konvergens = (Math.atan(Math.tan((-1 * Math.PI) / 180) * Math.sin((58.2 * Math.PI) / 180)) * 180) / Math.PI
    expect(kartnordGrader(kart(58.2, 8, 3), { x: 0, y: 0 })!).toBeCloseTo(3 + konvergens, 2)
  })
})

describe('misvisningFor', () => {
  const dato = new Date(Date.UTC(2026, 5, 1))

  it('foreslår ingen retting for et kart tegnet mot magnetisk nord i dag', () => {
    const d = magnetiskNord(58.2, 9, desimalår(dato))
    const m = misvisningFor(kart(58.2, 9, d), { x: 0, y: 0 }, dato)!
    expect(m.retting).toBeCloseTo(0, 2)
    expect(børRettes(m)).toBe(false)
  })

  it('retter et gammelt kart tegnet uten misvisning', () => {
    // Et kart der «opp» er geografisk nord: magnetisk nord har gått østover.
    const m = misvisningFor(kart(58.2, 9, 0), { x: 0, y: 0 }, dato)!
    expect(m.kartnord).toBeCloseTo(0, 2)
    expect(m.retting).toBeCloseTo(m.magnetisk, 5)
    expect(m.retting).toBeGreaterThan(2)
    expect(børRettes(m)).toBe(true)
  })

  it('retter bare det som er igjen når kartet alt er dreid', () => {
    const d = magnetiskNord(58.2, 9, desimalår(dato))
    const m = misvisningFor(kart(58.2, 9, d - 2.5), { x: 0, y: 0 }, dato)!
    expect(m.retting).toBeCloseTo(2.5, 2)
  })

  it('foreslår ikke under to grader', () => {
    const d = magnetiskNord(58.2, 9, desimalår(dato))
    expect(børRettes(misvisningFor(kart(58.2, 9, d - 1.9), { x: 0, y: 0 }, dato))).toBe(false)
    expect(børRettes(misvisningFor(kart(58.2, 9, d + 2.1), { x: 0, y: 0 }, dato))).toBe(true)
  })

  it('varsler først over fire grader, begge veier', () => {
    const d = magnetiskNord(58.2, 9, desimalår(dato))
    const varsler = (avvik: number) =>
      børVarsles(misvisningFor(kart(58.2, 9, d + avvik), { x: 0, y: 0 }, dato))
    expect(varsler(-2.5)).toBe(false)
    expect(varsler(3.9)).toBe(false)
    expect(varsler(-4.1)).toBe(true)
    expect(varsler(4.1)).toBe(true)
    expect(børVarsles(null)).toBe(false)
  })

  it('er null uten georeferering', () => {
    expect(misvisningFor(null, { x: 0, y: 0 }, dato)).toBeNull()
  })
})

describe('graderTekst', () => {
  it('skriver retningen', () => {
    expect(graderTekst(2.66)).toBe('2,7° øst')
    expect(graderTekst(-1.04)).toBe('1,0° vest')
    expect(graderTekst(0.01)).toBe('0,0°')
  })
})
