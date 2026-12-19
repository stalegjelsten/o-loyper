import { useEffect, type RefObject } from 'react'
import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import { mmToSynth } from '../lib/geo'
import type { OcadMapResult } from '../lib/ocadMap'
import type { MapViewProps } from './MapView'

/**
 * Markørene for egen posisjon og laget. De eies av kartet (MapView), som
 * glemmer dem når kartet rives ned: markørene går da med kartet.
 */
export interface Posisjonsmarkører {
  punkt: Marker | null
  sirkel: Marker | null
  /** Det sirkelen rundt egen posisjon regnes av når kartet zoomes. */
  nøyaktighet: { lngLat: [number, number]; kant: [number, number]; gammel: boolean } | null
  laget: Map<string, Marker>
}

export function ingenPosisjonsmarkører(): Posisjonsmarkører {
  return { punkt: null, sirkel: null, nøyaktighet: null, laget: new Map() }
}

/** Kartet er revet ned, og markørene med det. */
export function glemPosisjonsmarkører(m: Posisjonsmarkører): void {
  m.punkt = null
  m.sirkel = null
  m.laget.clear()
}

/** Egen posisjon med nøyaktighetssirkel, og de andre i laget, som markører over kartet. */
export function usePosisjonslag(
  mapRef: RefObject<MapLibreMap | null>,
  markører: RefObject<Posisjonsmarkører>,
  lag: Pick<MapViewProps, 'ownPosition' | 'lagPosisjoner'> & { mapData: OcadMapResult },
): void {
  const { ownPosition, lagPosisjoner, mapData } = lag
  // --- Egen posisjon ---
  //
  // Sirkelen viser nøyaktigheten, og følger zoomen.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const tegn = () => {
      const info = markører.current.nøyaktighet
      const markør = markører.current.sirkel
      if (!info || !markør) return
      const sirkel = markør.getElement()
      const a = map.project(info.lngLat)
      const b = map.project(info.kant)
      const radius = Math.hypot(b.x - a.x, b.y - a.y)
      const vis = !info.gammel && Number.isFinite(radius) && radius > 12
      sirkel.style.display = vis ? '' : 'none'
      if (vis) {
        sirkel.style.width = `${radius * 2}px`
        sirkel.style.height = `${radius * 2}px`
      }
    }
    map.on('zoom', tegn)
    return () => {
      map.off('zoom', tegn)
    }
  }, [mapData])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (!ownPosition) {
      markører.current.nøyaktighet = null
      markører.current.punkt?.remove()
      markører.current.punkt = null
      markører.current.sirkel?.remove()
      markører.current.sirkel = null
      return
    }

    const lngLat = mmToSynth(ownPosition.x, ownPosition.y, mapData.crs)

    // Sirkelen legges til først, så punktet havner oppå den.
    if (!markører.current.sirkel) {
      const el = document.createElement('div')
      el.className = 'gps-noyaktighet'
      el.setAttribute('aria-hidden', 'true')
      markører.current.sirkel = new Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      markører.current.sirkel.setLngLat(lngLat)
    }

    if (!markører.current.punkt) {
      const el = document.createElement('div')
      el.className = 'gps-punkt'
      markører.current.punkt = new Marker({ element: el })
        .setLngLat(lngLat)
        .addTo(map)
    } else {
      markører.current.punkt.setLngLat(lngLat)
    }
    const punkt = markører.current.punkt.getElement()
    punkt.classList.toggle('gammel', Boolean(ownPosition.gammel))
    punkt.setAttribute(
      'aria-label',
      ownPosition.gammel ? 'Din siste kjente posisjon' : 'Din posisjon',
    )

    const radiusMm = (ownPosition.accuracyM * 1000) / mapData.crs.scale
    const kant = mmToSynth(ownPosition.x + radiusMm, ownPosition.y, mapData.crs)
    const gammel = Boolean(ownPosition.gammel)
    markører.current.nøyaktighet = { lngLat, kant, gammel }
    const sirkel = markører.current.sirkel.getElement()
    const a = map.project(lngLat)
    const b = map.project(kant)
    const radius = Math.hypot(b.x - a.x, b.y - a.y)
    const vis = !gammel && Number.isFinite(radius) && radius > 12
    sirkel.style.display = vis ? '' : 'none'
    if (vis) {
      sirkel.style.width = `${radius * 2}px`
      sirkel.style.height = `${radius * 2}px`
    }
  }, [ownPosition, mapData])

  // --- Laget ---
  //
  // Én markør per enhet, med navnet under. Navnet står fast framfor å komme
  // fram ved trykk: spørsmålet er «hvem er det der borte», og det skal kunne
  // leses med et blikk, med hansker på.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const finnes = markører.current.laget
    const nå = new Set<string>()
    for (const p of lagPosisjoner ?? []) {
      nå.add(p.id)
      const lngLat = mmToSynth(p.x, p.y, mapData.crs)
      let marker = finnes.get(p.id)
      if (!marker) {
        const el = document.createElement('div')
        el.className = 'lag-punkt'
        el.innerHTML =
          '<span class="lag-prikk"></span><span class="lag-etikett"><strong></strong><small></small></span>'
        marker = new Marker({ element: el, anchor: 'top' }).setLngLat(lngLat).addTo(map)
        finnes.set(p.id, marker)
      } else {
        marker.setLngLat(lngLat)
      }
      const el = marker.getElement()
      el.classList.toggle('gammel', p.gammel)
      el.setAttribute('aria-label', `${p.navn}, ${p.undertekst}`)
      const navn = el.querySelector('strong')
      const under = el.querySelector('small')
      if (navn && navn.textContent !== p.navn) navn.textContent = p.navn
      if (under && under.textContent !== p.undertekst) under.textContent = p.undertekst
    }
    for (const [id, marker] of finnes) {
      if (!nå.has(id)) {
        marker.remove()
        finnes.delete(id)
      }
    }
  }, [lagPosisjoner, mapData])
}
