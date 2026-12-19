import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from 'react'
import { Map as MapLibreMap, type GeoJSONSource } from 'maplibre-gl'
import type { Feature, FeatureCollection } from 'geojson'
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FileText,
  Diff,
  FolderOpen,
  Keyboard,
  Link,
  LinkOff,
  SeparatorVertical,
  X,
} from 'lucide-react'
import { Portal } from './Ark'
import { kobleMidtknappPan } from './editorHooks'
import '../lib/maplibreWorker'
import { mmToSynth } from '../lib/geo'
import { filtype } from '../lib/filslipp'
import { PdfForhandsvisning } from './PdfForhandsvisning'
import { georefFromMap } from '../lib/ocadGeoref'
import type { Georef } from '../lib/types'
import { lazyNamed } from './lazyNamed'
import type { Rapportpost } from './Forskjellsrapport'
import type { Rapportlager } from './KartrapportDialog'
import type { Rapportkart } from '../lib/kartrapport'
import { filkart } from '../lib/originalfiler'
import { Hurtigtaster, type Tastegruppe } from './Hurtigtaster'
import {
  endringsposterFra,
  forskjellsnøkkel,
  geometri,
  invers,
  opptelling,
  påAffin,
  type Forskjell,
  type Forskjellsart,
} from '../lib/kartforskjell'
import { nyForskjellsarbeider } from '../lib/kartforskjellArbeider'
import { kobleKartdeler } from '../lib/kartdeler'
import type { OcadMapResult } from '../lib/ocadMap'
import { byggKartstil } from '../lib/ocadStil'
import {
  affinHøyreTilVenstre,
  dreininger,
  forskyvningMellom,
  INGEN_FORSKYVNING,
  kanJustereEtterTerreng,
  overførZoom,
  standardJustering,
  tilHøyre,
  tilVenstre,
  type Forskyvning,
  type Justering,
} from '../lib/kartsammenligning'
import './Kartsammenligning.css'

/** Det «?» viser. En ny tast i sammenligningen skal inn her. */
const HURTIGTASTER: Tastegruppe[] = [
  {
    gruppe: 'Forskjeller',
    taster: [
      ['→ / ↓', 'Neste forskjell'],
      ['← / ↑', 'Forrige forskjell'],
      ['M', 'Med i rapporten, eller ut igjen'],
      ['K', 'Skriv en kommentar til karttegneren'],
      ['Enter', 'I kommentaren: ferdig, og videre til neste'],
    ],
  },
  {
    gruppe: 'Kartene',
    taster: [
      ['← / →', 'På glidestreken: flytt streken'],
      ['?', 'Vis hurtigtastene'],
      ['Esc', 'Lukk sammenligningen'],
    ],
  },
]

const Forskjellsrapport = lazyNamed(() => import('./Forskjellsrapport'), 'Forskjellsrapport')

/** Et kart som kan stå i en av rutene: en kartversjon, eller en fil som ikke er lastet opp. */
export interface Sammenligningskilde {
  id: string
  /** «v3 · Kart 2026.ocd» */
  navn: string
  /** «I bruk», «Ikke lastet opp» */
  merknad?: string
  hent: () => Promise<OcadMapResult>
  /**
   * Selve kartfila, til forskjellene objekt for objekt (lib/kartforskjell.ts).
   * Uten den, eller når fila ikke er OCAD, vises ikke forskjellene.
   */
  fil?: () => Promise<ArrayBuffer>
  /** Hvor kartet kommer fra, så en lagret rapport finner det igjen (lib/kartrapport.ts). */
  rapportkart?: Rapportkart
}

/** Fargene forskjellene markeres med. Sterke og mettede, så de skiller seg fra kartfargene. */
const FORSKJELLSFARGE: Record<Forskjellsart, string> = {
  ny: '#00b33c',
  borte: '#e5002b',
  endret: '#ff8a00',
}

const FORSKJELLSNAVN: Record<Forskjellsart, string> = {
  ny: 'Nye',
  borte: 'Borte',
  endret: 'Endret',
}

const FORSKJELLSKILDE = 'forskjeller'
const FORSKJELLSLAG = ['fs-flate', 'fs-kant', 'fs-linje', 'fs-skygge', 'fs-punkt'] as const

/** Lagene som tegner forskjellene oppå kartet. Dataene settes i en effekt. */
function leggTilForskjellslag(map: MapLibreMap) {
  map.addSource(FORSKJELLSKILDE, {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })
  const farge = [
    'match',
    ['get', 'art'],
    'ny',
    FORSKJELLSFARGE.ny,
    'borte',
    FORSKJELLSFARGE.borte,
    FORSKJELLSFARGE.endret,
  ] as unknown as string
  const egen = ['!', ['get', 'skygge']] as const
  const flate = ['==', ['geometry-type'], 'Polygon'] as const
  const punkt = ['==', ['geometry-type'], 'Point'] as const
  map.addLayer({
    id: 'fs-flate',
    type: 'fill',
    source: FORSKJELLSKILDE,
    filter: ['all', flate, egen] as never,
    paint: { 'fill-color': farge, 'fill-opacity': 0.1 },
  })
  map.addLayer({
    id: 'fs-kant',
    type: 'line',
    source: FORSKJELLSKILDE,
    filter: ['all', ['!', punkt], egen] as never,
    paint: { 'line-color': '#ffffff', 'line-width': 6, 'line-opacity': 0.8 },
  })
  map.addLayer({
    id: 'fs-linje',
    type: 'line',
    source: FORSKJELLSKILDE,
    filter: ['all', ['!', punkt], egen] as never,
    paint: { 'line-color': farge, 'line-width': 3 },
  })
  // Det som står i det andre kartet, stiplet: hvor noe nytt kommer, eller hvor
  // noe borte stod.
  map.addLayer({
    id: 'fs-skygge',
    type: 'line',
    source: FORSKJELLSKILDE,
    filter: ['all', ['!', punkt], ['get', 'skygge']] as never,
    paint: {
      'line-color': farge,
      'line-width': 2,
      'line-dasharray': [2, 2],
      'line-opacity': 0.9,
    },
  })
  map.addLayer({
    id: 'fs-punkt',
    type: 'circle',
    source: FORSKJELLSKILDE,
    filter: punkt as never,
    paint: {
      'circle-radius': 10,
      'circle-color': 'rgba(0,0,0,0)',
      'circle-stroke-color': farge,
      'circle-stroke-width': ['case', ['get', 'skygge'], 1.5, 3] as never,
    },
  })
}

/**
 * Gjør den valgte forskjellen tydeligere enn de andre: tykkere, og de andre
 * tonet ned, så man ser hvilken man står på. Uten noen valgt står alle likt.
 */
function merkValgt(map: MapLibreMap, i: number | null) {
  if (!map.getLayer('fs-linje')) return
  const valgt = ['==', ['get', 'i'], i ?? -1]
  const styrke = (på: number, av: number, ingen = på) =>
    (i === null ? ingen : ['case', valgt, på, av]) as never
  map.setPaintProperty('fs-linje', 'line-width', styrke(6, 2, 3))
  map.setPaintProperty('fs-linje', 'line-opacity', styrke(1, 0.25))
  map.setPaintProperty('fs-kant', 'line-width', styrke(10, 4, 6))
  map.setPaintProperty('fs-kant', 'line-opacity', styrke(0.9, 0.15, 0.8))
  map.setPaintProperty('fs-skygge', 'line-width', styrke(4, 1.5, 2))
  map.setPaintProperty('fs-skygge', 'line-opacity', styrke(1, 0.2, 0.9))
  map.setPaintProperty('fs-punkt', 'circle-radius', styrke(16, 8, 10))
  map.setPaintProperty('fs-punkt', 'circle-stroke-opacity', styrke(1, 0.25))
  map.setPaintProperty('fs-flate', 'fill-opacity', styrke(0.3, 0.03, 0.1))
  // Den valgte tegnes øverst, over naboene den ellers kunne gjemme seg under.
  for (const lag of ['fs-kant', 'fs-linje', 'fs-skygge'] as const) {
    map.setLayoutProperty(lag, 'line-sort-key', ['case', valgt, 1, 0] as never)
  }
  map.setLayoutProperty('fs-punkt', 'circle-sort-key', ['case', valgt, 1, 0] as never)
}

type Side = 0 | 1
type Modus = 'side' | 'glid'

interface Rute {
  id: string
  data?: OcadMapResult
  feil?: string
}

/**
 * To kart ved siden av hverandre, som følger hverandre.
 *
 * Til å se en ny kartfil opp mot den man har jobbet i: zoom og panorer i det
 * ene, så står det andre over det samme terrenget. «Side ved side» viser dem i
 * hver sin rute, med et merke i den andre ruta der musa står. «Glidebryter»
 * legger dem oppå hverandre, og en loddrett strek som dras, viser det ene til
 * venstre for den og det andre til høyre.
 *
 * Utsnittet regnes om gjennom koordinatsystemet når begge filene er
 * georeferert i det samme, ellers gjennom kartmillimeterne (se
 * lib/kartsammenligning.ts). Står de likevel ikke likt, løsnes de med
 * lenkeknappen, det ene dras på plass, og de låses igjen.
 */
export function Kartsammenligning({
  kilder: startkilder,
  venstre: startVenstre,
  høyre: startHøyre,
  lesFil,
  georef,
  gjeldendeId,
  tittel,
  rapportlager,
  onÅpneRapport,
  onClose,
}: {
  kilder: Sammenligningskilde[]
  venstre: string
  høyre: string
  /** Kalibreringen til kartet som er i bruk (`gjeldendeId`), til GPX og GeoJSON i rapporten. */
  georef: Georef | null
  gjeldendeId: string
  /** Arrangementet, som tittel på rapporten til karttegneren. */
  tittel: string
  /** Leser en kartfil fra disken, uten å laste den opp. */
  lesFil: (fil: File) => Promise<OcadMapResult>
  /** Rapportene på serveren, når arrangementet er delt. */
  rapportlager?: Rapportlager
  /** Åpner «Rapporter til karttegneren» med en lagret rapport. */
  onÅpneRapport?: (id: string) => void
  onClose: () => void
}) {
  const [kilder, setKilder] = useState(startkilder)
  const [ruter, setRuter] = useState<[Rute, Rute]>([{ id: startVenstre }, { id: startHøyre }])
  const [modus, setModus] = useState<Modus>('side')
  const [glid, setGlid] = useState(50)
  const [låst, setLåst] = useState(true)
  const [justering, setJustering] = useState<Justering>('ark')
  const [forskyvning, setForskyvning] = useState<Forskyvning>(INGEN_FORSKYVNING)
  const [zoomskift, setZoomskift] = useState(0)
  const [speil, setSpeil] = useState<{
    side: Side
    x: number
    y: number
  } | null>(null)

  // Hvert kart leses én gang, også om det byttes bort og tilbake.
  const lest = useRef(new Map<string, Promise<OcadMapResult>>())
  const hent = useCallback(
    (id: string) => {
      let p = lest.current.get(id)
      if (!p) {
        const kilde = kilder.find((k) => k.id === id)
        p = kilde ? kilde.hent() : Promise.reject(new Error('Fant ikke kartet.'))
        lest.current.set(id, p)
        p.catch(() => lest.current.delete(id))
      }
      return p
    },
    [kilder],
  )

  const venstreId = ruter[0].id
  const høyreId = ruter[1].id
  useEffect(() => {
    let avbrutt = false
    ;([venstreId, høyreId] as const).forEach((id, i) => {
      void hent(id).then(
        (data) => {
          if (avbrutt) return
          setRuter((r) => {
            if (r[i]!.id !== id) return r
            const ny = [...r] as [Rute, Rute]
            ny[i] = { id, data }
            return ny
          })
        },
        (e: unknown) => {
          if (avbrutt) return
          setRuter((r) => {
            if (r[i]!.id !== id) return r
            const ny = [...r] as [Rute, Rute]
            ny[i] = {
              id,
              feil: e instanceof Error ? e.message : 'Klarte ikke å lese kartet.',
            }
            return ny
          })
        },
      )
    })
    return () => {
      avbrutt = true
    }
  }, [venstreId, høyreId, hent])

  const crsV = ruter[0].data?.crs
  const crsH = ruter[1].data?.crs
  const terrengMulig = Boolean(crsV && crsH && kanJustereEtterTerreng(crsV, crsH))

  // Et nytt par kart stilles etter terrenget når det går, og uten forskyvning.
  useEffect(() => {
    if (!crsV || !crsH) return
    setJustering(standardJustering(crsV, crsH))
    setForskyvning(INGEN_FORSKYVNING)
    setZoomskift(0)
  }, [crsV, crsH])

  // --- Kartene ---
  const flater = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const
  const kart = useRef<[MapLibreMap | null, MapLibreMap | null]>([null, null])
  const [klar, setKlar] = useState<[boolean, boolean]>([false, false])

  /** Det synkroniseringen trenger, lest fra hendelsene uten å bygge dem på nytt. */
  const oppsett = useRef({
    justering,
    forskyvning,
    zoomskift,
    låst,
    crsV,
    crsH,
  })
  oppsett.current = { justering, forskyvning, zoomskift, låst, crsV, crsH }
  const synker = useRef(false)

  /** Flytter den andre ruta dit `fra` står. `tving` gjør det også når kartene er løsnet. */
  const følg = useCallback((fra: Side, tving = false) => {
    const o = oppsett.current
    const a = kart.current[fra]
    const b = kart.current[fra === 0 ? 1 : 0]
    if (synker.current || !(o.låst || tving) || !a || !b || !o.crsV || !o.crsH) return
    const c = a.getCenter()
    const punkt: [number, number] = [c.lng, c.lat]
    const center =
      fra === 0
        ? tilHøyre(punkt, o.crsV, o.crsH, o.justering, o.forskyvning)
        : tilVenstre(punkt, o.crsV, o.crsH, o.justering, o.forskyvning)
    const zoom =
      fra === 0
        ? overførZoom(a.getZoom(), o.crsV, o.crsH, o.justering) + o.zoomskift
        : overførZoom(a.getZoom() - o.zoomskift, o.crsH, o.crsV, o.justering)
    synker.current = true
    try {
      b.jumpTo({ center, zoom })
    } finally {
      synker.current = false
    }
  }, [])

  const dataV = ruter[0].data
  const dataH = ruter[1].data
  for (const [side, data] of [
    [0, dataV],
    [1, dataH],
  ] as const) {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- fast antall, fast rekkefølge
    useEffect(() => {
      const flate = flater[side].current
      if (!flate || !data) return
      const { stil, frigi } = byggKartstil(data)
      const map = new MapLibreMap({
        container: flate,
        style: stil,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
        maxZoom: 24,
        // Piltastene blar i forskjellene.
        keyboard: false,
      })
      map.touchZoomRotate.disableRotation()
      const frigiDeler = kobleKartdeler(map, data)
      const frigiMidtPan = kobleMidtknappPan(map)
      kart.current[side] = map

      const annen = kart.current[side === 0 ? 1 : 0]
      if (annen) {
        // Den nye ruta tar utsnittet til den som alt står.
        følg(side === 0 ? 1 : 0, true)
      } else {
        const [v, s, ø, n] = data.bounds
        map.fitBounds(
          [
            [v, s],
            [ø, n],
          ],
          { padding: 24, animate: false },
        )
      }
      map.on('move', () => følg(side))
      map.on('mousemove', (e) => {
        const o = oppsett.current
        const b = kart.current[side === 0 ? 1 : 0]
        if (!b || !o.crsV || !o.crsH) return
        const p: [number, number] = [e.lngLat.lng, e.lngLat.lat]
        const der =
          side === 0
            ? tilHøyre(p, o.crsV, o.crsH, o.justering, o.forskyvning)
            : tilVenstre(p, o.crsV, o.crsH, o.justering, o.forskyvning)
        const { x, y } = b.project(der)
        setSpeil({ side: side === 0 ? 1 : 0, x, y })
      })
      map.on('mouseout', () => setSpeil(null))
      map.on('click', (e) => {
        const lag = FORSKJELLSLAG.filter((l) => map.getLayer(l))
        if (lag.length === 0) return
        const treff = map.queryRenderedFeatures(
          [
            [e.point.x - 6, e.point.y - 6],
            [e.point.x + 6, e.point.y + 6],
          ],
          { layers: [...lag] },
        )
        const i = treff[0]?.properties?.i
        if (typeof i === 'number') setValgt(i)
      })
      map.once('load', () => {
        leggTilForskjellslag(map)
        setKlar((k) => {
          const ny = [...k] as [boolean, boolean]
          ny[side] = true
          return ny
        })
      })
      const følgStørrelse = new ResizeObserver(() => {
        map.resize()
        følg(0)
      })
      følgStørrelse.observe(flate)
      return () => {
        følgStørrelse.disconnect()
        frigiMidtPan()
        frigiDeler()
        map.remove()
        if (kart.current[side] === map) kart.current[side] = null
        frigi()
        setKlar((k) => {
          const ny = [...k] as [boolean, boolean]
          ny[side] = false
          return ny
        })
      }
      // Kartet bygges på nytt bare når kartdataene byttes.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data])
  }

  // Dreiningen følger justeringen: kartnord opp i hvert kart etter arket,
  // felles rutenett etter terrenget.
  useEffect(() => {
    if (!crsV || !crsH) return
    const [bv, bh] = dreininger(crsV, crsH, justering)
    kart.current[0]?.setBearing(bv)
    kart.current[1]?.setBearing(bh)
    følg(0)
  }, [crsV, crsH, justering, forskyvning, zoomskift, klar, følg])

  // --- Forskjellene ---
  const [visForskjeller, setVisForskjeller] = useState(true)
  const [forskjeller, setForskjeller] = useState<
    | { kind: 'av' }
    | { kind: 'regner' }
    | { kind: 'klar'; liste: Forskjell[] }
    | { kind: 'feil'; melding: string }
  >({ kind: 'av' })
  const [valgt, setValgt] = useState<number | null>(null)
  const [visArt, setVisArt] = useState<Record<Forskjellsart, boolean>>({
    ny: true,
    borte: true,
    endret: true,
  })

  const arbeider = useRef<ReturnType<typeof nyForskjellsarbeider> | null>(null)
  useEffect(() => () => arbeider.current?.lukk(), [])

  const kildeV = kilder.find((k) => k.id === venstreId)
  const kildeH = kilder.find((k) => k.id === høyreId)
  const bareOcad = (data?: OcadMapResult) => !data?.bilder && data?.format !== 'omap'

  // Regnes på nytt når kartene, justeringen eller forskyvningen endres — men
  // ikke mens kartene er løsnet og dras på plass.
  useEffect(() => {
    if (!visForskjeller) {
      setForskjeller({ kind: 'av' })
      return
    }
    if (!crsV || !crsH || !låst) return
    if (venstreId === høyreId) {
      setForskjeller({ kind: 'klar', liste: [] })
      return
    }
    if (!kildeV?.fil || !kildeH?.fil || !bareOcad(dataV) || !bareOcad(dataH)) {
      setForskjeller({
        kind: 'feil',
        melding: 'Forskjellene kan bare finnes mellom to OCAD-kart.',
      })
      return
    }
    let avbrutt = false
    setForskjeller({ kind: 'regner' })
    setValgt(null)
    arbeider.current ??= nyForskjellsarbeider()
    const affin = affinHøyreTilVenstre(crsV, crsH, justering, forskyvning)
    arbeider.current
      .sammenlign({ id: venstreId, fil: kildeV.fil }, { id: høyreId, fil: kildeH.fil }, affin)
      .then(
        (liste) => {
          if (!avbrutt) setForskjeller({ kind: 'klar', liste })
        },
        (e: unknown) => {
          if (!avbrutt) {
            setForskjeller({
              kind: 'feil',
              melding: e instanceof Error ? e.message : 'Klarte ikke å finne forskjellene.',
            })
          }
        },
      )
    return () => {
      avbrutt = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visForskjeller, venstreId, høyreId, crsV, crsH, justering, forskyvning, låst, dataV, dataH])

  const liste = forskjeller.kind === 'klar' ? forskjeller.liste : []
  /** Indeksene i `liste` som vises, i rekkefølgen man blar i. */
  const synlige = useMemo(
    () => liste.flatMap((f, i) => (visArt[f.art] ? [i] : [])),
    [liste, visArt],
  )

  /** Kartdataene til markeringene i hver av rutene. */
  const markeringer = useMemo((): [FeatureCollection, FeatureCollection] => {
    const tom = (): FeatureCollection => ({
      type: 'FeatureCollection',
      features: [],
    })
    if (!crsV || !crsH || synlige.length === 0) return [tom(), tom()]
    const iV = (x: number, y: number) => mmToSynth(x / 100, y / 100, crsV)
    const iH = (x: number, y: number) => mmToSynth(x / 100, y / 100, crsH)
    const hTilV = (x: number, y: number) => tilVenstre(iH(x, y), crsV, crsH, justering, forskyvning)
    const vTilH = (x: number, y: number) => tilHøyre(iV(x, y), crsV, crsH, justering, forskyvning)
    const v: Feature[] = []
    const h: Feature[] = []
    for (const i of synlige) {
      const f = liste[i]!
      const egenskaper = (skygge: boolean) => ({ art: f.art, i, skygge })
      if (f.før) {
        v.push({
          type: 'Feature',
          geometry: geometri(f.før, iV),
          properties: egenskaper(false),
        })
        h.push({
          type: 'Feature',
          geometry: geometri(f.før, vTilH),
          properties: egenskaper(true),
        })
      }
      if (f.etter) {
        h.push({
          type: 'Feature',
          geometry: geometri(f.etter, iH),
          properties: egenskaper(false),
        })
        v.push({
          type: 'Feature',
          geometry: geometri(f.etter, hTilV),
          properties: egenskaper(true),
        })
      }
    }
    return [
      { type: 'FeatureCollection', features: v },
      { type: 'FeatureCollection', features: h },
    ]
  }, [liste, synlige, crsV, crsH, justering, forskyvning])

  useEffect(() => {
    ;([0, 1] as const).forEach((side) => {
      const map = kart.current[side]
      if (!map || !klar[side]) return
      ;(map.getSource(FORSKJELLSKILDE) as GeoJSONSource | undefined)?.setData(markeringer[side])
    })
  }, [markeringer, klar])

  useEffect(() => {
    kart.current.forEach((m, side) => m && klar[side] && merkValgt(m, valgt))
  }, [valgt, klar, markeringer])

  /** Zoomer begge kartene inn på forskjellen nr. `i` i `liste`, med litt terreng rundt. */
  const gåTil = useCallback(
    (i: number) => {
      const f = liste[i]
      const map = kart.current[0]
      if (!f || !map || !crsV || !crsH) return
      setValgt(i)
      // Omrisset i venstre kartets millimeter, også for det som bare står i høyre.
      const punkter: [number, number][] = []
      if (f.før) for (const p of f.før.punkter) punkter.push([p.x, p.y])
      if (f.etter) {
        const t = affinHøyreTilVenstre(crsV, crsH, justering, forskyvning)
        for (const p of f.etter.punkter) {
          punkter.push([t[0] * p.x + t[1] * p.y + t[2], t[3] * p.x + t[4] * p.y + t[5]])
        }
      }
      if (punkter.length === 0) return
      // Minst fire centimeter av arket rundt, så man ser hvor det er.
      const MINST = 4000
      let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
      for (const [x, y] of punkter) {
        minX = Math.min(minX, x)
        minY = Math.min(minY, y)
        maxX = Math.max(maxX, x)
        maxY = Math.max(maxY, y)
      }
      const cx = (minX + maxX) / 2
      const cy = (minY + maxY) / 2
      const hb = Math.max(MINST, maxX - minX) / 2
      const hh = Math.max(MINST, maxY - minY) / 2
      const hjørner = [
        [cx - hb, cy - hh],
        [cx + hb, cy - hh],
        [cx + hb, cy + hh],
        [cx - hb, cy + hh],
      ].map(([x, y]) => mmToSynth(x! / 100, y! / 100, crsV))
      const lon = hjørner.map((h) => h[0])
      const lat = hjørner.map((h) => h[1])
      map.fitBounds(
        [
          [Math.min(...lon), Math.min(...lat)],
          [Math.max(...lon), Math.max(...lat)],
        ],
        { padding: 60, bearing: map.getBearing(), duration: 450 },
      )
    },
    [liste, crsV, crsH, justering, forskyvning],
  )

  const plass = valgt === null ? -1 : synlige.indexOf(valgt)
  const bla = useCallback(
    (steg: 1 | -1) => {
      if (synlige.length === 0) return
      const n =
        plass < 0
          ? steg === 1
            ? 0
            : synlige.length - 1
          : (plass + steg + synlige.length) % synlige.length
      gåTil(synlige[n]!)
    },
    [synlige, plass, gåTil],
  )

  // ← og → blar, utenom når en velger eller glidestreken har tastene. M tar
  // forskjellen med i rapporten (eller ut igjen), K går til kommentaren.
  const blaRef = useRef(bla)
  blaRef.current = bla
  const medRef = useRef<() => void>(() => {})
  const [visTaster, setVisTaster] = useState(false)
  const kommentarfelt = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      const mål = e.target as HTMLElement | null
      if (mål?.closest('select, input:not([type="checkbox"]), textarea, [role="slider"]')) return
      if (document.querySelector('.forskjellsrapport')) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '?') {
        e.preventDefault()
        setVisTaster((v) => !v)
        return
      }
      if (document.querySelector('.hurtigtaster')) return
      const bokstav = e.key.toLowerCase()
      if (bokstav === 'm') {
        e.preventDefault()
        medRef.current()
      } else if (bokstav === 'k' && kommentarfelt.current) {
        e.preventDefault()
        kommentarfelt.current.focus()
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        blaRef.current(1)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        blaRef.current(-1)
      }
    }
    window.addEventListener('keydown', tast)
    return () => window.removeEventListener('keydown', tast)
  }, [])

  const antall = opptelling(liste)

  // --- Rapporten til karttegneren ---
  /**
   * Forskjellene som er valgt til rapporten, med kommentaren til hver, på
   * `forskjellsnøkkel`. Huskes på enheten for hvert par av kart, så en
   * halvskrevet rapport står der neste gang de sammenlignes.
   */
  const rapportnøkkel = `kartrapport:${venstreId}|${høyreId}`
  const [rapport, setRapport] = useState<Record<string, string>>({})
  const [visRapport, setVisRapport] = useState(false)
  useEffect(() => {
    try {
      setRapport(JSON.parse(localStorage.getItem(rapportnøkkel) ?? '{}') as Record<string, string>)
    } catch {
      setRapport({})
    }
  }, [rapportnøkkel])
  const endreRapport = (endre: (r: Record<string, string>) => Record<string, string>) =>
    setRapport((r) => {
      const ny = endre(r)
      try {
        if (Object.keys(ny).length === 0) localStorage.removeItem(rapportnøkkel)
        else localStorage.setItem(rapportnøkkel, JSON.stringify(ny))
      } catch {
        // Fullt lager: rapporten virker likevel så lenge vinduet er åpent.
      }
      return ny
    })
  const settKommentar = (nøkkel: string, tekst: string) =>
    endreRapport((r) => ({ ...r, [nøkkel]: tekst }))
  const fjernFraRapport = (nøkkel: string) =>
    endreRapport((r) => {
      const { [nøkkel]: _bort, ...rest } = r
      return rest
    })

  /** De valgte, i rekkefølgen de står i kartet. */
  const rapportposter: Rapportpost[] = liste.flatMap((f) => {
    const nøkkel = forskjellsnøkkel(f)
    return nøkkel in rapport ? [{ nøkkel, forskjell: f, kommentar: rapport[nøkkel]! }] : []
  })
  const valgtNøkkel = valgt !== null && liste[valgt] ? forskjellsnøkkel(liste[valgt]!) : null
  medRef.current = () => {
    if (!valgtNøkkel) return
    if (valgtNøkkel in rapport) fjernFraRapport(valgtNøkkel)
    else settKommentar(valgtNøkkel, '')
  }
  const affin = useMemo(
    () => (crsV && crsH ? affinHøyreTilVenstre(crsV, crsH, justering, forskyvning) : null),
    [crsV, crsH, justering, forskyvning],
  )
  const sammePapir = affin?.every((v, i) => Math.abs(v - [1, 0, 0, 0, 1, 0][i]!) < 1e-9) ?? true
  const rapportGeoref = venstreId === gjeldendeId ? georef : crsV ? georefFromMap(crsV) : null

  // --- Handlinger ---
  const låsOpp = () => {
    if (låst) {
      setLåst(false)
      return
    }
    // Forskyvningen som holder kartene slik brukeren har dratt dem.
    const a = kart.current[0]
    const b = kart.current[1]
    if (a && b && crsV && crsH) {
      const ca = a.getCenter()
      const cb = b.getCenter()
      setForskyvning(forskyvningMellom([ca.lng, ca.lat], [cb.lng, cb.lat], crsV, crsH, justering))
      setZoomskift(b.getZoom() - overførZoom(a.getZoom(), crsV, crsH, justering))
    }
    setLåst(true)
  }

  const nullstill = () => {
    setForskyvning(INGEN_FORSKYVNING)
    setZoomskift(0)
    setLåst(true)
  }

  const velg = (side: Side, id: string) => {
    setRuter((r) => {
      const ny = [...r] as [Rute, Rute]
      ny[side] = { id }
      return ny
    })
    setForskyvning(INGEN_FORSKYVNING)
    setZoomskift(0)
  }

  const bytt = () => {
    setRuter(([v, h]) => [h, v])
    setForskyvning(INGEN_FORSKYVNING)
    setZoomskift(0)
  }

  const filvelger = useRef<HTMLInputElement>(null)
  const åpneFil = (fil: File, side: Side = 1) => {
    const id = `fil:${fil.name}:${fil.size}:${fil.lastModified}`
    setKilder((k) =>
      k.some((kilde) => kilde.id === id)
        ? k
        : [
            ...k,
            {
              id,
              navn: fil.name,
              merknad: 'Ikke lastet opp',
              hent: () => lesFil(fil),
              fil: () => fil.arrayBuffer(),
              rapportkart: filkart(fil.name, fil.size),
            },
          ],
    )
    // Kilden må stå i lista før den hentes; effekten over henter den.
    setTimeout(() => velg(side, id), 0)
  }

  /**
   * Kartfiler kan slippes rett i en av rutene, og havner der de slippes.
   * To filer fyller begge rutene: den første der den slippes, den andre i
   * den andre. Slippet stopper her, så appen ikke også tar det
   * (`useVinduslipp`).
   */
  const [slippSide, setSlippSide] = useState<Side | null>(null)
  const [slippmelding, setSlippmelding] = useState<string | null>(null)
  useEffect(() => {
    if (!slippmelding) return
    const t = setTimeout(() => setSlippmelding(null), 4000)
    return () => clearTimeout(t)
  }, [slippmelding])
  const harFiler = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')
  /** Ruta under pekeren; i toppbaren den høyre, som mappeknappen. */
  const sideFor = (e: DragEvent): Side => {
    const el = (e.target as HTMLElement).closest?.('[data-side]')
    return el?.getAttribute('data-side') === '0' ? 0 : 1
  }
  const slipp = {
    onDragOver: (e: DragEvent) => {
      if (!harFiler(e)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
      const side = sideFor(e)
      if (side !== slippSide) setSlippSide(side)
    },
    onDragLeave: (e: DragEvent) => {
      // Bare når draget forlater hele sammenligningen.
      const til = e.relatedTarget as Node | null
      if (!til || !e.currentTarget.contains(til)) setSlippSide(null)
    },
    onDrop: (e: DragEvent) => {
      if (!harFiler(e)) return
      e.preventDefault()
      e.stopPropagation()
      const side = sideFor(e)
      setSlippSide(null)
      const filer = [...e.dataTransfer.files]
      const kart = filer.filter((f) => filtype(f) === 'ocad' || filtype(f) === 'omap')
      if (kart.length === 0) {
        if (filer.length > 0) setSlippmelding('Bare kartfiler (.ocd, .omap, .xmap) kan sammenlignes.')
        return
      }
      åpneFil(kart[0]!, side)
      if (kart[1]) åpneFil(kart[1], side === 0 ? 1 : 0)
    },
  }

  // Esc lukker, som utskriften.
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const tast = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Er rapporten eller hurtigtastene åpne, lukker Esc bare dem.
      if (document.querySelector('.forskjellsrapport')) return
      if (document.querySelector('.hurtigtaster')) {
        setVisTaster(false)
        return
      }
      onCloseRef.current()
    }
    window.addEventListener('keydown', tast)
    return () => window.removeEventListener('keydown', tast)
  }, [])

  const forskjøvet = forskyvning[0] !== 0 || forskyvning[1] !== 0 || zoomskift !== 0

  const velger = (side: Side) => (
    <select
      aria-label={side === 0 ? 'Kartet til venstre' : 'Kartet til høyre'}
      value={ruter[side].id}
      onChange={(e) => velg(side, e.target.value)}
    >
      {kilder.map((k) => (
        <option key={k.id} value={k.id}>
          {k.navn}
          {k.merknad ? ` (${k.merknad})` : ''}
        </option>
      ))}
    </select>
  )

  const status = (side: Side) => {
    const r = ruter[side]
    if (r.feil) return <p className="sammenligning-status feil">{r.feil}</p>
    if (!r.data) return <p className="sammenligning-status">Leser kartet …</p>
    return null
  }

  return (
    <Portal>
      <div
        className="kartsammenligning"
        role="dialog"
        aria-label="Sammenlign kart"
        {...slipp}
      >
        <div className="toppbar">
          <h1>Sammenlign kart</h1>
          <div className="veksler" role="tablist" aria-label="Visning">
            <button
              role="tab"
              aria-selected={modus === 'side'}
              onClick={() => setModus('side')}
              title="Kartene i hver sin rute"
            >
              <Columns2 aria-hidden="true" size={16} /> Side ved side
            </button>
            <button
              role="tab"
              aria-selected={modus === 'glid'}
              onClick={() => setModus('glid')}
              title="Kartene oppå hverandre, med en strek som dras"
            >
              <SeparatorVertical aria-hidden="true" size={16} /> Glidebryter
            </button>
          </div>
          <div className="veksler" role="tablist" aria-label="Still kartene etter">
            <button
              role="tab"
              aria-selected={justering === 'terreng'}
              disabled={!terrengMulig}
              onClick={() => {
                setJustering('terreng')
                nullstill()
              }}
              title={
                terrengMulig
                  ? 'Etter koordinatsystemet i kartfilene: samme sted i terrenget'
                  : 'Begge kartfilene må være georeferert i samme koordinatsystem'
              }
            >
              Terreng
            </button>
            <button
              role="tab"
              aria-selected={justering === 'ark'}
              onClick={() => {
                setJustering('ark')
                nullstill()
              }}
              title="Etter millimeterne på kartarket: samme sted på papiret"
            >
              Ark
            </button>
          </div>
          <button
            onClick={() => setVisForskjeller((v) => !v)}
            aria-pressed={visForskjeller}
            className={visForskjeller ? 'på' : ''}
            title="Marker objektene som er nye, borte eller endret fra venstre til høyre"
          >
            <Diff aria-hidden="true" size={16} /> Forskjeller
          </button>
          {visForskjeller && forskjeller.kind === 'klar' && liste.length > 0 && (
            <button
              onClick={() => setVisRapport(true)}
              title="Rapport til karttegneren av forskjellene du har valgt, med kommentarene dine"
            >
              <FileText aria-hidden="true" size={16} /> Rapport
              {rapportposter.length > 0 ? ` (${rapportposter.length})` : ''}
            </button>
          )}
          <span className="mellomrom" />
          <button
            onClick={låsOpp}
            aria-pressed={!låst}
            className={låst ? '' : 'aktiv'}
            aria-label={låst ? 'Løsne kartene fra hverandre' : 'Lås kartene sammen igjen'}
            title={
              låst
                ? 'Løsne: flytt det ene kartet på plass for seg, og lås igjen'
                : 'Lås: kartene følger hverandre igjen, slik de står nå'
            }
          >
            {låst ? <Link aria-hidden="true" /> : <LinkOff aria-hidden="true" />}
          </button>
          {forskjøvet && (
            <button onClick={nullstill} title="Ta bort forskyvningen du har dratt kartene i">
              Nullstill
            </button>
          )}
          <button onClick={bytt} aria-label="Bytt plass på kartene" title="Bytt plass">
            <ArrowLeftRight aria-hidden="true" />
          </button>
          <button
            onClick={() => filvelger.current?.click()}
            aria-label="Åpne en kartfil fra disken"
            title="Åpne en kartfil fra disken uten å laste den opp"
          >
            <FolderOpen aria-hidden="true" />
          </button>
          <input
            ref={filvelger}
            type="file"
            accept=".ocd,.omap,.xmap"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) åpneFil(f)
            }}
          />
          <button
            onClick={() => setVisTaster(true)}
            aria-label="Hurtigtaster"
            title="Hurtigtaster (?)"
          >
            <Keyboard aria-hidden="true" />
          </button>
          <button onClick={onClose} aria-label="Lukk sammenligningen" title="Lukk (Esc)">
            <X aria-hidden="true" />
          </button>
        </div>

        <div className={`sammenligning-flate ${modus}`}>
          {([0, 1] as const).map((side) => (
            <div
              key={side}
              data-side={side}
              className={`sammenligning-rute rute-${side}`}
              style={
                modus === 'glid' && side === 1 ? { clipPath: `inset(0 0 0 ${glid}%)` } : undefined
              }
            >
              <div ref={flater[side]} className="sammenligning-kart" />
              {status(side)}
              {slippSide === side && (
                <div className="sammenligning-slipp" aria-hidden="true">
                  <span>Slipp kartfila her</span>
                </div>
              )}
              {modus === 'side' && speil?.side === side && (
                <div
                  className="sammenligning-speil"
                  style={{ left: speil.x, top: speil.y }}
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
          <div className="sammenligning-merke merke-0" data-side={0}>{velger(0)}</div>
          <div className="sammenligning-merke merke-1" data-side={1}>{velger(1)}</div>
          {modus === 'glid' && <Glidestrek verdi={glid} onEndre={setGlid} />}
          {visForskjeller && (
            <div className="sammenligning-forskjeller" role="region" aria-label="Forskjeller">
              {forskjeller.kind === 'regner' && <span>Finner forskjellene …</span>}
              {forskjeller.kind === 'feil' && <span className="feil">{forskjeller.melding}</span>}
              {forskjeller.kind === 'klar' && liste.length === 0 && (
                <span>Ingen forskjeller — kartene er like.</span>
              )}
              {forskjeller.kind === 'klar' && liste.length > 0 && (
                <>
                  <span className="brikker" role="group" aria-label="Vis">
                    {(['ny', 'borte', 'endret'] as const).map((art) => (
                      <button
                        key={art}
                        aria-pressed={visArt[art]}
                        disabled={antall[art] === 0}
                        onClick={() => setVisArt((v) => ({ ...v, [art]: !v[art] }))}
                        title={`Vis eller skjul ${FORSKJELLSNAVN[art].toLowerCase()}`}
                      >
                        <span
                          className="sammenligning-prikk"
                          style={{ background: FORSKJELLSFARGE[art] }}
                          aria-hidden="true"
                        />
                        {antall[art]} {FORSKJELLSNAVN[art].toLowerCase()}
                      </button>
                    ))}
                  </span>
                  <span className="sammenligning-bla">
                    <button
                      onClick={() => bla(-1)}
                      disabled={synlige.length === 0}
                      aria-label="Forrige forskjell"
                      title="Forrige forskjell (←)"
                    >
                      <ChevronLeft aria-hidden="true" />
                    </button>
                    <span className="sammenligning-teller">
                      {plass >= 0 ? `${plass + 1} av ${synlige.length}` : `${synlige.length} i alt`}
                    </span>
                    <button
                      onClick={() => bla(1)}
                      disabled={synlige.length === 0}
                      aria-label="Neste forskjell"
                      title="Neste forskjell (→)"
                    >
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </span>
                  {valgt !== null && liste[valgt] && valgtNøkkel && (
                    <>
                      <span className="sammenligning-hva">{liste[valgt]!.hva}</span>
                      <label
                        className="sammenligning-med"
                        title="Ta forskjellen med i rapporten til karttegneren (M)"
                      >
                        <input
                          type="checkbox"
                          checked={valgtNøkkel in rapport}
                          onChange={(e) =>
                            e.target.checked
                              ? settKommentar(valgtNøkkel, rapport[valgtNøkkel] ?? '')
                              : fjernFraRapport(valgtNøkkel)
                          }
                        />
                        Med i rapporten <kbd>M</kbd>
                      </label>
                      <input
                        className="sammenligning-kommentar"
                        type="text"
                        ref={kommentarfelt}
                        placeholder="Kommentar til karttegneren (K)"
                        aria-label="Kommentar til karttegneren"
                        value={rapport[valgtNøkkel] ?? ''}
                        // Å skrive en kommentar tar forskjellen med i rapporten.
                        onChange={(e) => settKommentar(valgtNøkkel, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            ;(e.target as HTMLInputElement).blur()
                            bla(1)
                          }
                        }}
                      />
                    </>
                  )}
                </>
              )}
            </div>
          )}
          {visForskjeller && valgt !== null && liste[valgt] && affin && kildeV?.fil && kildeH?.fil && (
            <PdfForhandsvisning
              forskjell={liste[valgt]!}
              affin={affin}
              filFør={kildeV.fil}
              filEtter={kildeH.fil}
            />
          )}
          {slippmelding && (
            <p className="sammenligning-los" role="status">
              {slippmelding}
            </p>
          )}
          {!låst && !slippmelding && (
            <p className="sammenligning-los">
              Løsnet — dra det ene kartet på plass, og lås igjen med lenka
            </p>
          )}
        </div>
      </div>
      {visTaster && (
        <Hurtigtaster
          grupper={HURTIGTASTER}
          onLukk={() => setVisTaster(false)}
          className="forskjellsrapport-overlegg"
        />
      )}
      {visRapport && kildeV?.fil && kildeH?.fil && (
        // Egen Suspense, så sammenligningen ikke skjules mens dialogen lastes.
        <Suspense fallback={null}>
          <Forskjellsrapport
            poster={rapportposter}
            lagPoster={() =>
              endringsposterFra(
                rapportposter.map((p) => ({
                  forskjell: p.forskjell,
                  kommentar: p.kommentar,
                })),
                affin ?? undefined,
              )
            }
            onKommentar={settKommentar}
            onFjern={fjernFraRapport}
            onVis={(nøkkel) => {
              const i = liste.findIndex((f) => forskjellsnøkkel(f) === nøkkel)
              if (i < 0) return
              setVisRapport(false)
              setVisArt((v) => ({ ...v, [liste[i]!.art]: true }))
              gåTil(i)
            }}
            onClose={() => setVisRapport(false)}
            tittel={tittel}
            navnFør={kildeV.navn}
            navnEtter={kildeH.navn}
            filFør={kildeV.fil}
            filEtter={kildeH.fil}
            georef={rapportGeoref}
            lagring={
              rapportlager && kildeV.rapportkart && kildeH.rapportkart
                ? {
                    lager: rapportlager,
                    før: kildeV.rapportkart,
                    etter: kildeH.rapportkart,
                    ...(affin && !sammePapir ? { etterAffin: invers(affin) } : {}),
                    onLagret: () => endreRapport(() => ({})),
                    onÅpne: (id) => {
                      if (!onÅpneRapport) return
                      setVisRapport(false)
                      onÅpneRapport(id)
                    },
                  }
                : undefined
            }
            etterRom={
              affin && !sammePapir
                ? {
                    punkt: (x, y) => påAffin(invers(affin), x, y),
                    skala: 1 / Math.hypot(affin[0], affin[3]),
                  }
                : undefined
            }
          />
        </Suspense>
      )}
    </Portal>
  )
}

/** Streken i glidebryteren, som dras sidelengs. */
function Glidestrek({ verdi, onEndre }: { verdi: number; onEndre: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const flytt = (clientX: number) => {
    const flate = ref.current?.parentElement
    if (!flate) return
    const r = flate.getBoundingClientRect()
    if (r.width <= 0) return
    onEndre(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)))
  }
  return (
    <div
      ref={ref}
      className="sammenligning-glid"
      style={{ left: `${verdi}%` }}
      role="slider"
      tabIndex={0}
      aria-label="Skillet mellom kartene"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(verdi)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') onEndre(Math.max(0, verdi - 2))
        if (e.key === 'ArrowRight') onEndre(Math.min(100, verdi + 2))
      }}
      onPointerDown={(e) => {
        e.preventDefault()
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // Pekeren er ikke lenger aktiv.
        }
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) flytt(e.clientX)
      }}
    >
      <span className="sammenligning-knott" aria-hidden="true">
        <ArrowLeftRight size={14} />
      </span>
    </div>
  )
}
