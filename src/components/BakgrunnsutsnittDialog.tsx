import { useEffect, useRef, useState } from 'react'
import { Map as MapLibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { kobleMidtknappPan, useHoppTilPosisjon } from './editorHooks'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import {
  UNDERLAG,
  byggStil,
  underlag,
  velgStartvisning,
  type Kartvisning,
  type UnderlagId,
} from '../lib/bakgrunnskart'
import { kobleFlisbilder } from './flisbilder'
import {
  dpiVed,
  lagBakgrunnsbilde,
  planleggBilde,
  type Bakgrunnsbilde,
  type Utsnitt,
} from '../lib/bakgrunnsbilde'
import { haversineM } from '../lib/geo'

export interface BakgrunnsutsnittDialogProps {
  /** Navnet kartbildet får, uten endelse. */
  navn: string
  sisteVisning: Kartvisning | null
  egenPosisjon: { lat: number; lon: number } | null
  onFerdig: (bilde: Bakgrunnsbilde) => void
  onClose: () => void
}

/** Hvor stor del av kartflaten rammen holder seg unna kanten, i hver retning. */
const MARG = 0.07
const KILDE_NØKKEL = 'bakgrunnsutsnitt.kilde'

/**
 * MapLibre-stilen under en kilde. MapAnt er ikke i web-mercator: flisene
 * legges oppå Kartverket grå som bilder (`kobleFlisbilder`), så det står noe
 * også der MapAnt mangler.
 */
function stilFor(id: UnderlagId) {
  return byggStil(id === 'mapant' ? 'graatone' : id)
}

/**
 * Å velge et utsnitt av Kartverket, flyfoto, OpenStreetMap eller MapAnt som kart.
 *
 * Brukeren flytter og zoomer til rammen dekker området løypene skal ligge i.
 * Utsnittet hentes som ett bilde og blir et georeferert bildekart, se
 * lib/bakgrunnsbilde.ts.
 */
export function BakgrunnsutsnittDialog({
  navn,
  sisteVisning,
  egenPosisjon,
  onFerdig,
  onClose,
}: BakgrunnsutsnittDialogProps) {
  const flate = useRef<HTMLDivElement | null>(null)
  const kartet = useRef<MapLibreMap | null>(null)
  const [kildeId, setKildeId] = useState<UnderlagId>(() => {
    const lagret = localStorage.getItem(KILDE_NØKKEL)
    return lagret ? underlag(lagret).id : 'topo'
  })
  const påførtKilde = useRef(kildeId)
  const flisbilder = useRef<{ fjern: () => void } | null>(null)
  /** Legger MapAnt-flisene i kartet, eller tar dem bort. */
  const settFlisbilder = (map: MapLibreMap, id: UnderlagId) => {
    flisbilder.current?.fjern()
    flisbilder.current = null
    if (id !== 'mapant') return
    flisbilder.current = kobleFlisbilder(map, underlag(id).nett)
  }
  const startRef = useRef<Kartvisning | null>(null)
  if (!startRef.current) startRef.current = velgStartvisning(null, sisteVisning, egenPosisjon)
  const [utsnitt, setUtsnitt] = useState<Utsnitt | null>(null)
  const [henter, setHenter] = useState<{ ferdig: number; totalt: number } | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const avbryt = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!flate.current) return
    const start = startRef.current!
    const map = new MapLibreMap({
      container: flate.current,
      style: stilFor(påførtKilde.current),
      center: [start.lon, start.lat],
      zoom: start.zoom,
      // Bildet legges nord opp, så kartet skal stå slik det blir.
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    const les = () => {
      const el = map.getContainer()
      const b = el.clientWidth
      const h = el.clientHeight
      const ov = map.unproject([b * MARG, h * MARG])
      const nh = map.unproject([b * (1 - MARG), h * (1 - MARG)])
      setUtsnitt({ vest: ov.lng, nord: ov.lat, øst: nh.lng, sør: nh.lat })
    }
    map.on('load', les)
    map.on('moveend', les)
    map.on('resize', les)
    const frigiMidtPan = kobleMidtknappPan(map)
    kartet.current = map
    settFlisbilder(map, påførtKilde.current)
    return () => {
      flisbilder.current?.fjern()
      flisbilder.current = null
      frigiMidtPan()
      map.remove()
      kartet.current = null
    }
  }, [])

  useHoppTilPosisjon(kartet, startRef.current, egenPosisjon)

  useEffect(() => {
    localStorage.setItem(KILDE_NØKKEL, kildeId)
    if (kildeId === påførtKilde.current) return
    påførtKilde.current = kildeId
    const map = kartet.current
    if (!map) return
    flisbilder.current?.fjern()
    flisbilder.current = null
    map.setStyle(stilFor(kildeId))
    settFlisbilder(map, kildeId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kildeId])

  useEffect(() => () => avbryt.current?.abort(), [])

  const plan = utsnitt ? planleggBilde(utsnitt, kildeId) : null
  const bredde = utsnitt
    ? haversineM((utsnitt.sør + utsnitt.nord) / 2, utsnitt.vest, (utsnitt.sør + utsnitt.nord) / 2, utsnitt.øst)
    : 0
  const høyde = utsnitt ? haversineM(utsnitt.sør, utsnitt.vest, utsnitt.nord, utsnitt.vest) : 0
  const kilde = underlag(kildeId)

  const hent = async () => {
    if (!utsnitt || !plan) return
    setFeil(null)
    setHenter({ ferdig: 0, totalt: 1 })
    const ctrl = new AbortController()
    avbryt.current = ctrl
    try {
      const bilde = await lagBakgrunnsbilde(
        utsnitt,
        kildeId,
        `${navn} (${kilde.navn})`,
        (ferdig, totalt) => setHenter({ ferdig, totalt }),
        ctrl.signal,
      )
      onFerdig(bilde)
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setFeil(err instanceof Error ? err.message : 'Klarte ikke å hente kartet.')
      }
    } finally {
      setHenter(null)
      avbryt.current = null
    }
  }

  return (
    <div className="overlegg">
      <div className="dialog bakgrunnskart" role="dialog" aria-label="Bakgrunnskart som kart">
        <h2>Legg løypene på et bakgrunnskart</h2>
        <p className="hjelp">
          Flytt og zoom til rammen dekker området løypene skal ligge i. Utsnittet
          hentes som ett bilde og blir kartet i løpet — til løypelegging,
          utskrift og utsetting.
        </p>

        <div className="kartvalg" role="group" aria-label="Bakgrunnskart">
          {UNDERLAG.map((k) => (
            <button
              key={k.id}
              aria-pressed={k.id === kildeId}
              title={k.hjelp}
              disabled={Boolean(henter)}
              onClick={() => setKildeId(k.id)}
            >
              {k.navn}
            </button>
          ))}
        </div>

        <div className="kalibreringskart">
          <div className="bakgrunnsflate">
            <div ref={flate} className="bakgrunnskart-kart" />
            <div
              className="utsnittsramme"
              aria-hidden="true"
              style={{ inset: `${MARG * 100}%` }}
            />
          </div>
        </div>

        <p className="hjelp">
          {utsnitt && (
            <>
              Området: {(bredde / 1000).toFixed(1).replace('.', ',')} ×{' '}
              {(høyde / 1000).toFixed(1).replace('.', ',')} km
              {plan &&
                ` · ${plan.bredde} × ${plan.høyde} piksler, om lag ${Math.round(dpiVed(plan, 10000))} dpi skrevet ut i 1:10 000`}
              {' · '}
            </>
          )}
          {kilde.hjelp} {kilde.attribution}.
        </p>
        {utsnitt && !plan && (
          <p className="feil">
            Området er for stort til å skrives ut skarpt. Zoom inn til området
            løypene skal ligge i.
          </p>
        )}
        {kildeId === 'mapant' && (
          <p className="hjelp">
            MapAnt er laget av laserdata av datamaskinen, ikke gått opp i
            terrenget, og kan ha feil. Det kan brukes til ikke-kommersiell
            orientering, med kreditering (den står nede i hjørnet av kartet).
          </p>
        )}
        {kildeId === 'osm' && (
          <p className="hjelp">
            OpenStreetMap ber om at man ikke henter store områder fra kartserveren
            deres. Hold utsnittet så lite som løypene trenger.
          </p>
        )}
        {feil && <p className="feil">{feil}</p>}

        <div className="knapperad">
          <button className="gronn" disabled={!plan || Boolean(henter)} onClick={() => void hent()}>
            {henter ? `Henter kartet … ${henter.ferdig} / ${henter.totalt}` : 'Bruk dette utsnittet'}
          </button>
          <button
            onClick={() => {
              avbryt.current?.abort()
              onClose()
            }}
          >
            Avbryt
          </button>
        </div>
      </div>
    </div>
  )
}
