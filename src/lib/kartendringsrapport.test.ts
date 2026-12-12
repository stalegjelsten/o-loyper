import { describe, expect, it } from 'vitest'
import {
  FLATEOBJEKT,
  LINJEOBJEKT,
  PUNKTOBJEKT,
  type Kartendringer,
  type Kartobjekt,
  type Kartpunkt,
} from './kartobjekt'
import {
  endringerGeoJson,
  endringerGpx,
  endringsposter,
  hvaEndret,
  kartkommentarer,
  kartversjonFor,
  midtpunkt,
  posttittel,
  størrelse,
  symbolnavnFra,
  type Rapportvalg,
} from './kartendringsrapport'
import { brukket, kartendringsPdf } from './trykk/kartendringsPdf'
import type { Annotation } from './annotations'

const p = (x: number, y: number, xf = 0, yf = 0): Kartpunkt => ({ x, y, xf, yf })

const STI: Kartobjekt = {
  nøkkel: 4,
  sym: 506000,
  type: LINJEOBJEKT,
  ang: 0,
  punkter: [p(0, 0), p(1000, 0), p(1000, 500)],
}
const STEIN: Kartobjekt = { nøkkel: 7, sym: 204000, type: PUNKTOBJEKT, ang: 0, punkter: [p(300, 300)] }
const MYR: Kartobjekt = {
  nøkkel: -1,
  sym: 308000,
  type: FLATEOBJEKT,
  ang: 0,
  punkter: [p(0, 0), p(200, 0), p(200, 100), p(0, 100)],
}

const navn = symbolnavnFra([
  { symNum: 506000, number: '506.0', description: 'Liten sti' },
  { symNum: 204000, description: 'Stein' },
])

const endringer: Kartendringer = {
  basis: 'rev-1',
  nye: [MYR],
  endret: [{ før: STEIN, etter: { ...STEIN, punkter: [p(400, 300)] } }],
  slettet: [STI],
}

const valg: Rapportvalg = {
  tittel: 'Prøveløp <2026>',
  målestokk: 10000,
  navn,
  // Ett kartmillimeter er en tusendels grad, så tallene er lette å lese.
  tilWgs84: (x, y) => ({ lat: 58 + y / 1000, lon: 8 + x / 1000 }),
  tid: '2026-12-06T12:00:00Z',
}

describe('endringsposter', () => {
  it('nummererer fortløpende, eldste versjon først og slettede først i hver', () => {
    const poster = endringsposter([
      { n: 3, endringer: { ...endringer, endret: [], slettet: [] } },
      { n: 2, endringer },
    ])
    expect(poster.map((q) => [q.nr, q.versjon, q.slag])).toEqual([
      [1, 2, 'slettet'],
      [2, 2, 'endret'],
      [3, 2, 'ny'],
      [4, 3, 'ny'],
    ])
  })
})

describe('beskrivelsene', () => {
  it('navngir symbolet, og faller tilbake på nummeret', () => {
    expect(navn(506000)).toBe('506.0 Liten sti')
    expect(navn(204000)).toBe('204.0 Stein')
    expect(navn(308001)).toBe('308.1')
    expect(posttittel(endringsposter([{ n: 2, endringer }])[0]!, navn)).toBe('Slettet: 506.0 Liten sti')
  })

  it('måler lengde og areal i terrenget', () => {
    expect(størrelse(STI, 10000)).toBe('Linje, 150 m')
    expect(størrelse(MYR, 10000)).toBe('Flate, 200 m²')
    expect(størrelse(STEIN, 10000)).toBe('Punkt')
  })

  it('sier hva som skiller før og etter', () => {
    expect(hvaEndret(STEIN, { ...STEIN, punkter: [p(400, 300)] }, 10000, navn)).toBe('Flyttet 10 m')
    expect(hvaEndret(STI, { ...STI, sym: 204000 }, 10000, navn)).toBe(
      'Symbol byttet fra 506.0 Liten sti til 204.0 Stein',
    )
    expect(hvaEndret(STI, { ...STI, punkter: [p(0, 0), p(900, 50), p(1000, 500)] }, 10000, navn)).toBe(
      'Formen endret (1 av 3 punkter flyttet)',
    )
    expect(hvaEndret(STI, { ...STI, punkter: STI.punkter.slice(0, 2) }, 10000, navn)).toBe(
      'Formen endret (3 punkter før, 2 etter)',
    )
  })

  it('finner midten av en linje langs linja', () => {
    expect(midtpunkt(STI)).toEqual({ x: 750, y: 0 })
    expect(midtpunkt(MYR)).toEqual({ x: 100, y: 50 })
    expect(midtpunkt(STEIN)).toEqual({ x: 300, y: 300 })
  })
})

describe('endringerGeoJson', () => {
  it('har før og etter for et endret objekt, og riktig geometri', () => {
    const json = JSON.parse(endringerGeoJson(endringsposter([{ n: 2, endringer }]), valg))
    expect(json.features.map((f: { properties: { nr: number; tilstand: string } }) => [f.properties.nr, f.properties.tilstand])).toEqual([
      [1, 'før'],
      [2, 'før'],
      [2, 'etter'],
      [3, 'etter'],
    ])
    expect(json.features[0].geometry).toEqual({
      type: 'LineString',
      coordinates: [
        [8, 58],
        [8.01, 58],
        [8.01, 58.005],
      ],
    })
    expect(json.features[0].properties).toMatchObject({
      endring: 'slettet',
      symbol: '506.0',
      symbolnavn: '506.0 Liten sti',
      kartversjon: 2,
    })
    expect(json.features[2].geometry).toEqual({ type: 'Point', coordinates: [8.004, 58.003] })
    const flate = json.features[3].geometry
    expect(flate.type).toBe('Polygon')
    // Ringen er lukket.
    expect(flate.coordinates[0][0]).toEqual(flate.coordinates[0][4])
  })
})

describe('tynningen', () => {
  it('lar en bue bli noen titalls punkter, ikke flere hundre', () => {
    const bue: Kartobjekt = {
      nøkkel: -2,
      sym: 506000,
      type: LINJEOBJEKT,
      ang: 0,
      punkter: [p(0, 0), p(0, 550, 1), p(450, 1000, 2), p(1000, 1000)],
    }
    const json = JSON.parse(
      endringerGeoJson(endringsposter([{ n: 2, endringer: { basis: '', nye: [bue], endret: [], slettet: [] } }]), valg),
    )
    const linje = json.features[0].geometry.coordinates
    expect(linje.length).toBeGreaterThan(8)
    expect(linje.length).toBeLessThan(40)
    expect(linje[0]).toEqual([8, 58])
    expect(linje[linje.length - 1]).toEqual([8.01, 58.01])
  })
})

describe('endringerGpx', () => {
  it('har et veipunkt per endring og spor for linjer og flater', () => {
    const gpx = endringerGpx(endringsposter([{ n: 2, endringer }]), valg)
    expect(gpx.match(/<wpt /g)).toHaveLength(3)
    expect(gpx.match(/<trk>/g)).toHaveLength(2)
    expect(gpx).toContain('<name>1 Slettet: 506.0 Liten sti</name>')
    expect(gpx).toContain('<wpt lat="58.0000000" lon="8.0075000">')
    expect(gpx).toContain('Kartendringer Prøveløp &lt;2026&gt;')
    // Veipunktene står foran sporene, slik skjemaet krever.
    expect(gpx.lastIndexOf('<wpt ')).toBeLessThan(gpx.indexOf('<trk>'))
  })
})

describe('kartendringsPdf', () => {
  it('lager en oversikt og én side per to endringer', async () => {
    const tomt = { objects: [], symbols: [], colors: [] }
    const pdf = await kartendringsPdf({
      tittel: 'Prøveløp',
      undertittel: 'kart.ocd',
      poster: endringsposter([{ n: 2, endringer }]),
      kart: () => tomt,
      gjeldende: tomt,
      målestokk: 10000,
      navn,
    })
    const tekst = new TextDecoder('latin1').decode(pdf)
    expect(tekst.startsWith('%PDF')).toBe(true)
    expect(tekst.match(/\/Type \/Page\b/g)).toHaveLength(3)
  })

  it('nekter uten endringer', async () => {
    await expect(
      kartendringsPdf({ tittel: '', undertittel: '', poster: [], gjeldende: { objects: [], symbols: [], colors: [] }, kart: () => ({ objects: [], symbols: [], colors: [] }), målestokk: 10000, navn }),
    ).rejects.toThrow(/ingen kartendringer/)
  })
})

describe('kommentarer som gjelder kartet', () => {
  const lapp = (felt: Partial<Annotation>): Annotation => ({
    id: 'a',
    eventId: 'e',
    geometry: { kind: 'lapp', at: { x: 5, y: 3 } },
    text: 'Stien finnes ikke',
    by: 'Kari',
    at: '2026-12-01T10:00:00Z',
    status: 'åpen',
    replies: [],
    ...felt,
  })
  const lapper = [
    lapp({ id: 'uten' }),
    lapp({ id: 'slettet', kategori: 'kart', deletedAt: '2026-12-02T10:00:00Z' }),
    lapp({
      id: 'pil',
      kategori: 'kart',
      at: '2026-12-03T10:00:00Z',
      geometry: { kind: 'pil', from: { x: 0, y: 0 }, to: { x: 10, y: 5 } },
      text: 'Steinen står her',
    }),
    lapp({ id: 'lapp', kategori: 'kart', replies: [{ text: 'Enig', by: 'Ola', at: '2026-12-02T08:00:00Z' }] }),
  ]

  it('tar bare med de som er merket, eldste først, nummerert videre', () => {
    const k = kartkommentarer(lapper, 4)
    expect(k.map((q) => [q.nr, q.tekst])).toEqual([
      [4, 'Stien finnes ikke'],
      [5, 'Steinen står her'],
    ])
    expect(k[0]!.svar).toEqual(['Ola: Enig'])
    expect(k[1]).toMatchObject({ pil: true, ved: { x: 10, y: 5 } })
  })

  it('står i GeoJSON og GPX etter endringene', () => {
    const poster = endringsposter([{ n: 2, endringer }])
    const k = kartkommentarer(lapper, poster.length + 1)
    const json = JSON.parse(endringerGeoJson(poster, valg, k))
    const siste = json.features.slice(-2)
    expect(siste[0].properties).toMatchObject({ nr: 4, endring: 'kommentar', tekst: 'Stien finnes ikke\nOla: Enig', av: 'Kari' })
    expect(siste[0].geometry).toEqual({ type: 'Point', coordinates: [8.005, 58.003] })
    expect(siste[1].geometry.type).toBe('LineString')
    const gpx = endringerGpx(poster, valg, k)
    expect(gpx).toContain('<name>4 Stien finnes ikke</name>')
    expect(gpx.match(/<wpt /g)).toHaveLength(5)
    expect(gpx.match(/<trk>/g)).toHaveLength(3)
    expect(gpx.lastIndexOf('<wpt ')).toBeLessThan(gpx.indexOf('<trk>'))
  })

  it('kommer i PDF-en også uten kartendringer', async () => {
    const tomt = { objects: [], symbols: [], colors: [] }
    const pdf = await kartendringsPdf({
      tittel: 'Prøveløp',
      undertittel: '',
      poster: [],
      kommentarer: kartkommentarer(lapper),
      kart: () => tomt,
      gjeldende: tomt,
      målestokk: 10000,
      navn,
    })
    expect(new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g)).toHaveLength(2)
  })

  it('vet hvilken kartversjon lappen ble skrevet på', () => {
    const versjoner = [
      { id: 'k2', at: '2026-12-02T09:00:00Z' },
      { id: 'k1', at: '2026-11-20T09:00:00Z' },
      { id: 'k3', at: '2026-12-04T09:00:00Z' },
    ]
    // Husket på lappen: den gjelder, uansett tid.
    expect(kartversjonFor(lapp({ kartRevisionId: 'k1', at: '2026-12-05T00:00:00Z' }), versjoner)).toBe('k1')
    // Ellers den nyeste som fantes da lappen ble skrevet.
    expect(kartversjonFor(lapp({ at: '2026-12-03T10:00:00Z' }), versjoner)).toBe('k2')
    expect(kartversjonFor(lapp({ skrevet: '2026-11-25T10:00:00Z', at: '2026-12-05T00:00:00Z' }), versjoner)).toBe('k1')
    // Eldre enn alle: den første.
    expect(kartversjonFor(lapp({ at: '2026-01-01T00:00:00Z' }), versjoner)).toBe('k1')
    expect(kartversjonFor(lapp({}), [])).toBeUndefined()
    expect(kartkommentarer(lapper, 1, versjoner).map((k) => k.kartversjon)).toEqual(['k1', 'k2'])
  })

  it('tegner kommentaren på kartet den ble skrevet på', async () => {
    const tomt = { objects: [], symbols: [], colors: [] }
    const spurt: string[] = []
    const pdf = await kartendringsPdf({
      tittel: 'Prøveløp',
      undertittel: '',
      poster: [],
      kommentarer: kartkommentarer(lapper, 1, [{ id: 'k1', at: '2026-11-01T00:00:00Z' }]),
      kart: () => tomt,
      gjeldende: tomt,
      kommentarkart: (k) => {
        spurt.push(k.kartversjon!)
        return { kart: tomt, n: 1 }
      },
      målestokk: 10000,
      navn,
    })
    expect(spurt).toEqual(['k1', 'k1'])
    expect(new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g)).toHaveLength(2)
  })

  it('viser en løst kommentar på kartet da og kartet nå', async () => {
    const tomt = { objects: [], symbols: [], colors: [] }
    // Teller hvor mange ganger kartet som er i bruk, tegnes.
    const lesninger = async (løst: boolean) => {
      let n = 0
      const nå = { get objects() { n++; return [] }, symbols: [], colors: [] }
      await kartendringsPdf({
        tittel: 'Prøveløp',
        undertittel: '',
        poster: [],
        kommentarer: kartkommentarer([lapper[2]!], 1, [{ id: 'k1', at: '2026-11-01T00:00:00Z' }])
          .map((k) => ({ ...k, løst })),
        kart: () => tomt,
        gjeldende: nå,
        gjeldendeNr: 2,
        kommentarkart: () => ({ kart: tomt, n: 1 }),
        målestokk: 10000,
        navn,
      })
      return n
    }
    expect(await lesninger(true)).toBeGreaterThan(await lesninger(false))
  })

  it('bryter teksten på ord', () => {
    expect(brukket('en to tre fire\nfem', 3, 9)).toEqual(['en to', 'tre fire', 'fem'])
  })
})

describe('kartrettinger', () => {
  const medRetting: Kartendringer = {
    ...endringer,
    rettinger: [{ id: 'r1', kommentar: 'Stien er flyttet, myra er ny', nøkler: [-1, 4] }],
  }

  it('blir én post først i versjonen, og delene står ikke for seg i tillegg', () => {
    const poster = endringsposter([{ n: 2, endringer: medRetting }])
    expect(poster.map((q) => [q.nr, q.slag])).toEqual([
      [1, 'retting'],
      [2, 'endret'],
    ])
    const r = poster[0]!
    expect(r.kommentar).toBe('Stien er flyttet, myra er ny')
    // Det slettede først også inne i rettingen.
    expect(r.deler!.map((d) => d.slag)).toEqual(['slettet', 'ny'])
    expect(posttittel(r, navn)).toBe('Kartretting (2 objekter)')
  })

  it('har med alle delene i GPX og GeoJSON med samme nummer', () => {
    const poster = endringsposter([{ n: 2, endringer: medRetting }])
    const geo = JSON.parse(endringerGeoJson(poster, valg)) as {
      features: { properties: { nr: number; endring: string; kartretting: boolean; kommentar: string | null } }[]
    }
    const iRettingen = geo.features.filter((f) => f.properties.nr === 1)
    expect(iRettingen.map((f) => f.properties.endring).sort()).toEqual(['ny', 'slettet'])
    expect(iRettingen.every((f) => f.properties.kartretting)).toBe(true)
    expect(iRettingen[0]!.properties.kommentar).toBe('Stien er flyttet, myra er ny')
    const gpx = endringerGpx(poster, valg)
    expect(gpx).toContain('<name>1 Stien er flyttet, myra er ny</name>')
    expect(gpx).toContain('<type>Kartretting</type>')
  })

  it('tegnes i PDF-en', async () => {
    const tomt = { objects: [], symbols: [], colors: [] }
    const pdf = await kartendringsPdf({
      tittel: 'Prøveløp',
      undertittel: 'kart.ocd',
      poster: endringsposter([{ n: 2, endringer: medRetting }]),
      kart: () => tomt,
      gjeldende: tomt,
      målestokk: 10000,
      navn,
    })
    // Oversikten og ett ark med de to postene.
    expect(new TextDecoder('latin1').decode(pdf).match(/\/Type \/Page\b/g)).toHaveLength(2)
  })
})
