import {
  type Eiendom,
  eiendommerIKartet,
  lesFriluftslivGeojson,
  lesSkytefeltGml,
  lesTeigerGml,
  merkEiendommer,
  type OffentligOmråde,
  omrissBoks,
  overlapper,
} from '../../src/lib/grunneiere.ts'
import type { Omriss } from '../../src/lib/kartarkiv.ts'

/**
 * Eiendommene innenfor omrisset av et kart, fra Matrikkelen hos Kartverket:
 * WFS-en «Matrikkelen – Eiendomskart Teig», som er åpen og uten nøkkel. Se
 * `src/lib/grunneiere.ts`. Med dem hentes to åpne kartlag som sier noe om
 * at det offentlige har hånd om grunnen: de statlig sikra
 * friluftslivsområdene (Miljødirektoratet) og Forsvarets skyte- og
 * øvingsfelt (Forsvarsbygg), og eiendommene i dem merkes. Svaret holdes et
 * døgn, så samme kart ikke spør hver gang det åpnes.
 */

export const TEIG_WFS = 'https://wfs.geonorge.no/skwms1/wfs.matrikkelen-eiendomskart-teig'
export const FRILUFTSLIV_ARCGIS =
  'https://kart3.miljodirektoratet.no/arcgis/rest/services/friluftsliv_statlig_sikra/MapServer/0/query'
export const SKYTEFELT_WFS = 'https://wfs.geonorge.no/skwms1/wfs.forsvarets_skyteogovingsfelt'
/** Flest teiger i ett svar. Et sentrum på 2 × 2 km har rundt tusen. */
export const MAKS_TEIGER = 4000
const LEVETID_MS = 24 * 60 * 60 * 1000
const MAKS_LAGRET = 30

export interface Eiendomssvar {
  eiendommer: Eiendom[]
  /** Kartverket hadde flere teiger enn `MAKS_TEIGER` i området, og lista er ikke hel. */
  avkortet: boolean
  /** De offentlige områdene i kartet, klippet til det som går inn i omrisset. */
  områder: OffentligOmråde[]
  /** Kartlagene som ikke svarte; eiendommene er da ikke merket. */
  områdefeil: string[]
}

export class Eiendomshenter {
  #fetch: typeof fetch
  #nå: () => number
  #lager = new Map<string, { svar: Eiendomssvar; tid: number }>()

  constructor(oppsett: { fetch?: typeof fetch; nå?: () => number } = {}) {
    this.#fetch = oppsett.fetch ?? fetch
    this.#nå = oppsett.nå ?? Date.now
  }

  async #tekst(url: string): Promise<string> {
    const svar = await this.#fetch(url, { signal: AbortSignal.timeout(60_000) })
    if (!svar.ok) throw new Error(`svarte ${svar.status}`)
    return svar.text()
  }

  async hent(omriss: Omriss): Promise<Eiendomssvar> {
    const nøkkel = JSON.stringify(omriss)
    const lagret = this.#lager.get(nøkkel)
    if (lagret && this.#nå() - lagret.tid < LEVETID_MS) return lagret.svar

    const [v, s, ø, n] = omrissBoks(omriss)
    // Bredde før lengde i EPSG:4326 i WFS 2.0.
    const bbox = `${s},${v},${n},${ø},urn:ogc:def:crs:EPSG::4326`
    const wfs = (typeNames: string, count: number) =>
      new URLSearchParams({
        service: 'WFS',
        version: '2.0.0',
        request: 'GetFeature',
        typeNames,
        count: String(count),
        srsName: 'urn:ogc:def:crs:EPSG::4326',
        bbox,
      })
    const friluftsliv = new URLSearchParams({
      geometry: `${v},${s},${ø},${n}`,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'omraade_navn,faktaark',
      outSR: '4326',
      // Om lag en meter: nok til å avgjøre hvilke teiger som ligger i området.
      maxAllowableOffset: '0.00001',
      f: 'geojson',
    })

    const [teiger, ...lag] = await Promise.allSettled([
      this.#tekst(`${TEIG_WFS}?${wfs('app:Teig', MAKS_TEIGER)}`),
      this.#tekst(`${FRILUFTSLIV_ARCGIS}?${friluftsliv}`).then((t) =>
        lesFriluftslivGeojson(JSON.parse(t)),
      ),
      this.#tekst(`${SKYTEFELT_WFS}?${wfs('app:SkyteOgØvingsfelt', 100)}`).then((xml) => {
        if (/<ows:ExceptionReport/.test(xml)) throw new Error('avviste spørringen')
        return lesSkytefeltGml(xml)
      }),
    ])
    if (teiger.status === 'rejected') throw new Error(`Kartverket: ${String(teiger.reason)}`)
    const xml = teiger.value
    if (/<ows:ExceptionReport/.test(xml)) throw new Error('Kartverket avviste spørringen')

    const navn = ['Statlig sikra friluftslivsområder', 'Forsvarets skyte- og øvingsfelt']
    const områdefeil: string[] = []
    const områder: OffentligOmråde[] = []
    lag.forEach((r, i) => {
      if (r.status === 'fulfilled') områder.push(...r.value)
      else {
        console.error(`[eiendommer] ${navn[i]}:`, r.reason)
        områdefeil.push(navn[i])
      }
    })
    const iKartet = områder.filter((o) => o.ringer.some((r) => overlapper(r, omriss)))
    const eiendommer = eiendommerIKartet(lesTeigerGml(xml), omriss)
    const ut: Eiendomssvar = {
      // Uten svar fra kartlagene merkes ingen, så merkene fra før står (`flettGrunneiere`).
      eiendommer: områdefeil.length ? eiendommer : merkEiendommer(eiendommer, iKartet),
      avkortet: (xml.match(/<app:Teig[\s>]/g) ?? []).length >= MAKS_TEIGER,
      områder: iKartet,
      områdefeil,
    }
    // Et svar der et kartlag manglet, holdes ikke: neste henting prøver igjen.
    if (områdefeil.length) return ut
    if (this.#lager.size >= MAKS_LAGRET) {
      const eldst = this.#lager.keys().next().value
      if (eldst !== undefined) this.#lager.delete(eldst)
    }
    this.#lager.set(nøkkel, { svar: ut, tid: this.#nå() })
    return ut
  }
}
