import { useEffect, useMemo, useRef, useState } from 'react'
import { Map as MapLibreMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { kobleMidtknappPan, useHoppTilPosisjon } from './editorHooks'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import {
  BAKGRUNNSKART,
  bakgrunnskart,
  byggStil,
  OMTRENTZOOM,
  STANDARD_BAKGRUNNSKART,
  velgStartvisning,
  type BakgrunnskartId,
  type Kartvisning,
} from '../lib/bakgrunnskart'
import {
  formaterDreining,
  mmToSynth,
  synthToMm,
  synthZoomFor,
  type MapCrs,
} from '../lib/geo'
import { PUNKTZOOM } from '../lib/bakgrunnskart'
import { målestokkTekst } from '../lib/kartnorm'
import { byggKartstil } from '../lib/ocadStil'
import { kobleKartdeler } from '../lib/kartdeler'
import type { OcadMapResult } from '../lib/ocadMap'
import {
  AVVIK_GRENSE_M,
  foreløpigPlassering,
  georefererRaster,
  lastRasterkart,
  meterPerPiksel,
  MIN_PUNKTER,
  MIN_SPREDNING,
  mmTilPiksel,
  pikselTilMm,
  pikselTilWgs84,
  plasserIRamme,
  punktavvikM,
  punktspredning,
  rasterDpi,
} from '../lib/rasterkart'
import type { Georef, Rasterplassering, Rasterpunkt } from '../lib/types'

export interface GeorefDialogProps {
  /** Filnavnet, så overskriften sier hvilket kart det gjelder. */
  navn: string
  /** Kartbildet, som PNG eller JPEG. */
  buffer: ArrayBuffer
  størrelse: { bredde: number; høyde: number }
  /** Målestokken brukeren oppga for kartet, eller den kartramma alt har. */
  målestokk: number
  /**
   * Bildets oppløsning, når løypefila har bestemt den. Postene står da alt i
   * bildets millimeter, og punktene skal bare dreie og flytte kartet — ikke
   * strekke det. Se `georefererRaster`.
   */
  dpi?: number
  /**
   * Hvor `dpi` kommer fra, til varselet når punktene spriker: løypefila
   * (standard), eller målestokken i kartfila når et OCAD-kart georefereres i
   * kartarkivet.
   */
  dpiFra?: 'løypefila' | 'kartfila'
  /**
   * Kartramma bildet skal legges inn i, når arrangementet alt har et kart og
   * postene skal bli stående. Uten den får bildet sin egen ramme. Se
   * `plasserIRamme` i lib/rasterkart.ts.
   */
  iRamme?: { georef: Georef; ramme: MapCrs }
  /** Der kartet omtrent ligger, når appen vet det. */
  omtrent?: { lat: number; lon: number } | null
  /** Utsnittet bakgrunnskartet ble brukt i sist, hvis appen har et. */
  sisteVisning: Kartvisning | null
  /** Der enheten selv er, som siste utvei for et startutsnitt. */
  egenPosisjon: { lat: number; lon: number } | null
  onFerdig: (plassering: Rasterplassering) => void
  onClose: () => void
}

interface Stedstreff {
  navn: string
  hvor: string
  lat: number
  lon: number
}

/**
 * Georeferering av et kartbilde, før det kan brukes til løypelegging.
 *
 * Et bilde vet ikke hvor i verden det ligger. Brukeren peker ut de samme
 * stedene i kartbildet og i et flyfoto eller Kartverket-kart, og av punktene
 * regnes bildets plass i terrenget — se lib/rasterkart.ts.
 *
 * Begge kartene har et siktekors i midten, og et punkt er det de to korsene
 * peker på samtidig. Det er samme grep som i kalibreringen av et OCAD-kart: et
 * siktekors kan sikte på en husnov mens en finger dekker hele huset.
 *
 * Når to punkter er lagt inn, vet appen omtrent hvor resten av kartet ligger.
 * Da følger bakgrunnskartet med når kartbildet flyttes, så de neste punktene
 * bare trenger finjustering.
 */
export function GeorefDialog({
  navn,
  buffer,
  størrelse,
  målestokk,
  dpi,
  dpiFra = 'løypefila',
  iRamme,
  omtrent = null,
  sisteVisning,
  egenPosisjon,
  onFerdig,
  onClose,
}: GeorefDialogProps) {
  const bildeFlate = useRef<HTMLDivElement | null>(null)
  const bildekart = useRef<MapLibreMap | null>(null)
  const fotoFlate = useRef<HTMLDivElement | null>(null)
  const fotokart = useRef<MapLibreMap | null>(null)

  const [valgtKart, setValgtKart] = useState<BakgrunnskartId>(STANDARD_BAKGRUNNSKART)
  const påførtKilde = useRef(valgtKart)
  const [punkter, setPunkter] = useState<Rasterpunkt[]>([])
  const [bilde, setBilde] = useState<OcadMapResult | null>(null)
  const [bildeKlar, setBildeKlar] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const [søk, setSøk] = useState('')
  const [treff, setTreff] = useState<Stedstreff[] | null>(null)
  const [søker, setSøker] = useState(false)

  // Mens punktene pekes ut, vises bildet i en ramme der én piksel er én meter.
  const foreløpig = useMemo(() => foreløpigPlassering(størrelse), [størrelse])

  const startRef = useRef<Kartvisning | null>(null)
  if (!startRef.current) {
    startRef.current = omtrent
      ? { ...omtrent, zoom: PUNKTZOOM - 3 }
      : velgStartvisning(null, sisteVisning, egenPosisjon)
  }
  const start = startRef.current

  /** Georefereringen slik den blir med punktene som ligger der nå. */
  const { plassering, regnefeil } = useMemo(() => {
    if (punkter.length < 2) return { plassering: null, regnefeil: null }
    try {
      return {
        plassering: iRamme
          ? plasserIRamme(punkter, størrelse, iRamme.georef, iRamme.ramme)
          : georefererRaster(punkter, størrelse, målestokk, dpi),
        regnefeil: null,
      }
    } catch (err) {
      return {
        plassering: null,
        regnefeil: err instanceof Error ? err.message : String(err),
      }
    }
  }, [punkter, størrelse, målestokk, dpi, iRamme])
  const gjeldende = iRamme?.georef ?? null
  const gjeldendeRef = useRef(gjeldende)
  gjeldendeRef.current = gjeldende
  // Leses av kartenes hendelser, som er satt opp én gang.
  const plasseringRef = useRef(plassering)
  plasseringRef.current = plassering

  // --- Kartbildet leses inn ---
  useEffect(() => {
    let avbrutt = false
    lastRasterkart(buffer, foreløpig)
      .then((lest) => {
        if (!avbrutt) setBilde(lest)
      })
      .catch((err) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
    }
  }, [buffer, foreløpig])

  // --- Bakgrunnskartet ---
  useEffect(() => {
    if (!fotoFlate.current) return
    const map = new MapLibreMap({
      container: fotoFlate.current,
      style: byggStil(påførtKilde.current),
      center: [start.lon, start.lat],
      zoom: start.zoom,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    const frigiMidtPan = kobleMidtknappPan(map)
    fotokart.current = map
    return () => {
      frigiMidtPan()
      map.remove()
      fotokart.current = null
    }
  }, [start])

  useHoppTilPosisjon(fotokart, start, egenPosisjon)

  useEffect(() => {
    if (valgtKart === påførtKilde.current) return
    påførtKilde.current = valgtKart
    fotokart.current?.setStyle(byggStil(valgtKart))
  }, [valgtKart])

  // --- Kartbildet ---
  useEffect(() => {
    if (!bildeFlate.current || !bilde) return
    const { stil, frigi } = byggKartstil(bilde)
    const map = new MapLibreMap({
      container: bildeFlate.current,
      style: stil,
      bounds: bilde.bounds,
      fitBoundsOptions: { padding: 12 },
      maxZoom: 22,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: false,
    })
    map.touchZoomRotate.disableRotation()
    const frigiDeler = kobleKartdeler(map, bilde)
    map.on('load', () => setBildeKlar(true))

    // Når appen vet omtrent hvor kartet ligger, følger bakgrunnskartet med.
    // Bare når brukeren selv flytter bildet: `originalEvent` finnes ikke på
    // kartets egne bevegelser.
    map.on('move', (ev: { originalEvent?: unknown }) => {
      const pl = plasseringRef.current
      const foto = fotokart.current
      if (!ev.originalEvent || !pl || !foto) return
      const c = map.getCenter()
      const [x, y] = synthToMm(c.lng, c.lat, bilde.crs)
      const { px, py } = mmTilPiksel(foreløpig, x, y)
      const sted = pikselTilWgs84(pl, px, py, gjeldendeRef.current)
      if (!sted) return
      // Samme målestokk i begge rutene: i bilderuta er én piksel én meter, i
      // terrenget er den `meterPerPiksel`.
      const zoom =
        map.getZoom() - Math.log2(meterPerPiksel(pl)) - synthZoomFor(0, sted.lat)
      foto.jumpTo({ center: [sted.lon, sted.lat], zoom: Math.min(zoom, 20) })
    })

    const frigiMidtPan = kobleMidtknappPan(map)
    bildekart.current = map
    return () => {
      frigiMidtPan()
      map.remove()
      bildekart.current = null
      frigiDeler()
      frigi()
      setBildeKlar(false)
    }
  }, [bilde, foreløpig])

  // --- Punktene som er lagt inn, som nummererte prikker i begge kartene ---
  useEffect(() => {
    const venstre = bildekart.current
    const høyre = fotokart.current
    if (!bilde || !bildeKlar) return
    const markører: Marker[] = []
    punkter.forEach((p, i) => {
      const prikk = () => {
        const el = document.createElement('div')
        el.className = 'kalibreringsprikk'
        el.textContent = String(i + 1)
        return el
      }
      if (venstre) {
        const mm = pikselTilMm(foreløpig, p.px, p.py)
        markører.push(
          new Marker({ element: prikk() })
            .setLngLat(mmToSynth(mm.x, mm.y, bilde.crs))
            .addTo(venstre),
        )
      }
      if (høyre) {
        markører.push(
          new Marker({ element: prikk() }).setLngLat([p.lon, p.lat]).addTo(høyre),
        )
      }
    })
    return () => markører.forEach((m) => m.remove())
  }, [punkter, bilde, bildeKlar, foreløpig])

  const leggTil = () => {
    const venstre = bildekart.current
    const høyre = fotokart.current
    if (!venstre || !høyre || !bilde) return
    const c = venstre.getCenter()
    const [x, y] = synthToMm(c.lng, c.lat, bilde.crs)
    const { px, py } = mmTilPiksel(foreløpig, x, y)
    if (px < 0 || py < 0 || px > størrelse.bredde || py > størrelse.høyde) {
      setFeil('Siktekorset står utenfor kartbildet. Flytt bildet så korset står på et sted i kartet.')
      return
    }
    setFeil(null)
    const f = høyre.getCenter()
    setPunkter((før) => [...før, { px, py, lat: f.lat, lon: f.lng }])
  }

  /** Slår opp et stedsnavn hos Kartverket, så man slipper å lete fra hele Norge. */
  const finnSted = async () => {
    const tekst = søk.trim()
    if (tekst.length < 2) return
    setSøker(true)
    setTreff(null)
    try {
      const svar = await fetch(
        `https://ws.geonorge.no/stedsnavn/v1/navn?sok=${encodeURIComponent(`${tekst}*`)}&treffPerSide=6&utkoordsys=4258`,
      )
      if (!svar.ok) throw new Error()
      const data = (await svar.json()) as {
        navn?: {
          skrivemåte?: string
          navneobjekttype?: string
          kommuner?: { kommunenavn?: string }[]
          representasjonspunkt?: { nord?: number; øst?: number }
        }[]
      }
      setTreff(
        (data.navn ?? [])
          .filter(
            (n) =>
              typeof n.representasjonspunkt?.nord === 'number' &&
              typeof n.representasjonspunkt?.øst === 'number',
          )
          .map((n) => ({
            navn: n.skrivemåte ?? tekst,
            hvor: [n.navneobjekttype, n.kommuner?.[0]?.kommunenavn]
              .filter(Boolean)
              .join(', '),
            lat: n.representasjonspunkt!.nord!,
            lon: n.representasjonspunkt!.øst!,
          })),
      )
    } catch {
      setFeil('Fikk ikke søkt etter stedet. Flytt bakgrunnskartet for hånd i stedet.')
    } finally {
      setSøker(false)
    }
  }

  const avvik = plassering ? punktavvikM(plassering, gjeldende) : []
  const nok = punkter.length >= MIN_PUNKTER
  const tett = nok && punktspredning(punkter, størrelse) < MIN_SPREDNING
  const stortAvvik = nok && plassering !== null && plassering.avvikM > AVVIK_GRENSE_M
  const mangler = MIN_PUNKTER - punkter.length
  const kilde = bakgrunnskart(valgtKart)

  return (
    <div className="overlegg">
      <div
        className="dialog bakgrunnskart"
        role="dialog"
        aria-label={`Georeferer ${navn}`}
      >
        <h2>Hvor ligger kartet?</h2>
        <p className="hjelp">
          Flytt begge kartene til siktekorsene står på det samme stedet — et
          veikryss, en husnov, et stidele — og legg til punktet. Det trengs
          minst {MIN_PUNKTER}, og de bør ligge spredt utover kartet.
          {iRamme && ' Postene blir stående der de står i terrenget.'}
        </p>

        <div className="georef-topp">
          <form
            className="stedsok"
            onSubmit={(e) => {
              e.preventDefault()
              void finnSted()
            }}
          >
            <input
              type="search"
              aria-label="Finn sted i bakgrunnskartet"
              placeholder="Finn sted, f.eks. Galdhøpiggen"
              value={søk}
              onChange={(e) => setSøk(e.target.value)}
            />
            <button type="submit" disabled={søker || søk.trim().length < 2}>
              {søker ? 'Søker …' : 'Finn'}
            </button>
          </form>
          <div className="kartvalg" role="group" aria-label="Bakgrunnskart">
            {BAKGRUNNSKART.map((k) => (
              <button
                key={k.id}
                aria-pressed={k.id === valgtKart}
                title={k.hjelp}
                onClick={() => setValgtKart(k.id)}
              >
                {k.navn}
              </button>
            ))}
          </div>
        </div>
        {treff && (
          <div className="stedstreff" role="list" aria-label="Steder">
            {treff.length === 0 && <span className="hjelp">Fant ingen steder med det navnet.</span>}
            {treff.map((t, i) => (
              <button
                key={i}
                role="listitem"
                onClick={() => {
                  fotokart.current?.jumpTo({ center: [t.lon, t.lat], zoom: OMTRENTZOOM + 2 })
                  setTreff(null)
                }}
              >
                {t.navn}
                {t.hvor && <small> · {t.hvor}</small>}
              </button>
            ))}
          </div>
        )}

        <div className="kalibreringskart">
          <div className="bakgrunnsflate">
            <div ref={bildeFlate} className="bakgrunnskart-kart" />
            {bildeKlar && <div className="siktekors mork" aria-hidden="true" />}
            <span className="kartmerke">{navn}</span>
            {!bildeKlar && !feil && <p className="kartlaster">Leser kartbildet …</p>}
          </div>
          <div className="bakgrunnsflate">
            <div ref={fotoFlate} className="bakgrunnskart-kart" />
            <div className="siktekors" aria-hidden="true" />
            <span className="kartmerke">{kilde.navn}</span>
          </div>
        </div>

        {punkter.length > 0 && (
          <div className="georefpunkter">
            {punkter.map((_, i) => (
              <span key={i} className="georefpunkt">
                <strong>{i + 1}</strong>
                {Number.isFinite(avvik[i]) && punkter.length > 2 && (
                  <span> {avvik[i].toFixed(1)} m</span>
                )}
                <button
                  className="liten"
                  aria-label={`Fjern punkt ${i + 1}`}
                  onClick={() => setPunkter((før) => før.filter((_, j) => j !== i))}
                >
                  Fjern
                </button>
              </span>
            ))}
          </div>
        )}

        {plassering && nok ? (
          <p className="hjelp">
            Avvik {plassering.avvikM.toFixed(1)} m · bildet er{' '}
            {Math.round(rasterDpi(plassering))} dpi i {målestokkTekst(målestokk)}
            {!iRamme &&
              ` · kartnord ${formaterDreining(-plassering.ramme.grivation)} fra rutenettet`}
          </p>
        ) : (
          <p className="hjelp">
            {mangler === 1 ? 'Ett punkt til.' : `${mangler} punkter til.`}
            {plassering && ' Bakgrunnskartet følger nå med når du flytter kartbildet.'}
          </p>
        )}
        {stortAvvik && (
          <p className="varsel">
            Punktene spriker med {plassering.avvikM.toFixed(0)} meter. Som regel
            er ett av dem pekt ut på feil sted — se på avviket per punkt, fjern
            det verste og legg det inn på nytt.
            {dpi !== undefined &&
              dpiFra === 'kartfila' &&
              ` Spriker alle like mye, stemmer kanskje ikke målestokken i kartfila (${målestokkTekst(målestokk)}).`}
            {dpi !== undefined &&
              dpiFra === 'løypefila' &&
              ' Spriker alle like mye, er bildet kanskje ikke det løypefila ' +
                `ble laget med: den venter ${Math.round(dpi)} dpi i ` +
                `${målestokkTekst(målestokk)}.`}
          </p>
        )}
        {tett && !stortAvvik && (
          <p className="varsel">
            Punktene ligger tett. Legg til ett i en annen kant av kartet, så
            blir dreiningen sikrere.
          </p>
        )}
        {nok && plassering && !dpi && (rasterDpi(plassering) < 60 || rasterDpi(plassering) > 1300) && (
          <p className="varsel">
            Oppløsningen ser ikke riktig ut for et kart i {målestokkTekst(målestokk)}.
            Sjekk at målestokken stemmer.
          </p>
        )}
        {(feil || regnefeil) && <p className="feil">{feil ?? regnefeil}</p>}

        <div className="knapperad">
          <button onClick={leggTil} disabled={!bildeKlar} className={nok ? '' : 'gronn'}>
            Legg til punkt {punkter.length + 1}
          </button>
          <button
            className="gronn"
            disabled={!nok || !plassering}
            onClick={() => plassering && onFerdig(plassering)}
          >
            Bruk georefereringen
          </button>
          <button onClick={onClose}>Avbryt</button>
        </div>
      </div>
    </div>
  )
}
