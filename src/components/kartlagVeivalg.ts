import { useEffect, useRef, type RefObject } from 'react'
import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import { mmToSynth } from '../lib/geo'
import type { OcadMapResult } from '../lib/ocadMap'

/** Lappen ved et veivalg i kartet: bokstaven, lengden og stigningen. */
export interface Veivalgslapp {
  id: string
  x: number
  y: number
  bokstav: string
  /** «312 m», og eventuelt stigningen bak. */
  tekst: string
  /** Fargen på veien, som CSS. */
  farge: string
  valgt: boolean
  /** Lengden er på vei: veien er endret og ikke regnet på nytt ennå. */
  venter: boolean
}

/**
 * Lappene ved veivalgene. Kartet har ingen skrifter, så de er elementer over det.
 * Et trykk på en lapp velger veivalget. De flyttes framfor å lages på nytt, siden
 * de følger med mens en post dras.
 */
export function useVeivalgslapper(
  mapRef: RefObject<MapLibreMap | null>,
  lapper: readonly Veivalgslapp[] | undefined,
  onVelg: ((id: string) => void) | undefined,
  mapData: OcadMapResult,
): void {
  const markører = useRef(new Map<string, Marker>())
  const velg = useRef(onVelg)
  velg.current = onVelg
  useEffect(() => {
    const alle = markører.current
    return () => {
      for (const m of alle.values()) m.remove()
      alle.clear()
    }
  }, [mapRef, mapData])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const alle = markører.current
    const ønsket = new Set((lapper ?? []).map((l) => l.id))
    for (const [id, m] of alle) {
      if (ønsket.has(id)) continue
      m.remove()
      alle.delete(id)
    }
    for (const l of lapper ?? []) {
      const pos = mmToSynth(l.x, l.y, mapData.crs)
      let m = alle.get(l.id)
      if (!m) {
        const el = document.createElement('button')
        el.type = 'button'
        el.className = 'veivalgslapp'
        el.append(document.createElement('b'), document.createElement('span'))
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          velg.current?.(l.id)
        })
        m = new Marker({ element: el, subpixelPositioning: true }).setLngLat(pos).addTo(map)
        alle.set(l.id, m)
      } else m.setLngLat(pos)
      const el = m.getElement()
      const [bokstav, tekst] = el.children
      if (bokstav!.textContent !== l.bokstav) bokstav!.textContent = l.bokstav
      if (tekst!.textContent !== l.tekst) tekst!.textContent = l.tekst
      el.style.setProperty('--veifarge', l.farge)
      el.classList.toggle('valgt', l.valgt)
      el.classList.toggle('venter', l.venter)
      el.setAttribute('aria-label', `Veivalg ${l.bokstav}, ${l.tekst}`)
      el.setAttribute('aria-pressed', String(l.valgt))
    }
  }, [mapRef, lapper, mapData])
}
