import { useEffect, useRef, useState } from 'react'
import { Map as MapLibreMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { kobleMidtknappPan, useHoppTilPosisjon } from './editorHooks'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import {
  BAKGRUNNSKART,
  bakgrunnskart,
  byggStil,
  velgStartvisning,
  type BakgrunnskartId,
  type Kartvisning,
} from '../lib/bakgrunnskart'
import { mmToSynth, synthZoomFor } from '../lib/geo'
import { byggKartstil } from '../lib/ocadStil'
import { kobleKartdeler } from '../lib/kartdeler'
import type { OcadMapResult } from '../lib/ocadMap'

export interface BakgrunnskartDialogProps {
  /** Nummeret punktet får i lista, så overskriften sier hva man holder på med. */
  punktnummer: number
  /** Punktet brukeren trykket på i orienteringskartet, i kartmillimeter. */
  punkt: { x: number; y: number }
  /** Kartet punktet ble pekt ut i, til utsnittet som vises ved siden av. */
  mapData: OcadMapResult
  /** Appens beste gjetning på hvor punktet ligger, hvis den har en. */
  gjetning: { lat: number; lon: number } | null
  /** Punkter som alt er målt inn, som holdepunkt i bakgrunnskartet. */
  eksisterende: { lat: number; lon: number }[]
  valgtKart: BakgrunnskartId
  /** Utsnittet forrige punkt ble målt inn i, hvis appen har et. */
  sisteVisning: Kartvisning | null
  /** Der enheten selv er, som siste utvei for et startutsnitt. */
  egenPosisjon: { lat: number; lon: number } | null
  onEndreKart: (id: BakgrunnskartId) => void
  onBruk: (punkt: { lat: number; lon: number }, visning: Kartvisning) => void
  onClose: () => void
}

/**
 * Å peke ut et kalibreringspunkt i et bakgrunnskart.
 *
 * Andre halvdel av kalibreringen hjemmefra: brukeren har alt trykket på et
 * gjenkjennelig sted i orienteringskartet, og skal nå finne det samme stedet i
 * et flyfoto eller et Kartverket-kart. Punktet leses av i midten av kartet
 * framfor der fingeren treffer — et siktekors kan sikte på en husnov mens en
 * finger dekker hele huset.
 *
 * Orienteringskartet står med det samme siktekorset ved siden av, i samme
 * målestokk: hvilken av tre myrkanter man traff er ikke til å huske ut av hodet,
 * og hele oppgaven er å kjenne igjen den ene formen i den andre.
 */
export function BakgrunnskartDialog({
  punktnummer,
  punkt,
  mapData,
  gjetning,
  eksisterende,
  valgtKart,
  sisteVisning,
  egenPosisjon,
  onEndreKart,
  onBruk,
  onClose,
}: BakgrunnskartDialogProps) {
  const flate = useRef<HTMLDivElement | null>(null)
  const kartet = useRef<MapLibreMap | null>(null)
  const utsnittFlate = useRef<HTMLDivElement | null>(null)
  const utsnittet = useRef<MapLibreMap | null>(null)
  // Startutsnittet bestemmes én gang, når dialogen åpnes: flytter brukeren
  // kartet, skal det bli liggende der det ble sluppet.
  const startRef = useRef<Kartvisning | null>(null)
  if (!startRef.current) {
    startRef.current = velgStartvisning(gjetning, sisteVisning, egenPosisjon)
  }
  const start = startRef.current
  const [senter, setSenter] = useState<Kartvisning>(start)
  /**
   * Om utsnittet har fått tegnet kartet.
   *
   * Kartdataene er titalls megabyte, og de skal leses og tegnes på nytt i det
   * lille kartet. Det tar et par sekunder, og en tom rute uten forklaring i de
   * sekundene ser ut som en feil.
   */
  const [utsnittKlar, setUtsnittKlar] = useState(false)
  // Kilden kartet står med nå. Bytter går gjennom `setStyle` framfor å bygge
  // kartet på nytt, se effekten under.
  const påførtKilde = useRef(valgtKart)

  useEffect(() => {
    if (!flate.current) return
    const map = new MapLibreMap({
      container: flate.current,
      style: byggStil(påførtKilde.current),
      center: [start.lon, start.lat],
      zoom: start.zoom,
      // Kartet skal ligge i nord, som orienteringskartet: en dreid bakgrunn
      // gjør det bare vanskeligere å kjenne igjen formene fra det ene i det
      // andre.
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    map.on('move', () => {
      const c = map.getCenter()
      setSenter({ lat: c.lat, lon: c.lng, zoom: map.getZoom() })
    })
    const frigiMidtPan = kobleMidtknappPan(map)
    kartet.current = map
    return () => {
      frigiMidtPan()
      map.remove()
      kartet.current = null
    }
  }, [start])

  useHoppTilPosisjon(kartet, start, egenPosisjon)

  // Utsnittet av orienteringskartet. Det lar seg ikke flytte: siktekorset skal
  // stå på punktet brukeren trykket på, og et utsnitt man kunne dra i ville
  // bare mistet stedet man prøver å holde fast på.
  useEffect(() => {
    if (!utsnittFlate.current) return
    const { stil, frigi } = byggKartstil(mapData)
    const map = new MapLibreMap({
      container: utsnittFlate.current,
      style: stil,
      center: mmToSynth(punkt.x, punkt.y, mapData.crs),
      zoom: synthZoomFor(start.zoom, start.lat),
      interactive: false,
      attributionControl: false,
    })
    const frigiDeler = kobleKartdeler(map, mapData)
    map.on('load', () => setUtsnittKlar(true))
    utsnittet.current = map
    return () => {
      map.remove()
      utsnittet.current = null
      frigiDeler()
      frigi()
      setUtsnittKlar(false)
    }
  }, [mapData, punkt, start])

  // Målestokken følger bakgrunnskartet: zoomer man inn på flyfotoet, zoomer
  // orienteringskartet like mye. To bilder i ulik målestokk er nettopp det man
  // ikke kan sammenligne former i.
  useEffect(() => {
    utsnittet.current?.setZoom(synthZoomFor(senter.zoom, senter.lat))
  }, [senter.zoom, senter.lat])

  // Bytte av bakgrunnskart beholder utsnittet: man leter etter det samme
  // punktet, bare i en annen framstilling av det samme terrenget. Kilden kartet
  // ble bygget med settes ikke på nytt — det ville bare blinket.
  useEffect(() => {
    if (valgtKart === påførtKilde.current) return
    påførtKilde.current = valgtKart
    kartet.current?.setStyle(byggStil(valgtKart))
  }, [valgtKart])

  // Punktene som alt er målt inn, som prikker. Ser man punkt 1 ligge i feil
  // skog, er det bedre å oppdage det nå enn etter at kalibreringen er lagret.
  useEffect(() => {
    const map = kartet.current
    if (!map) return
    const markører = eksisterende.map((p, i) => {
      const el = document.createElement('div')
      el.className = 'kalibreringsprikk'
      el.textContent = String(i + 1)
      return new Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map)
    })
    return () => markører.forEach((m) => m.remove())
  }, [eksisterende])

  const kilde = bakgrunnskart(valgtKart)

  return (
    <div className="overlegg">
      <div
        className="dialog bakgrunnskart"
        role="dialog"
        aria-label={`Finn punkt ${punktnummer} i bakgrunnskartet`}
      >
        <h2>Punkt {punktnummer}: hvor ligger det?</h2>
        <p className="hjelp">
          Flytt bakgrunnskartet til siktekorset står på det samme stedet som
          siktekorset i orienteringskartet.
        </p>

        <div className="kartvalg" role="group" aria-label="Bakgrunnskart">
          {BAKGRUNNSKART.map((k) => (
            <button
              key={k.id}
              aria-pressed={k.id === valgtKart}
              title={k.hjelp}
              onClick={() => onEndreKart(k.id)}
            >
              {k.navn}
            </button>
          ))}
        </div>

        <div className="kalibreringskart">
          <div className="bakgrunnsflate">
            <div ref={utsnittFlate} className="bakgrunnskart-kart" />
            {utsnittKlar && <div className="siktekors" aria-hidden="true" />}
            <span className="kartmerke">Der du trykket</span>
            {!utsnittKlar && <p className="kartlaster">Tegner kartutsnittet …</p>}
          </div>
          <div className="bakgrunnsflate">
            <div ref={flate} className="bakgrunnskart-kart" />
            <div className="siktekors" aria-hidden="true" />
            <span className="kartmerke">{kilde.navn}</span>
          </div>
        </div>

        <p className="hjelp">
          {senter.lat.toFixed(5)}, {senter.lon.toFixed(5)} · {kilde.hjelp}
        </p>

        <div className="knapperad">
          <button
            className="gronn"
            onClick={() => onBruk({ lat: senter.lat, lon: senter.lon }, senter)}
          >
            Bruk dette punktet
          </button>
          <button onClick={onClose}>Avbryt</button>
        </div>
      </div>
    </div>
  )
}
