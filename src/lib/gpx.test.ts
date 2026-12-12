import { describe, expect, it } from 'vitest'
import { byggGpx, gpxFilnavn, gpxPunkter } from './gpx'
import { haversineM } from './geo'
import type {
  Control,
  ControlStatus,
  DescriptionEntry,
  ProjectedGeoref,
} from './types'

/** Et georeferert kart i UTM-sone 32, målestokk 1:10 000, uten dreining. */
const georef: ProjectedGeoref = {
  kind: 'projeksjon',
  epsg: 25832,
  easting: 450000,
  northing: 6470000,
  scale: 10000,
  grivation: 0,
}

const post = (
  id: string,
  x: number,
  y: number,
  descriptions: DescriptionEntry[] = [],
): Control => ({ id, kind: 'normal', code: id, x, y, descriptions })

const statuser = (...rader: ControlStatus[]) =>
  new Map(rader.map((r) => [r.controlId, r]))

describe('veipunkter fra poster', () => {
  it('setter postkoden som navn og beskrivelsen som detalj', () => {
    const punkter = gpxPunkter(
      [post('31', 0, 0, [{ box: 'D', ref: '1.9' }])],
      new Map(),
      georef,
    )
    expect(punkter).toHaveLength(1)
    expect(punkter[0].navn).toBe('31')
    expect(punkter[0].beskrivelse).toBe('Kolle')
  })

  it('regner kartmillimeter om til posisjonen posten står på', () => {
    // 100 mm på 1:10 000 er 1 km nordover i terrenget. Målt i terrenget slår
    // både UTM-projeksjonens forvrengning og haversinens kulejord inn, som i
    // geo.test.ts — under en prosent avvik er ventet.
    const [ved0, nord] = gpxPunkter(
      [post('31', 0, 0), post('32', 0, 100)],
      new Map(),
      georef,
    )
    expect(
      Math.abs(haversineM(ved0.lat, ved0.lon, nord.lat, nord.lon) - 1000) /
        1000,
    ).toBeLessThan(0.01)
    expect(nord.lat).toBeGreaterThan(ved0.lat)
  })

  it('bruker koden og stedet posten faktisk har fått i felt', () => {
    // Den som setter ut retter koden på stedet og drar ringen dit enheten
    // henger. Klokka skal peke på det som er der, ikke på planen.
    const [punkt] = gpxPunkter(
      [post('31', 0, 0)],
      statuser({
        controlId: '31',
        state: 'utsatt',
        code: '13',
        adjusted: { x: 0, y: 100 },
      }),
      georef,
    )
    expect(punkt.navn).toBe('13')
    const [plan] = gpxPunkter([post('31', 0, 0)], new Map(), georef)
    expect(
      Math.abs(haversineM(plan.lat, plan.lon, punkt.lat, punkt.lon) - 1000) /
        1000,
    ).toBeLessThan(0.01)
  })

  it('tar med beskrivelsen som er rettet i felt', () => {
    const [punkt] = gpxPunkter(
      [post('31', 0, 0, [{ box: 'D', ref: '1.9' }])],
      statuser({
        controlId: '31',
        state: 'utsatt',
        descriptions: [{ box: 'D', ref: '1.3' }],
      }),
      georef,
    )
    expect(punkt.beskrivelse).toBe('Søkk')
  })

  it('gir start og mål en kode og et ord, ikke bare en bokstav', () => {
    const punkter = gpxPunkter(
      [
        { id: 's', kind: 'start', x: 0, y: 0, descriptions: [] },
        { id: 'm', kind: 'finish', x: 1, y: 0, descriptions: [] },
      ],
      new Map(),
      georef,
    )
    expect(punkter[0].navn).toBe('S1')
    expect(punkter[0].beskrivelse).toContain('Start')
    expect(punkter[1].navn).toBe('F1')
    expect(punkter[1].beskrivelse).toContain('Mål')
  })
})

describe('gpx-dokumentet', () => {
  const meta = { navn: 'Sommercup', tid: '2026-07-30T09:00:00.000Z' }

  it('skriver ett veipunkt per post, med navn, detalj og symbol', () => {
    const gpx = byggGpx(
      gpxPunkter(
        [post('31', 0, 0, [{ box: 'D', ref: '1.9' }])],
        new Map(),
        georef,
      ),
      meta,
    )
    expect(gpx).toContain('<gpx version="1.1"')
    expect(gpx).toContain('xmlns="http://www.topografix.com/GPX/1/1"')
    expect(gpx.match(/<wpt /g)).toHaveLength(1)
    expect(gpx).toContain('<name>31</name>')
    expect(gpx).toContain('<desc>Kolle</desc>')
    expect(gpx).toContain('<sym>Flag, Blue</sym>')
    expect(gpx).toContain('<name>Sommercup</name>')
  })

  it('lar posisjonen stå med centimeteroppløsning', () => {
    const gpx = byggGpx(gpxPunkter([post('31', 0, 0)], new Map(), georef), meta)
    // Sju desimaler: nok til at avrundingen ikke flytter posten, ikke så mange
    // at fila utgir seg for å være nøyaktigere enn kalibreringen.
    expect(gpx).toMatch(/<wpt lat="\d+\.\d{7}" lon="\d+\.\d{7}">/)
  })

  it('lar tegn som ville brutt xml-en stå trygt', () => {
    const punkter = gpxPunkter([post('31', 0, 0)], new Map(), georef)
    punkter[0].notat = 'stein & "kløft" < 5 m'
    const gpx = byggGpx(punkter, { ...meta, navn: 'Kløfta & Vestheiene' })
    expect(gpx).toContain('<cmt>stein &amp; &quot;kløft&quot; &lt; 5 m</cmt>')
    expect(gpx).toContain('<name>Kløfta &amp; Vestheiene</name>')
  })

  it('utelater kommentaren når posten ikke har notat', () => {
    const gpx = byggGpx(gpxPunkter([post('31', 0, 0)], new Map(), georef), meta)
    expect(gpx).not.toContain('<cmt>')
  })

  it('gir en fil uten poster som fortsatt er gyldig gpx', () => {
    const gpx = byggGpx([], meta)
    expect(gpx).toContain('</gpx>')
    expect(gpx).not.toContain('<wpt')
  })
})

describe('filnavn', () => {
  const event = { eventDate: '2026-09-12', title: 'Sommercup' }

  it('starter med dato og arrangement, så filene sorterer seg selv', () => {
    expect(gpxFilnavn(event)).toBe('2026-09-12 Sommercup poster.gpx')
  })

  it('tar med løypenavnet når eksporten gjelder én løype', () => {
    expect(gpxFilnavn(event, 'H21')).toBe('2026-09-12 Sommercup poster H21.gpx')
  })

  it('fjerner tegn som ikke kan stå i et filnavn', () => {
    expect(gpxFilnavn({ ...event, title: 'Cup: 2/3' })).toBe(
      '2026-09-12 Cup 23 poster.gpx',
    )
  })
})
