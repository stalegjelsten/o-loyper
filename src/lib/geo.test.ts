import { describe, expect, it } from 'vitest'
import proj4 from 'proj4'
import {
  fitGeoref,
  formaterDreining,
  forskyvningM,
  gjeldendeGeoref,
  justerGeoref,
  justeringsavvik,
  utenJustering,
  georefRotationDeg,
  georefScale,
  haversineM,
  mmBoksTilWorld,
  mmToSynth,
  papirnord,
  mmToWgs84,
  mmToWorld,
  oppgraderKalibrering,
  utmSone,
  nordISynth,
  projDefinition,
  synthToMm,
  synthToWorld,
  synthZoomFor,
  worldToMm,
  worldToSynth,
  wgs84ToMm,
  type MapCrs,
} from './geo'
import type { CalibrationPoint, ProjectedGeoref } from './types'

const crs: MapCrs = { easting: 450000, northing: 6470000, scale: 10000 }

/**
 * Slik ocad2geojson projiserer et kartobjekt (`ocad-reader/crs.js`):
 *
 *   coord = rotate(coord, -grivation)          // grivasjonen i radianer
 *   [x * scale/100000 + easting, y * ... + northing]
 *
 * Bakgrunnskartet i appen er utgangen fra nettopp den funksjonen, så løypene
 * må regnes om på akkurat samme måte for å havne på samme sted. Skrevet av her
 * med vilje: denne testen skal si fra hvis appens regnestykke skiller lag med
 * bibliotekets, og da duger det ikke å kalle den samme koden.
 */
function somOcad2GeoJson(
  x: number,
  y: number,
  c: MapCrs,
): [number, number] {
  const t = -(((c.grivation ?? 0) * Math.PI) / 180)
  const rx = x * Math.cos(t) - y * Math.sin(t)
  const ry = x * Math.sin(t) + y * Math.cos(t)
  const f = c.scale / 1000
  return [rx * f + c.easting, ry * f + c.northing]
}

describe('kartkoordinater', () => {
  it('regner millimeter til terrengmeter etter målestokken', () => {
    // 1 mm på et 1:10 000-kart er 10 m i terrenget.
    const [x, y] = mmToWorld(100, 50, crs)
    expect(x).toBeCloseTo(450000 + 1000, 6)
    expect(y).toBeCloseTo(6470000 + 500, 6)
  })

  it('legger postene der ocad2geojson legger kartet', () => {
    // Et kart tegnet mot magnetisk nord: papiret står dreid i forhold til
    // rutenettet, og både kartstrekene og postene må dreies likt.
    const dreid: MapCrs = { ...crs, grivation: 4 }
    for (const [x, y] of [
      [0, 0],
      [140, 90],
      [-210, 160],
      [300, -240],
    ]) {
      const [fx, fy] = mmToWorld(x, y, dreid)
      const [ox, oy] = somOcad2GeoJson(x, y, dreid)
      expect(fx).toBeCloseTo(ox, 9)
      expect(fy).toBeCloseTo(oy, 9)
    }
  })

  it('bommer med en meter per grad per 60 meter når dreiningen glemmes', () => {
    // Regnestykket bak feilen som gjorde at postene sto sørvest for kartet:
    // en post 1,4 km ute på et kart med 4° grivasjon havnet 100 m feil.
    const dreid: MapCrs = { ...crs, grivation: 4 }
    const [x, y] = [-100, 100] // 1414 m fra referansepunktet
    const [rx, ry] = mmToWorld(x, y, dreid)
    const [ux, uy] = mmToWorld(x, y, { ...crs, grivation: 0 })
    expect(Math.hypot(ux - rx, uy - ry)).toBeCloseTo(99, 0)
    // Uten dreining havner posten sørvest for der den hører hjemme.
    expect(ux - rx).toBeLessThan(0)
    expect(uy - ry).toBeLessThan(0)
  })

  it('kommer tilbake til millimeteren igjen med dreining', () => {
    const dreid: MapCrs = { ...crs, grivation: 4 }
    const [wx, wy] = mmToWorld(123.4, -56.7, dreid)
    const [x, y] = worldToMm(wx, wy, dreid)
    expect(x).toBeCloseTo(123.4, 9)
    expect(y).toBeCloseTo(-56.7, 9)
  })

  it('regner kart uten oppgitt dreining som udreide', () => {
    // ocad2geojson gir NaN, ikke null, når kartfila mangler parameteren.
    const uten: MapCrs = { ...crs, grivation: Number.NaN }
    expect(mmToWorld(100, 50, uten)).toEqual(mmToWorld(100, 50, crs))
  })

  it('kommer tilbake til utgangspunktet begge veier', () => {
    const [wx, wy] = mmToWorld(123.4, -56.7, crs)
    const [mx, my] = worldToMm(wx, wy, crs)
    expect(mx).toBeCloseTo(123.4, 9)
    expect(my).toBeCloseTo(-56.7, 9)
  })

  it('flytter kartet inn på kloden, så MapLibre kan tegne det', () => {
    // Referansepunktet trekkes fra: uten det havner en UTM-nordverdi på
    // 6,4 millioner meter langt utenfor gyldige breddegrader.
    const [lon, lat] = worldToSynth(crs.easting, crs.northing, crs)
    expect(lon).toBeCloseTo(8.0, 9)
    expect(lat).toBeCloseTo(58.15, 9)
  })

  it('holder én meter i kartet om lag lik én ekte meter', () => {
    // Visningsrommet bruker faste meter per grad framfor en ellipsoide, så
    // målestokk og avstandsmåling i kartet blir riktige på en halv prosent
    // nær. Det holder til å måle strekk, og sparer en reprojisering av hele
    // kartet hver gang kalibreringen endres.
    const [lon0, lat0] = worldToSynth(crs.easting, crs.northing, crs)
    const [lon1, lat1] = worldToSynth(crs.easting, crs.northing + 1000, crs)
    const målt = haversineM(lat0, lon0, lat1, lon1)
    expect(Math.abs(målt - 1000) / 1000).toBeLessThan(0.01)
  })

  it('går fram og tilbake mellom millimeter og visningsrommet', () => {
    const [lon, lat] = mmToSynth(250, -175, crs)
    const [x, y] = synthToMm(lon, lat, crs)
    expect(x).toBeCloseTo(250, 6)
    expect(y).toBeCloseTo(-175, 6)
  })

  it('går fram og tilbake mellom terrengmeter og visningsrommet', () => {
    const [lon, lat] = worldToSynth(451234, 6471234, crs)
    const [x, y] = synthToWorld(lon, lat, crs)
    expect(x).toBeCloseTo(451234, 6)
    expect(y).toBeCloseTo(6471234, 6)
  })
})

describe('papirnord', () => {
  const crs = (grivation: number) => ({
    easting: 450000,
    northing: 6470000,
    scale: 10000,
    code: null,
    name: null,
    grivation,
  })

  it('er null uten grivasjon', () => {
    expect(papirnord(crs(0))).toBeCloseTo(0, 6)
  })

  it('følger grivasjonen, så arket står rett på skjermen', () => {
    expect(papirnord(crs(4.5))).toBeCloseTo(4.5, 1)
    expect(papirnord(crs(-3))).toBeCloseTo(-3, 1)
  })
})

describe('klippeboksen i kartets meter', () => {
  const boks = { minX: -400, minY: -400, maxX: 400, maxY: 400 }
  const hjørner: [number, number][] = [
    [-400, -400],
    [-400, 400],
    [400, -400],
    [400, 400],
  ]

  it('er rektangelet selv når kartet ikke er dreid', () => {
    expect(mmBoksTilWorld(boks, crs)).toEqual({
      minX: 450000 - 4000,
      minY: 6470000 - 4000,
      maxX: 450000 + 4000,
      maxY: 6470000 + 4000,
    })
  })

  it('rommer alle fire hjørnene når kartet har grivasjon', () => {
    // Med bare to motstående hjørner falt de to andre utenfor, og kartet — og
    // postene — ble klippet bort der.
    for (const grivation of [4, -4, 12, -12]) {
      const dreid: MapCrs = { ...crs, grivation }
      const ut = mmBoksTilWorld(boks, dreid)
      for (const [x, y] of hjørner) {
        const [wx, wy] = mmToWorld(x, y, dreid)
        expect(wx).toBeGreaterThanOrEqual(ut.minX)
        expect(wx).toBeLessThanOrEqual(ut.maxX)
        expect(wy).toBeGreaterThanOrEqual(ut.minY)
        expect(wy).toBeLessThanOrEqual(ut.maxY)
      }
    }
  })
})

const utm32 = proj4('+proj=utm +zone=32 +datum=WGS84 +units=m +no_defs', proj4.WGS84)

describe('fitGeoref', () => {
  /**
   * Lager kalibreringspunkter fra en kjent transform i UTM 32N, så fasiten er
   * gitt. Ankeret ligger på sonens midtmeridian, der rutenettets nord er
   * geografisk nord.
   */
  function punkter(
    mm: [number, number][],
    { a, b, tx, ty }: { a: number; b: number; tx: number; ty: number },
    anker = { lat: 58.2, lon: 9 },
  ): CalibrationPoint[] {
    const [e0, n0] = utm32.inverse([anker.lon, anker.lat])
    return mm.map(([x, y]) => {
      const [lon, lat] = utm32.forward([e0 + a * x - b * y + tx, n0 + b * x + a * y + ty])
      return { x, y, lat, lon }
    })
  }

  it('finner igjen en kjent transform fra to punkter', () => {
    // 10 grader dreining, 1:10 000.
    const t = 10 * (Math.PI / 180)
    const s = 10
    const sann = { a: s * Math.cos(t), b: s * Math.sin(t), tx: 0, ty: 0 }
    const g = fitGeoref(punkter([[0, 0], [500, 300]], sann), 10000)

    expect(g.a).toBeCloseTo(sann.a, 4)
    expect(g.b).toBeCloseTo(sann.b, 4)
    expect(g.rmseM).toBeLessThan(0.01)
    // Transformen dreier kartet 10° mot klokka: kartnord (0, 1) havner i
    // (−b, a), altså vest for nord. Rotasjonen oppgis med klokka.
    expect(georefRotationDeg(g)).toBeCloseTo(-10, 2)
    expect(georefScale(g)).toBeCloseTo(10000, 0)
  })

  it('sier «øst for nord» om et kart tegnet mot magnetisk nord med østlig misvisning', () => {
    // Kartnord peker fire grader øst for geografisk nord: et punkt rett opp i
    // kartet ligger litt mot øst i terrenget.
    const r = (4 * Math.PI) / 180
    const lat0 = 58.2
    const lon0 = 8.1
    const g = fitGeoref(
      [
        { x: 0, y: 0, lat: lat0, lon: lon0 },
        {
          x: 0,
          y: 100,
          // Meter per grad på 58,2° nord, på jordellipsoiden.
          lat: lat0 + (1000 * Math.cos(r)) / 111381,
          lon: lon0 + (1000 * Math.sin(r)) / 58803,
        },
      ],
      10000,
    )
    expect(georefRotationDeg(g)).toBeCloseTo(4, 2)
  })

  it('nekter to punkter som er målt inn på samme sted i terrenget', () => {
    expect(() =>
      fitGeoref(
        [
          { x: 0, y: 0, lat: 58.2, lon: 8.1 },
          { x: 100, y: 50, lat: 58.2, lon: 8.1 },
        ],
        10000,
      ),
    ).toThrow(/samme sted i terrenget/)
  })

  it('antar målestokk og manglende dreining med bare ett punkt', () => {
    const g = fitGeoref([{ x: 100, y: 200, lat: 58.2, lon: 8.1 }], 15000)
    // Utenfor midtmeridianen peker rutenettet litt skjevt, så b er ikke null —
    // men kartnord er geografisk nord, og målestokken er den oppgitte.
    expect(Math.hypot(g.a, g.b)).toBeCloseTo(15, 9)
    expect(georefRotationDeg(g)).toBeCloseTo(0, 3)
    expect(g.rmseM).toBeNaN()
    // Punktet skal treffe seg selv.
    const tilbake = mmToWgs84(g, 100, 200)
    expect(tilbake.lat).toBeCloseTo(58.2, 9)
    expect(tilbake.lon).toBeCloseTo(8.1, 9)
  })

  it('bruker flere punkter til å dempe måleusikkerhet', () => {
    const sann = { a: 10, b: 0, tx: 0, ty: 0 }
    const p = punkter([[0, 0], [400, 0], [400, 400], [0, 400]], sann)
    // Litt støy på ett av punktene.
    p[2] = { ...p[2], lat: p[2].lat + 0.00002 }
    const g = fitGeoref(p, 10000)
    expect(g.a).toBeCloseTo(10, 1)
    expect(g.rmseM).toBeGreaterThan(0)
    expect(g.rmseM).toBeLessThan(5)
  })

  it('sier fra når punktene ligger oppå hverandre i kartet', () => {
    const p: CalibrationPoint[] = [
      { x: 100, y: 100, lat: 58.2, lon: 8.1 },
      { x: 100, y: 100, lat: 58.3, lon: 8.2 },
    ]
    expect(() => fitGeoref(p, 10000)).toThrow(/samme sted/)
  })

  it('sier fra når det ikke finnes punkter i det hele tatt', () => {
    expect(() => fitGeoref([], 10000)).toThrow(/minst ett/)
  })
})

describe('georeferering fram og tilbake', () => {
  it('treffer samme punkt gjennom en kalibrering', () => {
    const g = fitGeoref(
      [
        { x: 0, y: 0, lat: 58.2, lon: 8.1 },
        { x: 500, y: 300, lat: 58.23, lon: 8.19 },
      ],
      10000,
    )
    const { lat, lon } = mmToWgs84(g, 321, 123)
    const [x, y] = wgs84ToMm(g, lat, lon)
    expect(x).toBeCloseTo(321, 4)
    expect(y).toBeCloseTo(123, 4)
  })

  it('treffer samme punkt gjennom en projisert georeferering', () => {
    const g: ProjectedGeoref = {
      kind: 'projeksjon',
      epsg: 25832,
      easting: 450000,
      northing: 6470000,
      scale: 10000,
      grivation: 0,
    }
    const { lat, lon } = mmToWgs84(g, 250, -180)
    const [x, y] = wgs84ToMm(g, lat, lon)
    expect(x).toBeCloseTo(250, 3)
    expect(y).toBeCloseTo(-180, 3)
  })

  it('tar hensyn til kartets dreining', () => {
    const rett: ProjectedGeoref = {
      kind: 'projeksjon',
      epsg: 25832,
      easting: 450000,
      northing: 6470000,
      scale: 10000,
      grivation: 0,
    }
    const dreid: ProjectedGeoref = { ...rett, grivation: 5 }
    expect(mmToWgs84(rett, 100, 0).lat).not.toBeCloseTo(
      mmToWgs84(dreid, 100, 0).lat,
      6,
    )
    // Dreiningen skal vise igjen i den utledede rotasjonen, med samme fortegn:
    // grivasjon +5° betyr at kartnord ligger 5° øst for rutenettets nord, og
    // da er kartet dreid 5° med klokka.
    expect(georefRotationDeg(dreid) - georefRotationDeg(rett)).toBeCloseTo(5, 0)
  })

  it('utleder målestokken som kontroll mot den oppgitte', () => {
    // Målingen gjøres i terrenget, så både UTM-projeksjonens forvrengning og
    // de faste meterne per grad slår inn. Under en prosent avvik er ventet —
    // dette er en rimelighetskontroll, ikke en presisjonsmåling.
    const g: ProjectedGeoref = {
      kind: 'projeksjon',
      epsg: 25832,
      easting: 450000,
      northing: 6470000,
      scale: 7500,
      grivation: 0,
    }
    expect(Math.abs(georefScale(g) - 7500) / 7500).toBeLessThan(0.01)
  })
})

describe('geografisk nord i rommet kartet tegnes i', () => {
  // Midt på sentralmeridianen i sone 32, der rutenettets nord er geografisk
  // nord og meridiankonvergensen er null.
  const påMeridianen: ProjectedGeoref = {
    kind: 'projeksjon',
    epsg: 25832,
    easting: 500000,
    northing: 6470000,
    scale: 10000,
    grivation: 0,
  }

  it('er rett opp for et georeferert kart, uansett grivasjon', () => {
    // Grivasjonen er alt lagt inn i kartobjektene, så rommet står etter
    // rutenettet. Et utsnitt dreid med kartets rotasjon sto grivasjonen skjevt.
    for (const grivation of [0, 5, -10]) {
      const g = { ...påMeridianen, grivation }
      const { lat, lon } = mmToWgs84(g, 0, 0)
      expect(nordISynth(g, g, lat, lon)).toBeCloseTo(0, 1)
    }
  })

  it('følger meridiankonvergensen bort fra sentralmeridianen', () => {
    const g = { ...påMeridianen, easting: 400000, grivation: 5 }
    const { lat, lon } = mmToWgs84(g, 0, 0)
    // Vest for meridianen peker geografisk nord øst for rutenettets, og
    // kartets rotasjon er grivasjonen pluss den samme vinkelen med motsatt
    // fortegn.
    const konvergens = georefRotationDeg(g) - 5
    expect(Math.abs(konvergens)).toBeGreaterThan(0.5)
    expect(nordISynth(g, g, lat, lon)).toBeCloseTo(-konvergens, 1)
  })

  it('er kartets rotasjon med motsatt fortegn for et kalibrert kart', () => {
    // Et kart uten georeferering tegnes med papirets nord opp.
    const g = fitGeoref(
      [
        { x: 0, y: 0, lat: 58.2, lon: 8.1 },
        { x: 500, y: 300, lat: 58.23, lon: 8.19 },
      ],
      10000,
    )
    const flatt: MapCrs = { easting: 0, northing: 0, scale: 10000 }
    expect(nordISynth(g, flatt, 58.2, 8.1)).toBeCloseTo(-georefRotationDeg(g), 1)
  })
})

describe('projDefinition', () => {
  it('bygger ETRS89 / UTM av EPSG-koden', () => {
    expect(projDefinition(25832)).toContain('+proj=utm +zone=32')
    expect(projDefinition(25833)).toContain('+zone=33')
  })

  it('bygger WGS84 / UTM nord og sør', () => {
    expect(projDefinition(32632)).toContain('+zone=32')
    expect(projDefinition(32632)).not.toContain('+south')
    expect(projDefinition(32732)).toContain('+south')
  })

  it('sier nei til systemer som trenger egne datumfiler', () => {
    // NGO1948 og liknende utelates med vilje.
    expect(projDefinition(4326)).toBeNull()
    expect(projDefinition(0)).toBeNull()
    expect(projDefinition(27393)).toBeNull()
  })
})

describe('avstand og retning', () => {
  it('måler avstand mellom to posisjoner', () => {
    // Én breddegrad er omtrent 111 km.
    expect(haversineM(58.0, 8.0, 59.0, 8.0)).toBeCloseTo(111195, -2)
    expect(haversineM(58.0, 8.0, 58.0, 8.0)).toBe(0)
  })
})

describe('synthZoomFor', () => {
  it('endrer ingenting på det syntetiske rommets egen breddegrad', () => {
    // Kartutsnittet ligger der, så da stemmer målestokken uten omregning.
    expect(synthZoomFor(16, 58.15)).toBeCloseTo(16, 6)
  })

  it('zoomer inn lengre nord, der webmercator strekker mest', () => {
    // Samme zoom dekker mindre terreng nordover, og utsnittet må følge etter
    // for å vise flyfotoet ved siden av i samme målestokk.
    expect(synthZoomFor(16, 70)).toBeGreaterThan(16)
    expect(synthZoomFor(16, 50)).toBeLessThan(16)
  })

  it('gir samme antall meter per piksel som kartet det følger', () => {
    const meterPerPiksel = (zoom: number, lat: number) =>
      (156543.03 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom
    for (const lat of [50, 58.15, 62, 70]) {
      expect(meterPerPiksel(synthZoomFor(17, lat), 58.15)).toBeCloseTo(
        meterPerPiksel(17, lat),
        6,
      )
    }
  })

  it('tåler breddegrader helt ved polene', () => {
    // Ingen o-kart der, men et tall delt på null ville tatt kartet med seg.
    expect(Number.isFinite(synthZoomFor(16, 90))).toBe(true)
    expect(Number.isFinite(synthZoomFor(16, -90))).toBe(true)
  })
})

describe('justering ved å dra poster på plass', () => {
  const georeferert: ProjectedGeoref = {
    kind: 'projeksjon',
    epsg: 25832,
    easting: 450000,
    northing: 6470000,
    scale: 10000,
    grivation: 3,
  }

  /** En post dratt til posisjonen `mål`. */
  function anker(
    x: number,
    y: number,
    mål: { lat: number; lon: number },
  ): CalibrationPoint {
    return { x, y, lat: mål.lat, lon: mål.lon, kilde: 'kart' }
  }

  it('flytter hele kartet når én post dras, og lar dreiningen stå', () => {
    // Posten ligger 30 m for langt sør, og brukeren drar den nordover.
    const nå = mmToWgs84(georeferert, 100, 200)
    const mål = { lat: nå.lat + 30 / 110574, lon: nå.lon }

    const justert = justerGeoref(georeferert, [anker(100, 200, mål)], 10000)

    // Kartfila er fortsatt fasit for retning og målestokk — ett punkt sier
    // ingenting om dem.
    expect(justert.kind).toBe('projeksjon')
    expect((justert as ProjectedGeoref).grivation).toBe(3)
    expect((justert as ProjectedGeoref).scale).toBe(10000)

    // Posten som ble dratt, treffer der den ble sluppet.
    const truffet = mmToWgs84(justert, 100, 200)
    expect(truffet.lat).toBeCloseTo(mål.lat, 7)
    expect(truffet.lon).toBeCloseTo(mål.lon, 7)

    // Og de andre postene har flyttet seg like mye. Forskyvningen er konstant
    // i projeksjonsplanet, så målt i terrenget spriker den noen centimeter
    // over et kartark — meridiankonvergensen er ikke helt den samme i to
    // hjørner som ligger en mil fra hverandre.
    expect(forskyvningM(georeferert, justert, 900, -700)).toBeCloseTo(30, 0)
  })

  it('får med dreining og målestokk når post nummer to dras', () => {
    // Fasiten: kartet er dreid 7° og litt større enn fila påstår.
    const sann: ProjectedGeoref = {
      ...georeferert,
      easting: georeferert.easting + 40,
      northing: georeferert.northing - 25,
      grivation: 7,
      scale: 10100,
    }
    const ankre = [
      anker(0, 0, mmToWgs84(sann, 0, 0)),
      anker(600, 400, mmToWgs84(sann, 600, 400)),
    ]

    const justert = justerGeoref(georeferert, ankre, 10000) as ProjectedGeoref

    expect(justert.grivation).toBeCloseTo(7, 3)
    expect(justert.scale).toBeCloseTo(10100, 0)
    expect(justert.justering?.avvikM).toBeCloseTo(0, 3)

    // To ankre passer alltid perfekt, og resten av kartet følger med.
    for (const [x, y] of [[0, 0], [600, 400], [-250, 900]]) {
      expect(forskyvningM(sann, justert, x, y)).toBeLessThan(0.1)
    }
  })

  it('jevner ut ankre som er uenige, og sier hvor uenige de er', () => {
    const sann: ProjectedGeoref = { ...georeferert, grivation: 5 }
    const ankre = [
      anker(0, 0, mmToWgs84(sann, 0, 0)),
      anker(600, 0, mmToWgs84(sann, 600, 0)),
      anker(600, 600, mmToWgs84(sann, 600, 600)),
    ]
    // Ett av ankrene er sluppet 20 m feil.
    ankre[2] = { ...ankre[2], lat: ankre[2].lat + 20 / 110574 }

    const justert = justerGeoref(georeferert, ankre, 10000)
    const avvik = justert.justering?.avvikM ?? 0
    expect(avvik).toBeGreaterThan(1)
    expect(avvik).toBeLessThan(20)
  })

  it('beholder kalibreringens retning når bare én post dras', () => {
    const basis = fitGeoref(
      [
        { x: 0, y: 0, lat: 58.2, lon: 8.1 },
        { x: 500, y: 300, lat: 58.23, lon: 8.19 },
      ],
      10000,
    )
    const nå = mmToWgs84(basis, 200, 100)
    const mål = { lat: nå.lat + 25 / 110574, lon: nå.lon }

    const justert = justerGeoref(basis, [anker(200, 100, mål)], 10000)

    expect(justert.kind).toBe('kalibrering')
    // Retningen i rutenettet står urørt. Mot geografisk nord måles den der
    // hvert punkt ligger, og meridiankonvergensen skiller de to stedene, et
    // par kilometer fra hverandre, med noen hundredels grad.
    expect(Math.atan2(justert.kind === 'kalibrering' ? justert.b : 0, justert.kind === 'kalibrering' ? justert.a : 0)).toBeCloseTo(Math.atan2(basis.b, basis.a), 9)
    expect(georefRotationDeg(justert)).toBeCloseTo(georefRotationDeg(basis), 1)
    expect(georefScale(justert)).toBeCloseTo(georefScale(basis), 6)
    const truffet = mmToWgs84(justert, 200, 100)
    expect(truffet.lat).toBeCloseTo(mål.lat, 7)
    expect(truffet.lon).toBeCloseTo(mål.lon, 7)
  })

  it('regner alltid fra kartets egen georeferering, aldri oppå forrige drag', () => {
    const nå = mmToWgs84(georeferert, 100, 200)
    const første = justerGeoref(
      georeferert,
      [anker(100, 200, { lat: nå.lat + 50 / 110574, lon: nå.lon })],
      10000,
    )
    const mål = { lat: nå.lat + 10 / 110574, lon: nå.lon }

    // Drar brukeren posten en gang til, er det den nye plasseringen som
    // gjelder — ikke summen av begge dragene.
    const andre = justerGeoref(første, [anker(100, 200, mål)], 10000)
    const fasit = justerGeoref(georeferert, [anker(100, 200, mål)], 10000)

    expect(forskyvningM(fasit, andre, 700, 400)).toBeLessThan(0.001)
    expect(utenJustering(andre)).toEqual(georeferert)
  })

  it('gir kartets egen georeferering tilbake når ankrene fjernes', () => {
    const nå = mmToWgs84(georeferert, 0, 0)
    const justert = justerGeoref(
      georeferert,
      [anker(0, 0, { lat: nå.lat + 0.001, lon: nå.lon })],
      10000,
    )
    expect(justerGeoref(justert, [], 10000)).toEqual(georeferert)
    expect(utenJustering(justert)).toEqual(georeferert)
  })
})

describe('justeringsavvik', () => {
  const fraKart: ProjectedGeoref = {
    kind: 'projeksjon',
    epsg: 25832,
    easting: 450000,
    northing: 6470000,
    scale: 10000,
    grivation: 3,
  }

  /** En justering som treffer det georefereringen `sann` beskriver. */
  function dratt(sann: ProjectedGeoref, punkter: [number, number][]) {
    const ankre: CalibrationPoint[] = punkter.map(([x, y]) => ({
      x,
      y,
      ...mmToWgs84(sann, x, y),
      kilde: 'kart',
    }))
    return justerGeoref(fraKart, ankre, 10000)
  }

  it('sier ingenting om et kart som bare er flyttet', () => {
    // Et referansepunkt som er satt hundre meter feil er en ren forskyvning,
    // og det er nettopp det kartfila kan ta feil av.
    const flyttet = dratt({ ...fraKart, easting: fraKart.easting + 100 }, [
      [100, 200],
    ])
    const avvik = justeringsavvik(flyttet)!
    expect(avvik.dreidGrader).toBeCloseTo(0, 9)
    expect(avvik.målestokk).toBe(10000)
    expect(avvik.mistenkelig).toBe(false)
  })

  it('sier fra når et georeferert kart blir dreid', () => {
    // Fire graders dreining er ikke et referansepunkt som er satt feil. Det er
    // en grivasjon som blir lest feil.
    const dreid = dratt({ ...fraKart, grivation: 7 }, [
      [0, 0],
      [600, 400],
    ])
    const avvik = justeringsavvik(dreid)!
    expect(avvik.dreidGrader).toBeCloseTo(4, 2)
    expect(avvik.mistenkelig).toBe(true)
  })

  it('sier fra når målestokken blir en annen enn fila oppgir', () => {
    const strukket = dratt({ ...fraKart, scale: 10200 }, [
      [0, 0],
      [600, 400],
    ])
    const avvik = justeringsavvik(strukket)!
    expect(avvik.målestokk).toBeCloseTo(10200, 0)
    expect(avvik.målestokkIFila).toBe(10000)
    expect(avvik.mistenkelig).toBe(true)
  })

  it('godtar det man treffer med fingeren i et flyfoto', () => {
    // En tidels grad og en promille målestokk er innenfor det to drag på et
    // flyfoto rimeligvis bommer med.
    const nesten = dratt({ ...fraKart, grivation: 3.1, scale: 10010 }, [
      [0, 0],
      [600, 400],
    ])
    expect(justeringsavvik(nesten)!.mistenkelig).toBe(false)
  })

  it('måler ikke en håndkalibrering mot en fasit den ikke har', () => {
    // Der er dreining og målestokk brukerens egne målinger. De kan være
    // skjeve, men det finnes ingenting å kalle dem gale i forhold til.
    const basis = fitGeoref(
      [
        { x: 0, y: 0, lat: 58.2, lon: 8.1 },
        { x: 500, y: 300, lat: 58.23, lon: 8.19 },
      ],
      10000,
    )
    const nå = mmToWgs84(basis, 200, 100)
    const justert = justerGeoref(
      basis,
      [{ x: 200, y: 100, lat: nå.lat + 0.001, lon: nå.lon, kilde: 'kart' }],
      10000,
    )
    expect(justeringsavvik(justert)).toBeNull()
  })

  it('gir null for en georeferering uten justering', () => {
    expect(justeringsavvik(fraKart)).toBeNull()
  })
})

describe('justeringsavvik uten grivasjon i basisen', () => {
  it('leser en manglende grivasjon som null framfor å gi NaN', () => {
    const basis: ProjectedGeoref = {
      kind: 'projeksjon',
      epsg: 25832,
      easting: 450000,
      northing: 6470000,
      scale: 10000,
      grivation: NaN,
    }
    const justert = justerGeoref(
      basis,
      [{ x: 100, y: 200, ...mmToWgs84({ ...basis, grivation: 0 }, 110, 200), kilde: 'kart' }],
      10000,
    )
    const avvik = justeringsavvik(justert)
    expect(avvik).not.toBeNull()
    expect(avvik!.dreidGrader).toBe(0)
  })
})

describe('formaterDreining', () => {
  it('skriver ut hvilken vei kartet er dreid', () => {
    expect(formaterDreining(3.14)).toBe('3.1° med klokka')
    expect(formaterDreining(-2.06)).toBe('2.1° mot klokka')
  })

  it('kaller en forsvinnende dreining null, uten fortegn', () => {
    expect(formaterDreining(0.01)).toBe('0°')
    expect(formaterDreining(-0.01)).toBe('0°')
  })
})

describe('gjeldendeGeoref', () => {
  const fraKart: ProjectedGeoref = {
    kind: 'projeksjon',
    epsg: 25832,
    easting: 450000,
    northing: 6470000,
    scale: 10000,
    grivation: 4,
  }

  it('bruker kartets egen georeferering når ingenting er lagret', () => {
    expect(gjeldendeGeoref(null, fraKart, 10000)).toEqual(fraKart)
  })

  it('lar en lagret kalibrering gå foran kartfila', () => {
    const målt = fitGeoref(
      [
        { x: 0, y: 0, lat: 58.2, lon: 8.1 },
        { x: 500, y: 300, lat: 58.23, lon: 8.19 },
      ],
      10000,
    )
    expect(gjeldendeGeoref(målt, fraKart, 10000)).toEqual(målt)
  })

  it('leser kartfila på nytt når det lagrede bare var fila regnet om', () => {
    // Slik en lagret georeferering så ut da grivasjonen ble lest i radianer og
    // brukt som grader: praktisk talt ingen dreining. Kartfila er fasit, så
    // den nye utregningen skal gjelde.
    const gammel: ProjectedGeoref = { ...fraKart, grivation: (4 * Math.PI) / 180 }
    expect(gjeldendeGeoref(gammel, fraKart, 10000)).toEqual(fraKart)
  })

  it('tar med postene brukeren har dratt på plass', () => {
    const nå = mmToWgs84(fraKart, 100, 200)
    const mål = { lat: nå.lat + 30 / 110574, lon: nå.lon }
    const ankret: CalibrationPoint = { x: 100, y: 200, ...mål, kilde: 'kart' }

    // Justeringen ble lagret oppå den gamle, feilaktige utregningen.
    const gammel: ProjectedGeoref = { ...fraKart, grivation: (4 * Math.PI) / 180 }
    const lagret = justerGeoref(gammel, [ankret], 10000)

    const gjeldende = gjeldendeGeoref(lagret, fraKart, 10000)!

    // Basisen er kartfila slik den leses nå …
    expect(utenJustering(gjeldende)).toEqual(fraKart)
    // … og ankeret treffer fortsatt der brukeren slapp posten.
    const truffet = mmToWgs84(gjeldende, 100, 200)
    expect(truffet.lat).toBeCloseTo(mål.lat, 7)
    expect(truffet.lon).toBeCloseTo(mål.lon, 7)
  })

  it('holder på det lagrede når kartfila ikke kan georeferere seg selv', () => {
    const målt = fitGeoref([{ x: 0, y: 0, lat: 58.2, lon: 8.1 }], 10000)
    expect(gjeldendeGeoref(målt, null, 10000)).toEqual(målt)
    expect(gjeldendeGeoref(null, null, 10000)).toBeNull()
  })
})

describe('kalibrering i UTM', () => {
  // Tre hus pekt ut i flyfotoet til HOK Cola Cup 3, kilometer fra hverandre.
  const colaCup3: CalibrationPoint[] = [
    { x: -175.14057652372284, y: 187.67470773439854, lat: 58.1048426009323, lon: 7.935234111149384 },
    { x: -86.51046744784689, y: -131.9422054384835, lat: 58.0762508343891, lon: 7.951122082070469 },
    { x: 68.66980347190983, y: 146.65244089011102, lat: 58.10149357321731, lon: 7.976705468332284 },
  ]

  it('finner sonen ut fra lengdegraden', () => {
    expect(utmSone(58.1, 7.9)).toBe(32632)
    expect(utmSone(69.6, 18.9)).toBe(32634)
    expect(utmSone(-33.9, 18.4)).toBe(32734)
  })

  it('lar punkter som er pekt nøyaktig ut, stemme på under en meter', () => {
    // I lokale meter med ekvatorens grader ble avviket fire meter per punkt og
    // målestokken 1:9950 — ingen målestokk kunne rette opp at nord og øst var
    // forkortet ulikt.
    const g = fitGeoref(colaCup3, 10000)
    expect(g.epsg).toBe(32632)
    expect(g.rmseM).toBeLessThan(0.5)
    expect(georefScale(g)).toBeGreaterThan(9990)
    expect(georefScale(g)).toBeLessThan(10010)
  })

  it('regner en gammel kalibrering om fra punktene', () => {
    // Slik den ble lagret før: uten sone, i lokale meter rundt første punkt.
    const gammel = {
      kind: 'kalibrering' as const,
      points: colaCup3,
      a: 9.948671964399873,
      b: 0.15457470341075222,
      tx: 1774.979424617595,
      ty: -1838.48425886085,
      rmseM: 3.669048690577803,
    }
    const ny = oppgraderKalibrering(gammel, 10000)
    expect(ny.kind === 'kalibrering' && ny.epsg).toBe(32632)
    expect(ny.kind === 'kalibrering' && ny.rmseM).toBeLessThan(0.5)
    expect(gjeldendeGeoref(gammel, null, 10000)).toEqual(ny)
    // Den gamle leses fortsatt slik den var ment, om noen skulle trenge det.
    const p = mmToWgs84(gammel, colaCup3[0]!.x, colaCup3[0]!.y)
    expect(haversineM(p.lat, p.lon, colaCup3[0]!.lat, colaCup3[0]!.lon)).toBeLessThan(5)
  })

  it('tar med justeringen når en gammel kalibrering regnes om', () => {
    const gammelBasis = {
      kind: 'kalibrering' as const,
      points: colaCup3.slice(0, 2),
      a: 10,
      b: 0,
      tx: 0,
      ty: 0,
      rmseM: 0,
    }
    const anker = { x: 0, y: 0, lat: 58.09, lon: 7.95 }
    const gammel = { ...gammelBasis, points: [anker], justering: { ankre: [anker], basis: gammelBasis } }
    const ny = oppgraderKalibrering(gammel, 10000)
    expect(ny.justering?.ankre).toEqual([anker])
    expect(ny.justering?.basis.kind === 'kalibrering' && ny.justering.basis.epsg).toBe(32632)
    const p = mmToWgs84(ny, 0, 0)
    expect(haversineM(p.lat, p.lon, anker.lat, anker.lon)).toBeLessThan(0.01)
  })

  it('lar en kalibrering i UTM være', () => {
    const g = fitGeoref(colaCup3, 10000)
    expect(oppgraderKalibrering(g, 10000)).toBe(g)
  })
})
