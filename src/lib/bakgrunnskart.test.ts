import { describe, expect, it } from 'vitest'
import {
  BAKGRUNNSKART,
  NORGE,
  OMTRENTZOOM,
  PUNKTZOOM,
  STANDARD_BAKGRUNNSKART,
  bakgrunnskart,
  byggStil,
  flisUrl,
  flisZoom,
  forelder,
  flishjørner,
  fliserSomDekker,
  lesVisning,
  underlag,
  UNDERLAG,
  flyttTilPosisjonen,
  velgStartvisning,
} from './bakgrunnskart'

describe('kildene', () => {
  it('har ett rasterlag per kilde, med opphav', () => {
    for (const kilde of BAKGRUNNSKART) {
      const stil = byggStil(kilde.id)
      expect(stil.layers).toHaveLength(1)
      const kilder = stil.sources.bakgrunn
      expect(kilder).toMatchObject({ type: 'raster', tiles: kilde.tiles })
      // Opphavet er et krav fra alle tre tjenestene, ikke en høflighet.
      expect(kilde.attribution).not.toBe('')
    }
  })

  it('henter flisene over https, uten nøkkel', () => {
    // Appen er en PWA uten server bak seg: en kilde som krever nøkkel ville
    // enten lekket den eller sluttet å virke.
    for (const kilde of BAKGRUNNSKART) {
      for (const url of kilde.tiles) {
        expect(url.startsWith('https://')).toBe(true)
        expect(url).not.toMatch(/apikey|token|key=/i)
      }
    }
  })

  it('faller tilbake til standardvalget for ukjente id-er', () => {
    // Valget ligger lagret i basen og kan komme fra en eldre versjon.
    expect(bakgrunnskart('finnesikke').id).toBe(STANDARD_BAKGRUNNSKART)
    expect(bakgrunnskart(null).id).toBe(STANDARD_BAKGRUNNSKART)
    expect(bakgrunnskart('topo').id).toBe('topo')
  })
})

describe('startutsnittet', () => {
  it('bruker gjetningen når appen har en, tett nok til å se detaljer', () => {
    const visning = velgStartvisning({ lat: 58.15, lon: 8.0 }, null)
    expect(visning).toEqual({ lat: 58.15, lon: 8.0, zoom: PUNKTZOOM })
  })

  it('går til gjetningen selv om et eldre utsnitt finnes', () => {
    // Det lagrede utsnittet kan være fra et helt annet arrangement.
    const sist = { lat: 63, lon: 11, zoom: 15 }
    expect(velgStartvisning({ lat: 58.15, lon: 8.0 }, sist).lat).toBe(58.15)
  })

  it('faller tilbake til sist brukte utsnitt', () => {
    // Punkt to ligger som regel i samme skog som punkt én.
    const sist = { lat: 63, lon: 11, zoom: 15 }
    expect(velgStartvisning(null, sist)).toEqual(sist)
  })

  it('bruker enhetens egen posisjon når det ikke finnes noe bedre', () => {
    // Ikke tett innpå: appen vet hvor telefonen er, ikke hvor punktet er.
    expect(velgStartvisning(null, null, { lat: 58.15, lon: 8.0 })).toEqual({
      lat: 58.15,
      lon: 8.0,
      zoom: OMTRENTZOOM,
    })
  })

  it('lar sist brukte utsnitt gå foran egen posisjon', () => {
    // Punkt to hører til samme kart som punkt én, uansett hvor man selv er.
    const sist = { lat: 63, lon: 11, zoom: 15 }
    expect(velgStartvisning(null, sist, { lat: 58.15, lon: 8.0 })).toEqual(sist)
  })

  it('viser hele Norge når appen ikke vet noe', () => {
    expect(velgStartvisning(null, null)).toEqual(NORGE)
  })
})

describe('posisjonen som kommer etter at kartet er åpnet', () => {
  const her = { lat: 58.15, lon: 8.0 }

  it('flytter kartet dit når det står på hele Norge', () => {
    const start = velgStartvisning(null, null)
    expect(flyttTilPosisjonen(start, { ...start }, her)).toEqual({ ...her, zoom: OMTRENTZOOM })
    expect(flyttTilPosisjonen(start, { ...start }, null)).toBeNull()
  })

  it('lar kartet stå når brukeren har flyttet det', () => {
    const start = velgStartvisning(null, null)
    expect(flyttTilPosisjonen(start, { ...start, lat: 60 }, her)).toBeNull()
    expect(flyttTilPosisjonen(start, { ...start, zoom: 9 }, her)).toBeNull()
  })

  it('lar kartet stå når appen alt visste hvor det skulle stå', () => {
    const start = velgStartvisning(null, { lat: 59.9, lon: 10.7, zoom: 14 })
    expect(flyttTilPosisjonen(start, { ...start }, her)).toBeNull()
  })
})

describe('lagret utsnitt', () => {
  it('tar imot et helt utsnitt', () => {
    expect(lesVisning({ lat: 58.1, lon: 8.2, zoom: 16 })).toEqual({
      lat: 58.1,
      lon: 8.2,
      zoom: 16,
    })
  })

  it('avviser det som ikke er et utsnitt', () => {
    // Basen er delt med eldre versjoner av appen, og et kart som åpner seg på
    // NaN er et kart som ikke åpner seg.
    expect(lesVisning(null)).toBeNull()
    expect(lesVisning('58.1, 8.2')).toBeNull()
    expect(lesVisning({ lat: 58.1, lon: 8.2 })).toBeNull()
    expect(lesVisning({ lat: NaN, lon: 8.2, zoom: 16 })).toBeNull()
    expect(lesVisning({ lat: 158, lon: 8.2, zoom: 16 })).toBeNull()
    expect(lesVisning({ lat: 58, lon: 208, zoom: 16 })).toBeNull()
  })
})

describe('flisene under orienteringskartet', () => {
  it('setter inn z, x og y i adressen', () => {
    // Kartverket har y før x, OpenStreetMap x før y.
    expect(flisUrl(bakgrunnskart('topo'), { z: 15, x: 17100, y: 9400 })).toBe(
      'https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/15/9400/17100.png',
    )
    expect(flisUrl(bakgrunnskart('osm'), { z: 15, x: 17100, y: 9400 })).toBe(
      'https://tile.openstreetmap.org/15/17100/9400.png',
    )
  })

  it('ber Esri om en feil framfor plassholderbildet der flisene slutter', () => {
    expect(flisUrl(bakgrunnskart('flyfoto'), { z: 19, x: 1, y: 2 })).toBe(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/2/1?blankTile=false',
    )
  })

  it('finner flisa ett nivå opp, som dekker den', () => {
    const f = { z: 17, x: 69757, y: 37945 }
    const opp = forelder(f)!
    expect(opp).toEqual({ z: 16, x: 34878, y: 18972 })
    // Forelderen omslutter barnet.
    const [[bv, bn], , [bø, bs]] = flishjørner(f) as [number, number][]
    const [[fv, fn], , [fø, fs]] = flishjørner(opp) as [number, number][]
    expect(fv).toBeLessThanOrEqual(bv)
    expect(fø).toBeGreaterThanOrEqual(bø)
    expect(fn).toBeGreaterThanOrEqual(bn)
    expect(fs).toBeLessThanOrEqual(bs)
    expect(forelder({ z: 0, x: 0, y: 0 })).toBeNull()
  })

  it('finner flisa et punkt ligger i, og hjørnene omslutter punktet', () => {
    const [f] = fliserSomDekker({ vest: 8.0, sør: 58.15, øst: 8.0, nord: 58.15 }, 15)
    expect(f).toBeDefined()
    const [[v, n], , [ø, s]] = flishjørner(f!) as [number, number][]
    expect(v).toBeLessThanOrEqual(8.0)
    expect(ø).toBeGreaterThan(8.0)
    expect(s).toBeLessThanOrEqual(58.15)
    expect(n).toBeGreaterThan(58.15)
  })

  it('dekker hele området uten hull', () => {
    const fliser = fliserSomDekker({ vest: 7.99, sør: 58.14, øst: 8.01, nord: 58.16 }, 15)
    const xs = new Set(fliser.map((f) => f.x))
    const ys = new Set(fliser.map((f) => f.y))
    expect(fliser).toHaveLength(xs.size * ys.size)
    expect(Math.max(...xs) - Math.min(...xs) + 1).toBe(xs.size)
  })

  it('velger zoomnivået der en flispiksel er omtrent en skjermpiksel', () => {
    // Zoom 16 på 60° nord er 1,19 meter per piksel.
    expect(flisZoom(1.19, 60, 20)).toBe(16)
    // En skjerm med doble piksler vil ha ett nivå skarpere.
    expect(flisZoom(1.19, 60, 20, 2)).toBe(17)
    // Aldri dypere enn kilden har fliser.
    expect(flisZoom(0.01, 60, 19)).toBe(19)
  })
})

describe('MapAnt under orienteringskartet', () => {
  const nett = underlag('mapant').nett

  it('står blant underlagene i kartredigereren, men ikke i dialogene med web-mercator', () => {
    expect(UNDERLAG.map((u) => u.id)).toContain('mapant')
    expect(BAKGRUNNSKART.map((k) => k.id)).not.toContain('mapant')
    expect(underlag('mapant').attribution).toMatch(/MapAnt/)
    expect(underlag('tull').id).toBe(STANDARD_BAKGRUNNSKART)
  })

  it('har raden før kolonnen i adressen, som mapant.no', () => {
    expect(nett.url({ z: 9, x: 206, y: 1675 })).toBe('https://mapant.no/tiles/9/1675/206.png')
  })

  it('finner flisa et punkt ligger i, og hjørnene omslutter punktet', () => {
    // Oslo sentrum ligger i flisa 262–264 km øst, 6648–6650 km nord i UTM 33
    // (sjekket mot mapant.no: Oslo S, Bjørvika og Akerselva).
    const fliser = nett.dekker({ vest: 10.75, sør: 59.91, øst: 10.75, nord: 59.91 }, 9)
    expect(fliser).toEqual([{ z: 9, x: 206, y: 1675 }])
    const h = nett.hjørner(fliser[0]!)
    const lons = h.map((p) => p[0])
    const lats = h.map((p) => p[1])
    expect(Math.min(...lons)).toBeLessThan(10.75)
    expect(Math.max(...lons)).toBeGreaterThan(10.75)
    expect(Math.min(...lats)).toBeLessThan(59.91)
    expect(Math.max(...lats)).toBeGreaterThan(59.91)
  })

  it('deler flisene i fire for hvert nivå, så forelderen omslutter barnet', () => {
    const [barn] = nett.dekker({ vest: 10.75, sør: 59.91, øst: 10.75, nord: 59.91 }, 10)
    const [mor] = nett.dekker({ vest: 10.75, sør: 59.91, øst: 10.75, nord: 59.91 }, 9)
    expect(forelder(barn!)).toEqual(mor)
  })

  it('henter ingenting utenfor området MapAnt har fliser for', () => {
    expect(nett.dekker({ vest: -5, sør: 40, øst: -4, nord: 41 }, 8)).toEqual([])
  })

  it('velger nivået der en flispiksel er omtrent en skjermpiksel', () => {
    // Nivå 10 er knapt én meter per piksel, nivå 9 to.
    expect(nett.zoom(2, 60)).toBe(9)
    expect(nett.zoom(2, 60, 2)).toBe(10)
    expect(nett.zoom(0.1, 60)).toBe(10)
    expect(nett.zoom(5000, 60)).toBe(0)
  })
})
