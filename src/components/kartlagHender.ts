import { Marker, type Map as MapLibreMap } from 'maplibre-gl'
import './kartlagHender.css'

/**
 * Hånda til en annen i laget: den peker på det hen arbeider med, i fargen hens og
 * med navnet på. Den følger objektet eller posten hen har valgt, ikke musa.
 */
export interface Hånd {
  id: string
  navn: string
  farge: string
  /** Der fingeren peker, eller midten av ringen. */
  lngLat: [number, number]
  /**
   * Ringen rundt det hen har valgt: et punkt på kanten, når den skal følge kartet
   * (en postring), eller en fast radius på skjermen (en stein). Uten: bare hånda.
   */
  ring?: { kant: [number, number] } | { px: number }
}

/** En post en annen i laget holder på med, i Poster eller Løyper. */
export interface AndresPost {
  enhet: string
  navn: string
  farge: string
  post: string
}

/** Fingeren peker opp mot (8, 2) i en rute på 24 × 24. */
const HÅND =
  'M8 1.6a2.1 2.1 0 0 0-2.1 2.1v10.5l-.8-.7a2.1 2.1 0 0 0-2.9 3l3.8 3.8c1.5 1.4 3.2 2.2 5.9 2.2h1.9a8 8 0 0 0 8-8v-3.4a2 2 0 0 0-3.9-.6v-.4a2 2 0 0 0-3.9-.6V9.2a2 2 0 0 0-3.9-.5V3.7A2.1 2.1 0 0 0 8 1.6z'

/** Legger hendene over kartet. Gir funksjonen som tar dem bort. */
export function visHender(kart: MapLibreMap, hender: Hånd[]): () => void {
  if (hender.length === 0) return () => {}
  const markører = hender.map((h) => {
    const el = document.createElement('div')
    el.className = 'tegnerhånd'
    el.style.setProperty('--farge', h.farge)
    if (h.ring) {
      const ring = document.createElement('span')
      ring.className = 'tegnerring'
      el.append(ring)
    }
    const hånd = document.createElement('span')
    hånd.className = 'tegnerpeker'
    hånd.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HÅND}"/></svg>`
    const navn = document.createElement('b')
    navn.textContent = h.navn
    hånd.append(navn)
    el.append(hånd)
    return { h, el, markør: new Marker({ element: el }).setLngLat(h.lngLat).addTo(kart) }
  })
  const mål = () => {
    for (const { h, el } of markører) {
      if (!h.ring) continue
      let r = 'px' in h.ring ? h.ring.px : 0
      if ('kant' in h.ring) {
        const a = kart.project(h.lngLat)
        const b = kart.project(h.ring.kant)
        r = Math.hypot(b.x - a.x, b.y - a.y)
      }
      el.style.setProperty('--r', `${Math.max(8, r).toFixed(1)}px`)
    }
  }
  mål()
  kart.on('zoom', mål)
  return () => {
    kart.off('zoom', mål)
    for (const { markør } of markører) markør.remove()
  }
}
