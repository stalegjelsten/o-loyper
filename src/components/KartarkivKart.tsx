import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { LngLatBounds, Map as MapLibreMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { kobleMidtknappPan } from './editorHooks'
// Peker MapLibre på workeren sin, se lib/maplibreWorker.ts.
import '../lib/maplibreWorker'
import { byggStil } from '../lib/bakgrunnskart'
import {
  type Arkivkart,
  annenKlubb,
  KARTSLAG,
  kartslag,
  nesteUnderTrykk,
  omrissAreal,
  omrissMidt,
  slagfarge,
} from '../lib/kartarkiv'
import {
  type Eiendom,
  FARGE_SMÅ,
  FARGE_UKJENT,
  matrikkeltekst,
  type OffentligOmråde,
  offentligslag,
} from '../lib/grunneiere'

export interface KartarkivKartProps {
  kart: Arkivkart[]
  /** Kartet som er valgt, og står uthevet. */
  valgt?: string | null
  onVelg: (id: string) => void
  /** Klassen på flaten, når den skal ha en annen størrelse enn i administrasjonen. */
  className?: string
  /** Lagt over kartet, øverst til venstre: filteret og tegnforklaringen (`Kartslagfilter`). */
  children?: ReactNode
  /**
   * Eiendomsteigene fra Matrikkelen, tegnet over omrissene (`lib/grunneiere.ts`)
   * i fargen `farger` gir (`eiendomsfarge`), den uthevede i rosa, og de
   * offentlige områdene med stiplet kant over dem.
   */
  eiendommer?: {
    liste: Eiendom[]
    farger: Map<string, string>
    /**
     * De små private eiendommene (`erSmåPrivat`): tegnet i én farge uten
     * kant, så et boligfelt står som én flate.
     */
    små?: Set<string>
    uthevet: string | null
    områder: OffentligOmråde[]
  } | null
  /** En teig er trykket på. */
  onVelgEiendom?: (nøkkel: string) => void
}

const EIENDOMSKILDE = 'eiendommer'
const OMRÅDEKILDE = 'offentlige-omrader'
const TOM = { type: 'FeatureCollection' as const, features: [] }

/** Fargen til hvert slag som MapLibre-uttrykk, etter `slag` på omrisset. */
const SLAGFARGE = [
  'match',
  ['get', 'slag'],
  ...KARTSLAG.flatMap((s) => [s.verdi, s.farge]),
  slagfarge('annet'),
] as unknown as string

/** Det valgte kartet, i alle slag. */
const VALGTFARGE = '#c2185b'

const KILDE = 'kartarkiv'
/** Midten av Norge, for et arkiv uten kart med omriss. */
const NORGE: [number, number] = [10.75, 61.5]

/**
 * Oversiktskartet i kartarkivet: omrisset av hvert kart over Kartverkets
 * kart i gråtoner, med navnet midt i, farget etter slaget (skog, sprint eller annet,
 * `kartslag`). Det valgte står i rosa. Et trykk på omrisset eller navnet
 * velger kartet. Der omriss ligger oppå hverandre, ligger det minste øverst,
 * og et nytt trykk på samme sted velger kartet under det valgte
 * (`nesteUnderTrykk`), så man kan bla seg ned gjennom stabelen.
 * Kart uten omriss (ikke georeferert) står ikke her. Se `lib/kartarkiv.ts`.
 */
export function KartarkivKart({
  kart,
  valgt = null,
  onVelg,
  className,
  children,
  eiendommer = null,
  onVelgEiendom,
}: KartarkivKartProps) {
  const flate = useRef<HTMLDivElement>(null)
  const kartet = useRef<MapLibreMap | null>(null)
  const merker = useRef<Marker[]>([])
  const velg = useRef(onVelg)
  velg.current = onVelg
  const velgEiendom = useRef(onVelgEiendom)
  velgEiendom.current = onVelgEiendom
  const valgtNå = useRef(valgt)
  valgtNå.current = valgt
  /** Om kartet er zoomet til omrissene ennå: bare første gang det får noen. */
  const tilpasset = useRef(false)

  // Lista og valget er stabile mellom tegningene (memoisert hos den som
  // viser kartet), så omrissene bygges og sendes til kartet bare når de endres.
  const geojson = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      // Det som står sist, tegnes øverst: de store først, det valgte til slutt.
      features: kart
        .filter((k) => k.omriss)
        .map((k) => ({ k, areal: omrissAreal(k.omriss!) }))
        .sort((a, b) => Number(a.k.id === valgt) - Number(b.k.id === valgt) || b.areal - a.areal)
        .flatMap(({ k, areal }) =>
          k.omriss
            ? [
                {
                  type: 'Feature' as const,
                  id: undefined,
                  properties: {
                    id: k.id,
                    valgt: k.id === valgt,
                    slag: kartslag(k),
                    areal,
                  },
                  geometry: {
                    type: 'Polygon' as const,
                    coordinates: [[...k.omriss, k.omriss[0]]],
                  },
                },
              ]
            : [],
        ),
    }),
    [kart, valgt],
  )
  /** Det siste som skal tegnes, til kilden lages når stilen er lastet. */
  const sisteData = useRef(geojson)
  sisteData.current = geojson

  const teiger = useMemo(
    () =>
      eiendommer
        ? {
            type: 'FeatureCollection' as const,
            features: eiendommer.liste.flatMap((e) =>
              e.teiger.map((t) => ({
                type: 'Feature' as const,
                properties: {
                  nøkkel: e.nøkkel,
                  navn: `${matrikkeltekst(e)} ${e.bruksnavn}`.trim(),
                  farge: eiendommer.små?.has(e.nøkkel)
                    ? FARGE_SMÅ
                    : (eiendommer.farger.get(e.nøkkel) ?? FARGE_UKJENT),
                  liten: eiendommer.små?.has(e.nøkkel) ?? false,
                  uthevet: e.nøkkel === eiendommer.uthevet,
                },
                geometry: { type: 'Polygon' as const, coordinates: [[...t, t[0]]] },
              })),
            ),
          }
        : TOM,
    [eiendommer],
  )
  const sisteTeiger = useRef(teiger)
  sisteTeiger.current = teiger
  const områder = useMemo(
    () =>
      eiendommer
        ? {
            type: 'FeatureCollection' as const,
            features: eiendommer.områder.flatMap((o) =>
              o.ringer.map((r) => ({
                type: 'Feature' as const,
                properties: { farge: offentligslag(o.slag).farge },
                geometry: { type: 'Polygon' as const, coordinates: [[...r, r[0]]] },
              })),
            ),
          }
        : TOM,
    [eiendommer],
  )
  const sisteOmråder = useRef(områder)
  sisteOmråder.current = områder

  useEffect(() => {
    if (!flate.current) return
    const map = new MapLibreMap({
      container: flate.current,
      // Gråtoner, så de fargede omrissene synes; det topografiske er grønt nesten overalt.
      style: byggStil('graatone'),
      center: NORGE,
      zoom: 4,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    // Lagene legges på nytt etter hver stil; kilden fylles i effekten under.
    map.on('style.load', () => {
      if (map.getSource(KILDE)) return
      map.addSource(KILDE, {
        type: 'geojson',
        data: sisteData.current,
      })
      map.addLayer({
        id: 'kartarkiv-flate',
        type: 'fill',
        source: KILDE,
        paint: {
          'fill-color': ['case', ['get', 'valgt'], VALGTFARGE, SLAGFARGE],
          'fill-opacity': ['case', ['get', 'valgt'], 0.35, 0.22],
        },
      })
      // En hvit kant under fargen, så omrisset skiller seg fra kartet under.
      map.addLayer({
        id: 'kartarkiv-halo',
        type: 'line',
        source: KILDE,
        paint: {
          'line-color': '#ffffff',
          'line-width': ['case', ['get', 'valgt'], 6, 4.5],
          'line-opacity': 0.9,
        },
      })
      map.addLayer({
        id: 'kartarkiv-kant',
        type: 'line',
        source: KILDE,
        paint: {
          'line-color': ['case', ['get', 'valgt'], VALGTFARGE, SLAGFARGE],
          'line-width': ['case', ['get', 'valgt'], 3, 2.5],
        },
      })
    })
    // Eiendomsteigene over omrissene, når de er hentet.
    map.on('style.load', () => {
      if (map.getSource(EIENDOMSKILDE)) return
      map.addSource(EIENDOMSKILDE, { type: 'geojson', data: sisteTeiger.current })
      map.addLayer({
        id: 'eiendom-flate',
        type: 'fill',
        source: EIENDOMSKILDE,
        paint: {
          'fill-color': ['case', ['get', 'uthevet'], VALGTFARGE, ['get', 'farge']],
          'fill-opacity': ['case', ['get', 'uthevet'], 0.45, 0.18],
        },
      })
      map.addLayer({
        id: 'eiendom-kant',
        type: 'line',
        source: EIENDOMSKILDE,
        // De små private står uten kant, så et boligfelt blir én flate.
        filter: ['any', ['!', ['get', 'liten']], ['get', 'uthevet']],
        paint: {
          'line-color': ['case', ['get', 'uthevet'], VALGTFARGE, '#424242'],
          'line-width': ['case', ['get', 'uthevet'], 2.5, 0.8],
        },
      })
      // De offentlige områdene: bare kanten, stiplet, så teigene under synes.
      map.addSource(OMRÅDEKILDE, { type: 'geojson', data: sisteOmråder.current })
      map.addLayer({
        id: 'offentlig-kant',
        type: 'line',
        source: OMRÅDEKILDE,
        paint: {
          'line-color': ['get', 'farge'],
          'line-width': 3,
          'line-dasharray': [2, 1.5],
        },
      })
    })
    map.on('click', 'eiendom-flate', (e) => {
      const nøkkel = e.features?.[0]?.properties?.nøkkel
      if (typeof nøkkel === 'string') velgEiendom.current?.(nøkkel)
    })
    map.on('mousemove', 'eiendom-flate', (e) => {
      map.getCanvas().title = String(e.features?.[0]?.properties?.navn ?? '')
    })
    map.on('mouseleave', 'eiendom-flate', () => {
      map.getCanvas().title = ''
    })
    map.on('click', 'kartarkiv-flate', (e) => {
      // Et trykk på en eiendom velger eiendommen, ikke kartet under.
      if (map.getLayer('eiendom-flate') && map.queryRenderedFeatures(e.point, { layers: ['eiendom-flate'] }).length) {
        return
      }
      // Alle omrissene under trykket, det minste øverst; et nytt trykk der går ett lag ned.
      const under = new Map<string, number>()
      for (const f of e.features ?? []) {
        const id = f.properties?.id
        if (typeof id === 'string') under.set(id, Number(f.properties?.areal) || 0)
      }
      const rekke = [...under].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
      const id = nesteUnderTrykk(
        rekke.map(([id]) => id),
        valgtNå.current,
      )
      if (id) velg.current(id)
    })
    map.on('mouseenter', 'kartarkiv-flate', () => {
      map.getCanvas().style.cursor = 'pointer'
    })
    map.on('mouseleave', 'kartarkiv-flate', () => {
      map.getCanvas().style.cursor = ''
    })
    const frigiMidtPan = kobleMidtknappPan(map)
    kartet.current = map
    return () => {
      frigiMidtPan()
      for (const m of merker.current) m.remove()
      merker.current = []
      map.remove()
      kartet.current = null
    }
  }, [])

  // Omrissene, hver gang lista eller valget endrer seg.
  useEffect(() => {
    const map = kartet.current
    if (!map) return
    // Uten kilde er stilen ikke lastet ennå, og da tar `style.load` med dataene.
    const kilde = map.getSource(KILDE) as { setData?: (d: unknown) => void } | undefined
    kilde?.setData?.(geojson)
  }, [geojson])

  useEffect(() => {
    const kilde = kartet.current?.getSource(EIENDOMSKILDE) as { setData?: (d: unknown) => void } | undefined
    kilde?.setData?.(teiger)
  }, [teiger])

  useEffect(() => {
    const kilde = kartet.current?.getSource(OMRÅDEKILDE) as { setData?: (d: unknown) => void } | undefined
    kilde?.setData?.(områder)
  }, [områder])

  // Navnene som merker midt i hvert kart: stilen har ingen skrift å tegne dem med.
  useEffect(() => {
    const map = kartet.current
    if (!map) return
    for (const m of merker.current) m.remove()
    merker.current = kart.flatMap((k) => {
      if (!k.omriss) return []
      const el = document.createElement('button')
      el.type = 'button'
      el.className = `kartarkiv-merke${k.id === valgt ? ' valgt' : ''}`
      el.style.setProperty('--slagfarge', slagfarge(kartslag(k)))
      el.textContent = k.navn
      // Et kart en annen klubb eier, får eieren under navnet.
      const eier = annenKlubb(k)
      if (eier) {
        const linje = document.createElement('small')
        linje.className = 'kartarkiv-merke-eier'
        linje.textContent = eier
        el.append(linje)
      }
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        velg.current(k.id)
      })
      return [new Marker({ element: el }).setLngLat(omrissMidt(k.omriss)).addTo(map)]
    })

    const medOmriss = kart.filter((k) => k.omriss)
    if (!tilpasset.current && medOmriss.length > 0) {
      tilpasset.current = true
      const grenser = new LngLatBounds()
      for (const k of medOmriss) for (const p of k.omriss!) grenser.extend(p)
      map.fitBounds(grenser, { padding: 40, maxZoom: 13, duration: 0 })
    }
  }, [kart, valgt])

  // Et kart som velges i lista, flyttes inn i synsfeltet.
  useEffect(() => {
    const map = kartet.current
    const k = kart.find((x) => x.id === valgt)
    if (!map || !k?.omriss) return
    const grenser = new LngLatBounds()
    for (const p of k.omriss) grenser.extend(p)
    const synlig = map.getBounds()
    if (!synlig.contains(grenser.getNorthEast()) || !synlig.contains(grenser.getSouthWest())) {
      map.fitBounds(grenser, { padding: 60, maxZoom: 13 })
    }
  }, [valgt, kart])

  return (
    <div className={`kartarkiv-kartramme ${className ?? 'kartarkiv-kart'}`}>
      <div ref={flate} className="kartarkiv-kartflate" aria-label="Kartene i kartarkivet" />
      {children && <div className="kartarkiv-kartlag">{children}</div>}
    </div>
  )
}
