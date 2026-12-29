import { useEffect, useRef, type RefObject } from 'react'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { flyttTilPosisjonen, type Kartvisning } from '../lib/bakgrunnskart'

/**
 * Flytter bakgrunnskartet til enheten når posisjonen kommer etter at dialogen
 * er åpnet. Nettleseren spør først da, se `flyttTilPosisjonen`.
 */
export function useHoppTilPosisjon(
  kart: RefObject<MapLibreMap | null>,
  start: Kartvisning,
  egenPosisjon: { lat: number; lon: number } | null,
) {
  const lat = egenPosisjon?.lat
  const lon = egenPosisjon?.lon
  useEffect(() => {
    const map = kart.current
    if (!map || lat === undefined || lon === undefined) return
    const c = map.getCenter()
    const til = flyttTilPosisjonen(start, { lat: c.lat, lon: c.lng, zoom: map.getZoom() }, { lat, lon })
    if (til) map.jumpTo({ center: [til.lon, til.lat], zoom: til.zoom })
  }, [kart, start, lat, lon])
}

/**
 * Kobler midtknapp-drag (klikk på rullehjulet) til panorering på et
 * MapLibre-kart, uansett hvilket verktøy eller hvilken modus som er aktiv.
 *
 * Lytter på både mouse- og pointer-hendelser (i fangstfasen på `window`), siden
 * Safari/WebKit og enkelte musedrivere på macOS sender `mousemove` uten pålitelig
 * `pointermove` for midtknappen. Når begge fyres for samme posisjon, gir den
 * andre `dx = dy = 0` og hoppes over.
 */
export function kobleMidtknappPan(map: MapLibreMap): () => void {
  const el = map.getContainer()
  let drag: { x: number; y: number } | null = null

  const slutt = () => {
    if (!drag) return
    drag = null
    el.classList.remove('midt-panorerer')
    window.removeEventListener('mousemove', flytt, true)
    window.removeEventListener('pointermove', flytt, true)
    window.removeEventListener('mouseup', slutt, true)
    window.removeEventListener('pointerup', slutt, true)
    window.removeEventListener('pointercancel', slutt, true)
    window.removeEventListener('blur', slutt)
  }
  const flytt = (ev: MouseEvent | PointerEvent) => {
    if (!drag) return
    const dx = drag.x - ev.clientX
    const dy = drag.y - ev.clientY
    if (dx === 0 && dy === 0) return
    ev.preventDefault()
    map.panBy([dx, dy], { animate: false })
    drag = { x: ev.clientX, y: ev.clientY }
  }
  const start = (cx: number, cy: number) => {
    if (drag) return
    drag = { x: cx, y: cy }
    el.classList.add('midt-panorerer')
    window.addEventListener('mousemove', flytt, true)
    window.addEventListener('pointermove', flytt, true)
    window.addEventListener('mouseup', slutt, true)
    window.addEventListener('pointerup', slutt, true)
    window.addEventListener('pointercancel', slutt, true)
    window.addEventListener('blur', slutt)
  }
  const påMidt = (ev: PointerEvent | MouseEvent) => {
    if (ev.button !== 1) return
    if (ev.target instanceof Element && ev.target.closest('button, input, a')) return
    ev.preventDefault()
    ev.stopPropagation()
    start(ev.clientX, ev.clientY)
  }
  const påAux = (ev: MouseEvent) => {
    if (ev.button !== 1) return
    ev.preventDefault()
    ev.stopPropagation()
  }

  el.addEventListener('mousedown', påMidt, true)
  el.addEventListener('pointerdown', påMidt, true)
  el.addEventListener('auxclick', påAux, true)
  return () => {
    el.removeEventListener('mousedown', påMidt, true)
    el.removeEventListener('pointerdown', påMidt, true)
    el.removeEventListener('auxclick', påAux, true)
    slutt()
  }
}

/** Holder en ref oppdatert med om Alt/Option-tasten holdes nede. */
export function useAltKeyRef() {
  const alt = useRef(false)
  useEffect(() => {
    const sett = (ev: KeyboardEvent) => {
      alt.current = ev.altKey
    }
    const slipp = () => {
      alt.current = false
    }
    window.addEventListener('keydown', sett)
    window.addEventListener('keyup', sett)
    window.addEventListener('blur', slipp)
    return () => {
      window.removeEventListener('keydown', sett)
      window.removeEventListener('keyup', sett)
      window.removeEventListener('blur', slipp)
    }
  }, [])
  return alt
}

/** Holder en ref oppdatert med om Shift-tasten holdes nede. */
export function useShiftKeyRef() {
  const shift = useRef(false)
  useEffect(() => {
    const sett = (ev: KeyboardEvent) => {
      shift.current = ev.shiftKey
    }
    const slipp = () => {
      shift.current = false
    }
    window.addEventListener('keydown', sett)
    window.addEventListener('keyup', sett)
    window.addEventListener('blur', slipp)
    return () => {
      window.removeEventListener('keydown', sett)
      window.removeEventListener('keyup', sett)
      window.removeEventListener('blur', slipp)
    }
  }, [])
  return shift
}
