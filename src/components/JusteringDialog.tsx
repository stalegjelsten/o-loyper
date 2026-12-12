import { useEffect, useMemo, useRef, useState } from 'react'
import { LngLatBounds, Map as MapLibreMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { kobleMidtknappPan } from './editorHooks'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import {
  BAKGRUNNSKART,
  bakgrunnskart,
  byggStil,
  PUNKTZOOM,
  type BakgrunnskartId,
  type Kartvisning,
} from '../lib/bakgrunnskart'
import {
  formaterDreining,
  forskyvningM,
  georefRotationDeg,
  nordISynth,
  georefScale,
  justerGeoref,
  justeringsavvik,
  mmToSynth,
  mmToWgs84,
  synthZoomFor,
  utenJustering,
  wgs84ToMm,
} from '../lib/geo'
import { byggKartstil } from '../lib/ocadStil'
import { kobleKartdeler } from '../lib/kartdeler'
import type { OcadMapResult } from '../lib/ocadMap'
import type { CalibrationPoint, Georef } from '../lib/types'

/** En post slik den skal kunne dras: der den står i kartet, og hva den heter. */
export interface JusterPost {
  id: string
  /** Koden brukeren kjenner posten på — eller S og M for start og mål. */
  kode: string
  /** Postens plassering i kartkoordinater, mm. */
  x: number
  y: number
}

export interface JusteringDialogProps {
  mapData: OcadMapResult
  poster: JusterPost[]
  /** Georefereringen som gjelder nå, med den justeringen den måtte ha. */
  georef: Georef
  mapScale: number
  valgtKart: BakgrunnskartId
  onEndreKart: (id: BakgrunnskartId) => void
  onLagre: (georef: Georef) => void
  onClose: () => void
}

/**
 * Å rette opp en georeferering som bommer, ved å dra postene på plass.
 *
 * Kalibreringen ellers i appen går den andre veien: man peker ut et sted og
 * oppgir hvor det er. Det forutsetter at man vet at noe er galt, og at man
 * gidder å måle inn to punkter til. Her er utgangspunktet det motsatte og langt
 * vanligere — postene tegnes oppå et flyfoto, og ringen ligger synlig ved siden
 * av veikrysset den skulle ligget i. Da er den korteste veien til et riktig
 * kart å ta tak i ringen og legge den der den hører hjemme.
 *
 * Hvert drag blir et anker, og antallet bestemmer hva som får endre seg: én
 * post flytter hele kartet, to gir også dreining og målestokk. Se
 * `justerGeoref` i lib/geo.ts. Rekkefølgen er ingen vilkårlig begrensning — én
 * post kan umulig si noe om hvordan kartet er dreid.
 *
 * Orienteringskartet står i ruta ved siden av, i samme målestokk og med samme
 * midtpunkt: det er der man ser hvilken myrkant posten egentlig står i.
 */
export function JusteringDialog({
  mapData,
  poster,
  georef,
  mapScale,
  valgtKart,
  onEndreKart,
  onLagre,
  onClose,
}: JusteringDialogProps) {
  /**
   * Postene fryses når dialogen åpnes.
   *
   * De kommer fra en beregning som bygger på statusene, og en synk med
   * lagkameratene midt i et drag ville ellers bygget både kartutsnittet og
   * markørene på nytt — med kartet tilbake i startutsnittet og halve jobben
   * borte.
   */
  const posterRef = useRef(poster)
  const faste = posterRef.current

  const fotoFlate = useRef<HTMLDivElement | null>(null)
  const fotoKart = useRef<MapLibreMap | null>(null)
  const utsnittFlate = useRef<HTMLDivElement | null>(null)
  const utsnittet = useRef<MapLibreMap | null>(null)
  const påførtKilde = useRef(valgtKart)

  /** Kartfilas egen georeferering, eller kalibreringen, uten justering. */
  const basis = useMemo(() => utenJustering(georef), [georef])
  const [ankre, setAnkre] = useState<CalibrationPoint[]>(
    () => georef.justering?.ankre ?? [],
  )

  /**
   * Georefereringen slik den blir med ankrene som ligger der nå.
   *
   * Den regnes alltid fra `basis`, aldri fra forrige drag: drar man den samme
   * posten to ganger, er det den siste plasseringen som gjelder — ikke summen.
   */
  const { aktiv, feil } = useMemo(() => {
    try {
      return { aktiv: justerGeoref(basis, ankre, mapScale), feil: null }
    } catch (err) {
      return {
        aktiv: null,
        feil: err instanceof Error ? err.message : String(err),
      }
    }
  }, [basis, ankre, mapScale])

  const [senter, setSenter] = useState<Kartvisning | null>(null)

  // Utsnittet dialogen åpnes i: alle postene, med litt luft rundt. Det
  // bestemmes én gang — flytter brukeren kartet, skal det bli liggende.
  const startRef = useRef<LngLatBounds | null>(null)
  if (!startRef.current) {
    const bounds = new LngLatBounds()
    for (const p of faste) {
      const { lat, lon } = mmToWgs84(georef, p.x, p.y)
      bounds.extend([lon, lat])
    }
    startRef.current = bounds
  }
  const start = startRef.current

  useEffect(() => {
    if (!fotoFlate.current || start.isEmpty()) return
    const map = new MapLibreMap({
      container: fotoFlate.current,
      style: byggStil(påførtKilde.current),
      center: start.getCenter(),
      zoom: PUNKTZOOM,
      // Flyfotoet ligger i nord. Skal man se at kartet er dreid feil, må det
      // være noe å se det i forhold til.
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    map.fitBounds(start, { padding: 56, maxZoom: PUNKTZOOM, animate: false })
    const meld = () => {
      const c = map.getCenter()
      setSenter({ lat: c.lat, lon: c.lng, zoom: map.getZoom() })
    }
    map.on('move', meld)
    meld()
    const frigiMidtPan = kobleMidtknappPan(map)
    fotoKart.current = map
    return () => {
      frigiMidtPan()
      map.remove()
      fotoKart.current = null
    }
  }, [start])

  // Bytte av bakgrunnskart beholder utsnittet: det er det samme terrenget,
  // bare tegnet på en annen måte.
  useEffect(() => {
    if (valgtKart === påførtKilde.current) return
    påførtKilde.current = valgtKart
    fotoKart.current?.setStyle(byggStil(valgtKart))
  }, [valgtKart])

  // --- Orienteringskartet ved siden av ---
  const [utsnittKlar, setUtsnittKlar] = useState(false)
  useEffect(() => {
    if (!utsnittFlate.current) return
    const { stil, frigi } = byggKartstil(mapData)
    const map = new MapLibreMap({
      container: utsnittFlate.current,
      style: stil,
      interactive: false,
      attributionControl: false,
    })
    const frigiDeler = kobleKartdeler(map, mapData)
    map.on('load', () => setUtsnittKlar(true))
    utsnittet.current = map
    // Postene i sin egen kartplassering. De står fast: det er nettopp der de
    // står i kartet man skal se etter i flyfotoet.
    const markører = faste.map((p) => {
      const el = document.createElement('div')
      el.className = 'justerpost stille'
      el.textContent = p.kode
      return new Marker({ element: el })
        .setLngLat(mmToSynth(p.x, p.y, mapData.crs))
        .addTo(map)
    })
    return () => {
      markører.forEach((m) => m.remove())
      map.remove()
      utsnittet.current = null
      frigiDeler()
      frigi()
      setUtsnittKlar(false)
    }
  }, [mapData, faste])

  /**
   * Utsnittet følger flyfotoet: samme sted, samme målestokk, og dreid så
   * geografisk nord peker opp i begge rutene. To bilder som ikke står likt er
   * nettopp det man ikke kan sammenligne former i.
   */
  useEffect(() => {
    const map = utsnittet.current
    if (!map || !senter || !aktiv) return
    const [x, y] = wgs84ToMm(aktiv, senter.lat, senter.lon)
    map.jumpTo({
      center: mmToSynth(x, y, mapData.crs),
      zoom: synthZoomFor(senter.zoom, senter.lat),
      bearing: nordISynth(aktiv, mapData.crs, senter.lat, senter.lon),
    })
  }, [senter, aktiv, mapData])

  // --- Postene i flyfotoet: dette er det som kan dras ---
  const markørerRef = useRef(new Map<string, Marker>())
  useEffect(() => {
    const map = fotoKart.current
    if (!map) return
    const markører = markørerRef.current
    for (const post of faste) {
      const el = document.createElement('div')
      el.className = 'justerpost'
      el.textContent = post.kode
      el.title = `Dra post ${post.kode} dit den ligger i flyfotoet`
      const marker = new Marker({ element: el, draggable: true })
        .setLngLat([0, 0])
        .addTo(map)
      marker.on('dragend', () => {
        const { lng, lat } = marker.getLngLat()
        setAnkre((forrige) => [
          // Den samme posten dras gjerne flere ganger før den sitter. Da er
          // det siste slippet som gjelder.
          ...forrige.filter((a) => a.x !== post.x || a.y !== post.y),
          {
            x: post.x,
            y: post.y,
            lat,
            lon: lng,
            label: post.kode,
            kilde: 'kart',
          },
        ])
      })
      markører.set(post.id, marker)
    }
    return () => {
      markører.forEach((m) => m.remove())
      markører.clear()
    }
  }, [faste])

  // Plasseringen kommer utenfra, ikke fra markøren selv: slippes én post, skal
  // alle de andre følge etter dit den nye georefereringen sier de ligger.
  useEffect(() => {
    if (!aktiv) return
    const ankret = new Set(ankre.map((a) => `${a.x},${a.y}`))
    for (const post of faste) {
      const marker = markørerRef.current.get(post.id)
      if (!marker) continue
      const { lat, lon } = mmToWgs84(aktiv, post.x, post.y)
      marker.setLngLat([lon, lat])
      marker
        .getElement()
        .classList.toggle('anker', ankret.has(`${post.x},${post.y}`))
    }
  }, [aktiv, ankre, faste])

  const kilde = bakgrunnskart(valgtKart)
  const midtpunkt = useMemo(() => tyngdepunkt(faste), [faste])
  const flyttetM =
    aktiv && midtpunkt ? forskyvningM(basis, aktiv, midtpunkt.x, midtpunkt.y) : 0
  const dreiningen = aktiv
    ? georefRotationDeg(aktiv) - georefRotationDeg(basis)
    : 0
  // Null for et kart som er kalibrert for hånd: der er dreining og målestokk
  // brukerens egne målinger, og de har ingen fasit å bomme på.
  const avvik = aktiv ? justeringsavvik(aktiv) : null

  return (
    <div className="overlegg">
      <div
        className="dialog bakgrunnskart"
        role="dialog"
        aria-label="Juster kalibreringen ved å dra postene på plass"
      >
        <h2>Dra postene på plass</h2>
        <p className="hjelp">
          Ringene ligger der appen tror postene er. Dra én post dit den faktisk
          ligger i flyfotoet — da flytter hele kartet seg like mye.{' '}
          {basis.kind === 'projeksjon'
            ? // Fila oppgir dreining og målestokk selv, og de er eksakte. Å be
              // om en post til er å be om at de regnes på nytt, og det er
              // sjelden det som trengs.
              'Dreiningen og målestokken har kartfila selv, så én post er som regel nok. Drar du flere, regnes også de om — og da sier appen fra hvis resultatet spriker med fila.'
            : 'Dra en post til, og kartet får riktig dreining og målestokk i tillegg.'}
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
            <span className="kartmerke">Orienteringskartet</span>
            {!utsnittKlar && <p className="kartlaster">Tegner kartutsnittet …</p>}
          </div>
          <div className="bakgrunnsflate">
            <div ref={fotoFlate} className="bakgrunnskart-kart" />
            <span className="kartmerke">{kilde.navn}</span>
          </div>
        </div>

        {feil && <p className="feil">{feil}</p>}

        {ankre.length === 0 ? (
          <p className="hjelp">Ingen poster er dratt på plass ennå.</p>
        ) : (
          <p className="hjelp">
            {ankre.length === 1 ? 'Én post' : `${ankre.length} poster`} dratt på
            plass ({ankre.map((a) => a.label ?? '?').join(', ')}) · kartet
            flyttet {Math.round(flyttetM)} m
            {ankre.length > 1 && (
              <>
                {' '}
                · dreid {formaterDreining(dreiningen)} · målestokk 1:
                {aktiv ? Math.round(georefScale(aktiv)) : '–'}
                {/* Filas eget tall ved siden av, så det går an å se at de to
                    spriker uten å måtte huske hva fila sa. */}
                {avvik && ` (fila: 1:${Math.round(avvik.målestokkIFila)})`}
              </>
            )}
            {ankre.length > 2 && (
              <> · avvik {(aktiv?.justering?.avvikM ?? 0).toFixed(1)} m</>
            )}
          </p>
        )}

        {avvik?.mistenkelig && (
          <p className="advarsel">
            Kartfila er georeferert, og da oppgir den dreining og målestokk selv
            — de skal stemme. Her utleder dragene{' '}
            {formaterDreining(avvik.dreidGrader)} og målestokk 1:
            {Math.round(avvik.målestokk)} mot filas 1:
            {Math.round(avvik.målestokkIFila)}. Et referansepunkt som er satt
            feil flytter hele kartet, men dreier det ikke, så dette tyder på at
            fila blir lest feil framfor at den er feil. Du kan lagre likevel,
            men da skjuler du feilen i stedet for å rette den — dra heller bare
            én post, så flyttes kartet uten at retningen røres.
          </p>
        )}

        <div className="knapperad">
          <button
            className="gronn"
            disabled={!aktiv || (ankre.length === 0 && !georef.justering)}
            onClick={() => aktiv && onLagre(aktiv)}
          >
            Lagre justeringen
          </button>
          {ankre.length > 0 && (
            <button onClick={() => setAnkre([])}>Start på nytt</button>
          )}
          <button onClick={onClose}>Avbryt</button>
        </div>
      </div>
    </div>
  )
}

/** Midt i postene, som det stedet forskyvningen måles i. */
function tyngdepunkt(poster: JusterPost[]): { x: number; y: number } | null {
  if (poster.length === 0) return null
  return {
    x: poster.reduce((s, p) => s + p.x, 0) / poster.length,
    y: poster.reduce((s, p) => s + p.y, 0) / poster.length,
  }
}
