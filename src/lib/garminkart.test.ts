import { describe, expect, it } from 'vitest'
import { FLIS, crc32, kmzFilnavn, lagKml, lagZip, planleggGarminkart } from './garminkart'

// Et kart i 1:10 000 (10 m per mm) ved 59° nord, dreid 5° mot nord som et
// UTM-kart med grivasjon.
const LAT0 = 59
const LON0 = 10
const M_LAT = 110_574
const M_LON = 111_320 * Math.cos((LAT0 * Math.PI) / 180)
const VINKEL = (5 * Math.PI) / 180

const tilWgs84 = (x: number, y: number) => {
  const øst = 10 * (x * Math.cos(VINKEL) - y * Math.sin(VINKEL))
  const nord = 10 * (x * Math.sin(VINKEL) + y * Math.cos(VINKEL))
  return { lat: LAT0 + nord / M_LAT, lon: LON0 + øst / M_LON }
}
const tilMm = (lat: number, lon: number): [number, number] => {
  const øst = ((lon - LON0) * M_LON) / 10
  const nord = ((lat - LAT0) * M_LAT) / 10
  return [øst * Math.cos(VINKEL) + nord * Math.sin(VINKEL), -øst * Math.sin(VINKEL) + nord * Math.cos(VINKEL)]
}

const bruk = (m: number[], x: number, y: number) => [m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!]

describe('planleggGarminkart', () => {
  // 300 × 400 mm: 3 × 4 km.
  const U = { minX: 0, minY: 0, maxX: 300, maxY: 400 }

  it('deler kartet i fliser på høyst 1024 px, i 1,5 m/px', () => {
    const plan = planleggGarminkart(U, tilWgs84, tilMm)!
    expect(plan.mpp).toBe(1.5)
    expect(plan.fliser.length).toBeGreaterThan(4)
    for (const f of plan.fliser) {
      expect(f.bredde).toBeLessThanOrEqual(FLIS)
      expect(f.høyde).toBeLessThanOrEqual(FLIS)
      expect(f.nord).toBeGreaterThan(f.sør)
      expect(f.øst).toBeGreaterThan(f.vest)
    }
    expect(plan.lerret.skala).toBeCloseTo(10 / 1.5, 2)
  })

  it('legger hvert flishjørne der den geografiske posisjonen står på lerretet', () => {
    const plan = planleggGarminkart(U, tilWgs84, tilMm)!
    for (const f of plan.fliser) {
      for (const [lat, lon, i, j] of [
        [f.nord, f.vest, 0, 0],
        [f.nord, f.øst, f.bredde, 0],
        [f.sør, f.vest, 0, f.høyde],
        [f.sør, f.øst, f.bredde, f.høyde],
      ] as const) {
        const [x, y] = tilMm(lat, lon)
        const lx = (x - plan.lerret.område.minX) * plan.lerret.skala
        const ly = (plan.lerret.område.maxY - y) * plan.lerret.skala
        const [fx, fy] = bruk(f.matrise, lx, ly)
        expect(fx).toBeCloseTo(i, 3)
        expect(fy).toBeCloseTo(j, 3)
      }
    }
  })

  it('gjør pikslene grovere når kartet ellers gir for mange fliser', () => {
    const stor = { minX: 0, minY: 0, maxX: 1500, maxY: 1500 }
    const plan = planleggGarminkart(stor, tilWgs84, tilMm, { maksFliser: 20 })!
    expect(plan.fliser.length).toBeLessThanOrEqual(20)
    expect(plan.mpp).toBeGreaterThan(1.5)
    expect(plan.lerret.bredde * plan.lerret.høyde).toBeLessThanOrEqual(12_000_000)
  })

  it('gir null for et kart uten utstrekning', () => {
    expect(planleggGarminkart({ minX: 0, minY: 0, maxX: 0, maxY: 10 }, tilWgs84, tilMm)).toBeNull()
  })
})

describe('lagKml', () => {
  it('har en GroundOverlay per flis og vasker navnet', () => {
    const kml = lagKml('Hæstad <2025>', [
      { navn: 'f_0_0', nord: 59.1, sør: 59.0, øst: 10.1, vest: 10.0 },
    ])
    expect(kml).toContain('<name>Hæstad 2025</name>')
    expect(kml).toContain('<href>files/f_0_0.jpg</href>')
    expect(kml).toContain('<north>59.1000000</north>')
    // Over vektorkartene, som ligger på 50.
    expect(kml).toContain('<drawOrder>60</drawOrder>')
    expect(kml.match(/<GroundOverlay>/g)).toHaveLength(1)
  })
})

describe('kmzFilnavn', () => {
  it('fjerner tegn filsystemer ikke liker', () => {
    expect(kmzFilnavn('HOK: Hæstad/Åmland')).toBe('HOK HæstadÅmland.kmz')
    expect(kmzFilnavn('  ')).toBe('o-kart.kmz')
  })
})

describe('lagZip', () => {
  it('regner CRC-32 som zip', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('lager et arkiv med filene lagret i rekkefølge', () => {
    const a = new TextEncoder().encode('<kml/>')
    const b = new Uint8Array([1, 2, 3, 255])
    const zip = lagZip([
      { navn: 'doc.kml', data: a },
      { navn: 'files/f_0_0.jpg', data: b },
    ])
    const v = new DataView(zip.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    expect(new TextDecoder().decode(zip.subarray(30, 37))).toBe('doc.kml')
    expect(new TextDecoder().decode(zip.subarray(37, 43))).toBe('<kml/>')
    // Sluttposten: to filer, katalogen etter dataene.
    const slutt = zip.length - 22
    expect(v.getUint32(slutt, true)).toBe(0x06054b50)
    expect(v.getUint16(slutt + 10, true)).toBe(2)
    const katalog = v.getUint32(slutt + 16, true)
    expect(v.getUint32(katalog, true)).toBe(0x02014b50)
    expect(v.getUint32(katalog + 16, true)).toBe(crc32(a))
  })
})
