import { useEffect, useMemo, useRef, useState } from 'react'
import { LngLatBounds, Map as MapLibreMap, Marker, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { kobleMidtknappPan } from './editorHooks'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import {
  BAKGRUNNSKART,
  bakgrunnskart,
  byggStil,
  type BakgrunnskartId,
} from '../lib/bakgrunnskart'
import { haversineM, mmToWgs84 } from '../lib/geo'
import { avviksstreker, kalibreringsavvik, overleggHjørner, type Punktavvik } from '../lib/overlegg'
import type { Georef } from '../lib/types'

type Boks = { minX: number; minY: number; maxX: number; maxY: number }

export interface OverleggDialogProps {
  /** Georefereringen kartet legges ut med. */
  georef: Georef
  /**
   * Om `georef` er punktene som ikke er lagret ennå, framfor den som gjelder.
   * Da er dialogen en forhåndsvisning, og det skal stå.
   */
  utkast: boolean
  /** Tegner hele kartet med gjennomsiktig papir, se lib/overlegg.ts. */
  lagBilde: () => Promise<{ png: Uint8Array; område: Boks }>
  valgtKart: BakgrunnskartId
  onEndreKart: (id: BakgrunnskartId) => void
  onClose: () => void
}

/**
 * Orienteringskartet oppå flyfotoet, til å se om georefereringen stemmer.
 *
 * Restavviket kalibreringen regner ut, sier bare om punktene er enige med
 * hverandre. Om kartet faktisk ligger der det skal, ser man først når stiene og
 * myrkantene i kartet ligger oppå de samme stiene og myrkantene i flyfotoet.
 * Derfor to glidere: kartet tones ned til man ser terrenget under, og
 * bakgrunnen tones ned til man ser kartet tydelig.
 *
 * Visningen tar hele skjermen. Det er i detaljene man ser om kartet bommer
 * med ti meter, og de forsvinner i en liten rute.
 */
export function OverleggDialog({
  georef,
  utkast,
  lagBilde,
  valgtKart,
  onEndreKart,
  onClose,
}: OverleggDialogProps) {
  const flate = useRef<HTMLDivElement | null>(null)
  const kartet = useRef<MapLibreMap | null>(null)
  const [bilde, setBilde] = useState<{ url: string; område: Boks } | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  // Halvt gjennomsiktig: både kartet og terrenget under synes uten at man må
  // røre en glider først.
  const [kartOpasitet, setKartOpasitet] = useState(0.5)
  const [bakgrunnOpasitet, setBakgrunnOpasitet] = useState(1)

  // Bildet tegnes én gang per dialog: det er hele kartet, og det tar et par
  // sekunder.
  useEffect(() => {
    let url: string | null = null
    let avbrutt = false
    lagBilde().then(
      (r) => {
        if (avbrutt) return
        url = URL.createObjectURL(new Blob([r.png as Uint8Array<ArrayBuffer>], { type: 'image/png' }))
        setBilde({ url, område: r.område })
      },
      (err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      },
    )
    return () => {
      avbrutt = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [lagBilde])

  const hjørner = useMemo(
    () => (bilde ? overleggHjørner(bilde.område, (x, y) => mmToWgs84(georef, x, y)) : null),
    [bilde, georef],
  )

  // Hvert kalibreringspunkt to ganger: der det ble pekt ut, og der kartet
  // legger det. Avstanden mellom dem er det kalibreringen ikke klarte å få til
  // å stemme.
  const avvik = useMemo(
    () =>
      georef.kind === 'kalibrering'
        ? kalibreringsavvik(georef.points, (x, y) => mmToWgs84(georef, x, y), haversineM)
        : [],
    [georef],
  )

  useEffect(() => {
    if (!flate.current) return
    const map = new MapLibreMap({
      container: flate.current,
      style: byggStil(valgtKart),
      center: [10.75, 59.9],
      zoom: 4,
      // Kartet ligger i nord, som orienteringskartet.
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    const frigiMidtPan = kobleMidtknappPan(map)
    kartet.current = map
    return () => {
      frigiMidtPan()
      map.remove()
      kartet.current = null
    }
    // Kartet bygges én gang; kilden og lagene følger av effekten under.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Hele stilen settes på nytt ved hver endring. MapLibre sammenligner den med
  // den gamle, så en flyttet glider blir bare en endret dekkevne, mens et nytt
  // bakgrunnskart bytter flisene uten at orienteringskartet forsvinner.
  useEffect(() => {
    kartet.current?.setStyle(
      lagStil(
        valgtKart,
        bilde && hjørner ? { url: bilde.url, hjørner } : null,
        kartOpasitet,
        bakgrunnOpasitet,
        avvik,
      ),
    )
  }, [valgtKart, bilde, hjørner, kartOpasitet, bakgrunnOpasitet, avvik])

  // Kalibreringspunktene, nummerert som i lista: en fylt prikk der punktet ble
  // pekt ut i terrenget, og en ring der kartet legger det. Ligger ringen langt
  // fra prikken, er det det punktet som trekker kalibreringen skjev.
  useEffect(() => {
    const map = kartet.current
    if (!map) return
    const markører = avvik.flatMap((a) => {
      const prikk = document.createElement('div')
      prikk.className = 'kalibreringsprikk'
      prikk.textContent = String(a.nr)
      prikk.title = `Punkt ${a.nr}, der det ble pekt ut · ${formaterAvvik(a)}`
      const ring = document.createElement('div')
      ring.className = 'kalibreringsring'
      ring.title = `Punkt ${a.nr}, der kartet legger det · ${formaterAvvik(a)}`
      return [
        // Ringen under prikken, så nummeret synes når de ligger oppå hverandre.
        new Marker({ element: ring }).setLngLat(a.kart).addTo(map),
        new Marker({ element: prikk }).setLngLat(a.terreng).addTo(map),
      ]
    })
    return () => markører.forEach((m) => m.remove())
  }, [avvik])

  // Når bildet er klart, zoomes det inn på hele kartet.
  useEffect(() => {
    const map = kartet.current
    if (!map || !hjørner) return
    const grense = new LngLatBounds()
    for (const h of hjørner) grense.extend(h)
    // Plass til kartvalget øverst og gliderne nederst.
    map.fitBounds(grense, { padding: { top: 120, bottom: 150, left: 24, right: 24 }, duration: 0 })
  }, [hjørner])

  const kilde = bakgrunnskart(valgtKart)

  return (
    <div className="sammenligning" role="dialog" aria-label="Kartet oppå bakgrunnskartet">
      <div ref={flate} className="sammenligning-kart" />
      {!bilde && !feil && <p className="kartlaster">Tegner kartet …</p>}

      <div className="sammenligning-topp">
        <div className="sammenligning-tittel">
          <h2>{utkast ? 'Slik blir kalibreringen' : 'Stemmer georefereringen?'}</h2>
          <button className="lukk" onClick={onClose} aria-label="Lukk">
            Lukk
          </button>
        </div>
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
      </div>

      <div className="sammenligning-bunn">
        <p className="hjelp">
          Ligger stier, veier og myrkanter oppå de samme i{' '}
          {valgtKart === 'flyfoto' ? 'flyfotoet' : 'kartet'} under, stemmer den.
          {utkast && ' Punktene er ikke lagret ennå.'}
        </p>
        {avvik.length > 0 && (
          <p className="hjelp avviksliste">
            <span className="kalibreringsring liten" aria-hidden="true" /> der kartet legger
            punktet · avvik {avvik.map((a) => `${a.nr}: ${formaterMeter(a.meter)}`).join(' · ')}
          </p>
        )}
        {feil && <p className="feil">{feil}</p>}
        <div className="glidere">
          <label>
            <span>Orienteringskart</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(kartOpasitet * 100)}
              onChange={(e) => setKartOpasitet(Number(e.target.value) / 100)}
            />
            <output>{Math.round(kartOpasitet * 100)} %</output>
          </label>
          <label>
            <span>{kilde.navn}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(bakgrunnOpasitet * 100)}
              onChange={(e) => setBakgrunnOpasitet(Number(e.target.value) / 100)}
            />
            <output>{Math.round(bakgrunnOpasitet * 100)} %</output>
          </label>
        </div>
      </div>
    </div>
  )
}

/**
 * Bakgrunnskartet, med orienteringskartet som bilde oppå. Under ligger hvitt
 * papir, så en nedtonet bakgrunn blir blekere framfor mørkere.
 */
export function lagStil(
  bakgrunn: BakgrunnskartId,
  overlegg: { url: string; hjørner: ReturnType<typeof overleggHjørner> } | null,
  kartOpasitet: number,
  bakgrunnOpasitet: number,
  avvik: Punktavvik[] = [],
): StyleSpecification {
  const stil = byggStil(bakgrunn)
  return {
    ...stil,
    sources: {
      ...stil.sources,
      ...(overlegg
        ? { okart: { type: 'image' as const, url: overlegg.url, coordinates: overlegg.hjørner } }
        : {}),
      ...(avvik.length > 0
        ? { avvik: { type: 'geojson' as const, data: avviksstreker(avvik) } }
        : {}),
    },
    layers: [
      { id: 'papir', type: 'background', paint: { 'background-color': '#ffffff' } },
      ...stil.layers.map((l) =>
        l.type === 'raster' ? { ...l, paint: { 'raster-opacity': bakgrunnOpasitet } } : l,
      ),
      ...(overlegg
        ? [
            {
              id: 'okart',
              type: 'raster' as const,
              source: 'okart',
              paint: { 'raster-opacity': kartOpasitet, 'raster-fade-duration': 0 },
            },
          ]
        : []),
      // Streken fra ringen til prikken: hvit med mørk kant, så den synes på
      // både flyfoto og kart.
      ...(avvik.length > 0
        ? [
            {
              id: 'avvik-kant',
              type: 'line' as const,
              source: 'avvik',
              paint: { 'line-color': '#16161a', 'line-width': 4 },
            },
            {
              id: 'avvik',
              type: 'line' as const,
              source: 'avvik',
              paint: { 'line-color': '#ffffff', 'line-width': 2 },
            },
          ]
        : []),
    ],
  }
}

function formaterMeter(m: number): string {
  return m < 10 ? `${m.toFixed(1).replace('.', ',')} m` : `${Math.round(m)} m`
}

function formaterAvvik(a: Punktavvik): string {
  return `${formaterMeter(a.meter)} fra hverandre`
}
