import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import type { Map as MapLibreMap } from 'maplibre-gl'
import type { Kartutsnitt } from '../lib/sistevisning'
import { MapView, type MapViewProps } from './MapView'

/**
 * Ett kart som flyttes mellom fanene på en telefon.
 *
 * Poster, Spor, Løyper og Utskrift viser det samme bakgrunnskartet med ulike
 * ting oppå. Hver av dem hadde sin egen kartvisning, og en telefon tar fra
 * appen grafikkminnet når den holder flere store kart. Derfor ble kartet
 * kastet og bygget på nytt for hvert bytte, også mellom kartet og lista.
 *
 * Her finnes det én. Den bor i et element som ikke hører til noen av fanene
 * (`vert`), og fanen som er framme, låner det: elementet flyttes dit
 * `DeltMapView` står, og kartet får egenskapene derfra. Bakgrunnen røres ikke
 * så lenge kartfila er den samme (`mapData`), og utsnittet følger med, så man
 * ser det samme stedet når man bytter fane.
 *
 * På bred skjerm er det ingen deling (`på` er usann): der står redigererne i
 * live ved siden av hverandre, og hver har sitt kart.
 */

interface Kartdeling {
  /** Fanen `eier` viser kartet i `plass`, med disse egenskapene. */
  vis: (eier: object, plass: HTMLElement, props: MapViewProps) => void
  /** Fanen er borte. Kartet blir stående til noen andre vil ha det. */
  slipp: (eier: object) => void
}

const Kontekst = createContext<Kartdeling | null>(null)

export function DeltKart({
  på,
  hold,
  children,
}: {
  /** Fanene deler kartet: på en telefon. */
  på: boolean
  /**
   * Kartet som er åpent. Byttes det, eller blir det `null` (arrangementet er
   * lukket, eller kartredigereren trenger minnet), kastes kartet som ikke er
   * framme.
   */
  hold: string | null
  children: ReactNode
}) {
  const [vert] = useState(() => {
    const el = document.createElement('div')
    el.className = 'kartvert'
    return el
  })
  const [props, setProps] = useState<MapViewProps | null>(null)
  const eier = useRef<object | null>(null)
  const eiersProps = useRef<MapViewProps | null>(null)
  const kart = useRef<MapLibreMap | null>(null)
  /** Der kartet sto sist, så et kart som må bygges på nytt, begynner der. */
  const utsnitt = useRef<Kartutsnitt | null>(null)
  /** Teller opp når kartet må bygges på nytt selv om fila er den samme. */
  const [utgave, setUtgave] = useState(0)

  const deling = useMemo<Kartdeling>(
    () => ({
      vis: (ny, plass, nye) => {
        const bytte = eier.current !== ny
        eier.current = ny
        eiersProps.current = nye
        if (vert.parentElement !== plass) plass.append(vert)
        setProps(nye)
        if (!bytte || !kart.current) return
        // Telefonen kan ta grafikkminnet fra et kart mens appen er borte. Et
        // bytte av fane bygger det da på nytt, som da hver fane hadde sitt.
        if (grafikkenErBorte(kart.current)) {
          setUtgave((n) => n + 1)
          return
        }
        // Fanen før kan ha slått dem av (løypeleggeren gjør det).
        kart.current.doubleClickZoom.enable()
        kart.current.keyboard.enable()
        // Kartet finnes alt, så det sier ikke fra av seg selv.
        nye.onKart?.(kart.current)
        if (utsnitt.current) nye.onUtsnitt?.(utsnitt.current)
      },
      slipp: (gammel) => {
        if (eier.current !== gammel) return
        eier.current = null
        vert.remove()
      },
    }),
    [vert],
  )

  useLayoutEffect(
    () => () => {
      // Et annet kart har sine egne koordinater.
      utsnitt.current = null
      if (eier.current) return
      eiersProps.current = null
      setProps(null)
    },
    [hold],
  )

  const onKart = useCallback((map: MapLibreMap | null) => {
    kart.current = map
    eiersProps.current?.onKart?.(map)
  }, [])
  const onUtsnitt = useCallback((u: Kartutsnitt) => {
    utsnitt.current = u
    if (eier.current) eiersProps.current?.onUtsnitt?.(u)
  }, [])

  return (
    <Kontekst.Provider value={på ? deling : null}>
      {children}
      {på &&
        props &&
        createPortal(
          <MapView
            key={utgave}
            {...props}
            startUtsnitt={utsnitt.current ?? props.startUtsnitt}
            onKart={onKart}
            onUtsnitt={onUtsnitt}
          />,
          vert,
        )}
    </Kontekst.Provider>
  )
}

function grafikkenErBorte(map: MapLibreMap): boolean {
  const gl = map.getCanvas().getContext('webgl2')
  return gl?.isContextLost() ?? false
}

/** Kartet i en fane: det delte på en telefon, ellers et eget. */
export function DeltMapView(props: MapViewProps) {
  const deling = useContext(Kontekst)
  return deling ? <Kartplass deling={deling} kart={props} /> : <MapView {...props} />
}

function Kartplass({ deling, kart }: { deling: Kartdeling; kart: MapViewProps }) {
  const plass = useRef<HTMLDivElement>(null)
  const [eier] = useState(() => ({}))
  useLayoutEffect(() => {
    if (plass.current) deling.vis(eier, plass.current, kart)
  }, [deling, eier, kart])
  useLayoutEffect(() => () => deling.slipp(eier), [deling, eier])
  return <div ref={plass} className="kartplass" />
}
