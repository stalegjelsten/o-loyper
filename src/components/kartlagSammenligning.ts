import { useEffect, type RefObject } from 'react'
import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import type { Avspillingsklokke } from '../lib/avspilling'
import { mmToSynth } from '../lib/geo'
import type { OcadMapResult } from '../lib/ocadMap'
import type { Kartduell, Kartsted, Sporkartlag } from '../lib/sporkartlag'
import { settKildedata } from './kartkilde'

/**
 * Det sammenligningen av løperne legger i kartet (lib/sporkartlag.ts): prikkene
 * der grafen pekes på, biten der en løper tapte mest, og «To og to» med
 * strekene, det brede sporet og lappene med sekundene.
 *
 * «To og to» skjules mens tiden går: da er det løperne man ser på.
 */
export function useSammenligningslag(
  mapRef: RefObject<MapLibreMap | null>,
  lag: Sporkartlag | undefined,
  klokke: Avspillingsklokke | undefined,
  mapData: OcadMapResult,
): void {
  useEffect(() => {
    const map = mapRef.current
    if (!map || !lag) return
    const der = (p: Kartsted) => mmToSynth(p.x, p.y, mapData.crs)
    const linje = (punkter: readonly Kartsted[], properties: Record<string, unknown>): GeoJSON.Feature => ({
      type: 'Feature',
      properties,
      geometry: { type: 'LineString', coordinates: punkter.map(der) },
    })
    let lapper: Marker[] = []
    let tegnetDuell: Kartduell | null | undefined
    const tegnDuell = (duell: Kartduell | null): boolean => {
      const ok = settKildedata(map, 'spor-duell', {
        type: 'FeatureCollection',
        features: [
          ...(duell?.streker ?? []).map((s) =>
            linje([s.fra, s.til], { slag: 'strek', farge: s.farge, dekning: s.dekning }),
          ),
          ...(duell?.spor ?? []).map((s) => linje(s.punkter, { slag: 'spor', farge: s.farge, bredde: s.bredde })),
        ],
      })
      if (!ok) return false
      for (const l of lapper) l.remove()
      lapper = (duell?.lapper ?? []).map((l) => {
        const el = document.createElement('div')
        el.className = 'avspilling-duellapp'
        el.style.setProperty('--farge', l.farge)
        el.textContent = l.tekst
        el.title = l.tittel
        return new Marker({ element: el, subpixelPositioning: true }).setLngLat(der(l)).addTo(map)
      })
      ordne()
      return true
    }
    // Står to lapper oppå hverandre, viker den som kom sist: de står med det
    // største tallet først.
    const ordne = () => {
      const lagt: { x: number; y: number; b: number }[] = []
      for (const l of lapper) {
        const p = map.project(l.getLngLat())
        const el = l.getElement()
        const b = el.offsetWidth || 36
        const plass = !lagt.some((q) => Math.abs(q.x - p.x) < (q.b + b) / 2 && Math.abs(q.y - p.y) < 20)
        el.style.visibility = plass ? '' : 'hidden'
        if (plass) lagt.push({ x: p.x, y: p.y, b })
      }
    }
    map.on('move', ordne)
    const tegn = (): boolean => {
      const duell = klokke?.spiller ? null : lag.duell
      if (duell !== tegnetDuell && tegnDuell(duell)) tegnetDuell = duell
      return settKildedata(map, 'spor-pek', {
        type: 'FeatureCollection',
        features: [
          ...(lag.bit.length > 1 ? [linje(lag.bit, {})] : []),
          ...lag.pek.map(
            (p): GeoJSON.Feature => ({
              type: 'Feature',
              properties: { farge: p.farge },
              geometry: { type: 'Point', coordinates: der(p) },
            }),
          ),
        ],
      })
    }
    const venter = !tegn()
    const vedLast = () => {
      tegn()
    }
    if (venter) map.once('load', vedLast)
    const av = lag.abonner(vedLast)
    let spilte = klokke?.spiller
    const avKlokke = klokke?.abonner(() => {
      if (klokke.spiller === spilte) return
      spilte = klokke.spiller
      tegn()
    })
    return () => {
      av()
      avKlokke?.()
      map.off('move', ordne)
      if (venter) map.off('load', vedLast)
      for (const l of lapper) l.remove()
      try {
        for (const kilde of ['spor-duell', 'spor-pek']) {
          settKildedata(map, kilde, { type: 'FeatureCollection', features: [] })
        }
      } catch {
        // Kartet kan allerede være revet ned.
      }
    }
  }, [mapRef, lag, klokke, mapData])
}
