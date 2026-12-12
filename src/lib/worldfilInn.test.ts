import { describe, expect, it } from 'vitest'
import { mmToWorld } from './geo'
import { georefFromMap } from './ocadGeoref'
import { pikselTilMm, plasserMedWorldfil, rasterDpi } from './rasterkart'
import {
  epsgFraPrj,
  erWorldfilnavn,
  filstamme,
  lesWorldfil,
  prjFil,
  tilProjeksjon,
  worldfil,
  type Worldtall,
} from './worldfil'

/** Piksel (kol, rad), regnet til midten, gjennom world-tallene. */
function gjennom(w: Worldtall, kol: number, rad: number): [number, number] {
  const [A, D, B, E, C, F] = w
  return [A * kol + B * rad + C, D * kol + E * rad + F]
}

/** Et sted i bildet gjennom plasseringen, til projeksjonens meter. */
function viaPlassering(pl: ReturnType<typeof plasserMedWorldfil>, px: number, py: number) {
  const mm = pikselTilMm(pl, px, py)
  return mmToWorld(mm.x, mm.y, pl.ramme)
}

const størrelse = { bredde: 4000, høyde: 3000 }

describe('lesWorldfil', () => {
  it('leser seks tall, med CRLF og desimalkomma', () => {
    expect(lesWorldfil('0.5\r\n0\r\n0\r\n-0.5\r\n598000.25\r\n6643999.75\r\n')).toEqual([
      0.5, 0, 0, -0.5, 598000.25, 6643999.75,
    ])
    expect(lesWorldfil('0,5\n0\n0\n-0,5\n1\n2')).toEqual([0.5, 0, 0, -0.5, 1, 2])
  })

  it('avviser det som ikke er en world-fil', () => {
    expect(lesWorldfil('')).toBeNull()
    expect(lesWorldfil('1\n2\n3\n4\n5')).toBeNull()
    expect(lesWorldfil('a\n0\n0\n-1\n0\n0')).toBeNull()
    expect(lesWorldfil('0\n0\n0\n0\n5\n5')).toBeNull()
  })

  it('leser det appen selv skriver', () => {
    const georef = georefFromMap({ easting: 600000, northing: 6640000, scale: 10000, code: 25832, grivation: 2 })!
    const proj = tilProjeksjon(georef)!
    const tekst = worldfil(proj.affin, { minX: 0, maxY: 300 }, 10)
    expect(lesWorldfil(tekst)).toHaveLength(6)
  })
})

describe('filnavn', () => {
  it('kjenner igjen world-filer', () => {
    for (const n of ['kart.pgw', 'KART.JGW', 'kart.wld', 'kart.pngw', 'kart.jpgw']) {
      expect(erWorldfilnavn(n)).toBe(true)
    }
    expect(erWorldfilnavn('kart.png')).toBe(false)
    expect(erWorldfilnavn('kart.prj')).toBe(false)
  })

  it('gir samme stamme til bildet og filene ved siden av', () => {
    expect(filstamme('Skogen.png')).toBe('skogen')
    expect(filstamme('Skogen.pgw')).toBe('skogen')
    expect(filstamme('skogen.png.wld')).toBe('skogen')
    expect(filstamme('skogen.prj')).toBe('skogen')
    expect(filstamme('mappe/skogen.v2.jpg')).toBe('skogen.v2')
  })
})

describe('epsgFraPrj', () => {
  it('leser det appen selv skriver', () => {
    for (const kode of [25832, 25833, 25835, 32633, 32733]) {
      expect(epsgFraPrj(prjFil(kode)!)).toBe(kode)
    }
  })

  it('tar EPSG-koden til projeksjonen, ikke til datum', () => {
    const wkt =
      'PROJCS["ETRS89 / UTM zone 33N",GEOGCS["ETRS89",DATUM["European_Terrestrial_Reference_System_1989",' +
      'SPHEROID["GRS 1980",6378137,298.257222101,AUTHORITY["EPSG","7019"]],AUTHORITY["EPSG","6258"]],' +
      'AUTHORITY["EPSG","4258"]],PROJECTION["Transverse_Mercator"],UNIT["metre",1],AUTHORITY["EPSG","25833"]]'
    expect(epsgFraPrj(wkt)).toBe(25833)
  })

  it('kjenner sonen på navnet når koden mangler', () => {
    expect(epsgFraPrj('PROJCS["EUREF89 UTM sone 32",GEOGCS["EUREF89"]]')).toBe(25832)
    expect(epsgFraPrj('PROJCS["WGS 84 / UTM zone 33N",GEOGCS["WGS 84"]]')).toBe(32633)
  })

  it('gir null for koordinatsystemer appen ikke regner i', () => {
    expect(epsgFraPrj('GEOGCS["WGS 84",DATUM["WGS_1984"]]')).toBeNull()
    expect(epsgFraPrj('PROJCS["ETRS89 / NTM zone 10",GEOGCS["ETRS89"],AUTHORITY["EPSG","5110"]]')).toBeNull()
    expect(epsgFraPrj('ikke wkt')).toBeNull()
  })
})

describe('plasserMedWorldfil', () => {
  it('fører hjørnene og midten dit world-fila sier, nordvendt', () => {
    // 0,5 m per piksel, øvre venstre piksel med midten i (598000,25; 6643999,75).
    const w: Worldtall = [0.5, 0, 0, -0.5, 598000.25, 6643999.75]
    const pl = plasserMedWorldfil(w, størrelse, 10000, 25832)
    expect(pl.ramme.code).toBe(25832)
    expect(pl.ramme.scale).toBe(10000)
    expect(pl.ramme.grivation).toBeCloseTo(0, 10)
    expect(pl.punkter).toEqual([])
    // Nedre venstre hjørne er origo.
    expect(pl.hjørner[3].x).toBeCloseTo(0, 6)
    expect(pl.hjørner[3].y).toBeCloseTo(0, 6)
    // 4000 px · 0,5 m = 2000 m = 200 mm på 1:10 000.
    expect(pl.hjørner[1].x).toBeCloseTo(200, 6)
    expect(pl.hjørner[1].y).toBeCloseTo(150, 6)
    for (const [kol, rad] of [[0, 0], [3999, 0], [0, 2999], [1234, 2345]]) {
      const [e, n] = viaPlassering(pl, kol + 0.5, rad + 0.5)
      const [we, wn] = gjennom(w, kol, rad)
      expect(e).toBeCloseTo(we, 4)
      expect(n).toBeCloseTo(wn, 4)
    }
    expect(viaPlassering(pl, 0, 0)[0]).toBeCloseTo(598000, 6)
    expect(viaPlassering(pl, 0, 0)[1]).toBeCloseTo(6644000, 6)
  })

  it('tar med dreining og ulik pikselstørrelse', () => {
    const v = (3 * Math.PI) / 180
    const w: Worldtall = [
      0.4 * Math.cos(v),
      0.4 * Math.sin(v),
      0.42 * Math.sin(v),
      -0.42 * Math.cos(v),
      310000,
      6950000,
    ]
    const pl = plasserMedWorldfil(w, størrelse, 7500, 25833)
    expect(pl.ramme.grivation).toBeCloseTo(-3, 8)
    for (const [kol, rad] of [[0, 0], [3999, 0], [0, 2999], [3999, 2999], [17, 2020]]) {
      const [e, n] = viaPlassering(pl, kol + 0.5, rad + 0.5)
      const [we, wn] = gjennom(w, kol, rad)
      expect(e).toBeCloseTo(we, 4)
      expect(n).toBeCloseTo(wn, 4)
    }
  })

  it('går fram og tilbake med world-fila appen skriver', () => {
    const w: Worldtall = [0.3, 0.02, 0.02, -0.3, 600100, 6640200]
    const pl = plasserMedWorldfil(w, størrelse, 10000, 25832)
    const proj = tilProjeksjon(georefFromMap(pl.ramme)!)!
    const [vt, ht] = pl.hjørner
    const skala = størrelse.bredde / Math.hypot(ht.x - vt.x, ht.y - vt.y)
    const tilbake = lesWorldfil(worldfil(proj.affin, { minX: 0, maxY: vt.y }, skala))!
    tilbake.forEach((t, i) => expect(t).toBeCloseTo(w[i], 4))
  })

  it('holder millimeteren en løypefil har gitt bildet', () => {
    const w: Worldtall = [0.5, 0, 0, -0.5, 598000, 6644000]
    const pl = plasserMedWorldfil(w, størrelse, 10000, 25832, 254)
    expect(rasterDpi(pl)).toBeCloseTo(254, 8)
    // 0,1 mm per piksel og 0,5 m per piksel er 1:5000.
    expect(pl.ramme.scale).toBeCloseTo(5000, 8)
  })

  it('avviser world-filer i grader, speilvendte og ukjente koordinatsystemer', () => {
    expect(() => plasserMedWorldfil([0.00001, 0, 0, -0.00001, 10.7, 59.9], størrelse, 10000, 25832)).toThrow(/meter/)
    expect(() => plasserMedWorldfil([0.5, 0, 0, 0.5, 598000, 6644000], størrelse, 10000, 25832)).toThrow(/speilvendt/)
    expect(() => plasserMedWorldfil([0.5, 0, 0, -0.5, 598000, 6644000], størrelse, 10000, 5110)).toThrow(/støttes ikke/)
    expect(() => plasserMedWorldfil([0.5, 0, 0, -0.5, 598000, 6644000], størrelse, 0, 25832)).toThrow(/målestokk/)
  })
})
