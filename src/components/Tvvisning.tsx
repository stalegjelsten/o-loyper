import { type CSSProperties, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import type { Avspillingsklokke } from '../lib/avspilling'
import { tvSkala } from '../lib/kamera'
import { useVåkenSkjerm } from '../lib/skjerm'

/**
 * TV-visningen: kartet og avspillingen alene på skjermen, til en skjerm som
 * deles med en TV (AirPlay, Chromecast). Appen sender ingenting til TV-en selv.
 *
 * Kartet fyller skjermen over en stripe med løpet, løperne, strekket og klokka i
 * skrift som kan leses fra sofaen. Linja og knappene står framme mens musa
 * rører seg eller en finger nettopp var borti skjermen, og forsvinner etterpå.
 * Skjermen holdes våken. Fra kartarkivet utenfor appen (`tvview.js` der).
 *
 * `data-tv` på <html> er `våken` eller `hvile`, og stilene gjør resten.
 */

/** Så lenge (ms) står knappene framme etter siste berøring … */
const HVILE_MS = 3000
/** … og når ingenting spilles, så man rekker å finne spill-knappen. */
const HVILE_STOPPET_MS = 8000

/** Om TV-visningen står nå. Kartet spør, for da dekker ingenting av det. */
export const erTvvisning = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.tv !== undefined

/**
 * Ber om hele skjermen. Må kalles rett i trykket. Safari på iPhone har det
 * ikke, og da fyller visningen det nettleseren gir den.
 */
export async function beOmFullskjerm(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })
  } catch {
    // Avslått: visningen virker i vinduet også.
  }
}

export interface TvvisningProps {
  klokke: Avspillingsklokke
  /** Navnet på løpet, og løypa eller klassen under. */
  tittel: string
  undertittel?: string
  løpere: readonly { id: string; navn: string; farge: string }[]
  /** Strekket som løpes ved tiden på klokka, eller strekket som er valgt. */
  strekk: string
  tid: string
  /** Hvor langt løpet er, eller tomt med klokkeslett. */
  lengde: string
  onLukk: () => void
  /** Kartet har fått en annen størrelse: utsnittet legges på nytt. */
  onTilpass: () => void
  /** Hvor mye større løperne skal tegnes. */
  onSkala: (skala: number) => void
}

export function Tvvisning({
  klokke,
  tittel,
  undertittel,
  løpere,
  strekk,
  tid,
  lengde,
  onLukk,
  onTilpass,
  onSkala,
}: TvvisningProps) {
  const stripeRef = useRef<HTMLDivElement | null>(null)
  useVåkenSkjerm(true)
  const spiller = useSyncExternalStore(klokke.abonner, () => klokke.spiller)
  const nå = useRef({ onLukk, onTilpass, onSkala, spiller })
  nå.current = { onLukk, onTilpass, onSkala, spiller }

  // Størrelsen: stripa under kartet, og kartet over den.
  useLayoutEffect(() => {
    const rot = document.documentElement
    const stripe = stripeRef.current
    const flate = stripe?.closest('.kartflate')
    rot.dataset.tv = 'våken'
    let ur: ReturnType<typeof setTimeout> | undefined
    const mål = () => {
      rot.style.setProperty('--tv-stripe', `${stripe?.offsetHeight ?? 0}px`)
      clearTimeout(ur)
      ur = setTimeout(() => {
        const b = flate?.clientWidth ?? 0
        const h = (flate?.clientHeight ?? 0) - (stripe?.offsetHeight ?? 0)
        const skala = tvSkala(b, h)
        rot.style.setProperty('--tv-skala', String(skala))
        nå.current.onSkala(skala)
        nå.current.onTilpass()
      }, 120)
    }
    mål()
    const vakt = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mål)
    if (stripe) vakt?.observe(stripe)
    if (flate) vakt?.observe(flate)
    return () => {
      vakt?.disconnect()
      clearTimeout(ur)
      delete rot.dataset.tv
      rot.style.removeProperty('--tv-stripe')
      rot.style.removeProperty('--tv-skala')
      nå.current.onSkala(1)
      // Tilbake i appen har kartet en annen størrelse, når den er lagt ut igjen.
      const tilpass = nå.current.onTilpass
      setTimeout(tilpass, 250)
    }
  }, [])

  // Knappene: framme mens noen rører skjermen, og borte etterpå.
  useEffect(() => {
    const rot = document.documentElement
    let ur: ReturnType<typeof setTimeout> | undefined
    let rørt = 0
    /** Fingeren som vekket knappene, skal ikke også trykke på noe. */
    let vekket = false
    let ned: { x: number; y: number; t: number } | null = null
    let tastatur = false
    const hvil = () => {
      // Ikke mens noen går gjennom knappene med tastaturet.
      if (tastatur && document.activeElement?.closest('.avspilling-ramme')) return våkne()
      const igjen = nå.current.spiller ? 0 : rørt + HVILE_STOPPET_MS - performance.now()
      if (igjen > 0) {
        ur = setTimeout(hvil, igjen)
        return
      }
      rot.dataset.tv = 'hvile'
    }
    const våkne = () => {
      rot.dataset.tv = 'våken'
      rørt = performance.now()
      clearTimeout(ur)
      ur = setTimeout(hvil, HVILE_MS)
    }
    // Nettleseren melder også en bevegelse når siden endres under en mus som ligger stille.
    let sist = ''
    const vedFlytt = (e: PointerEvent) => {
      const her = `${e.clientX},${e.clientY}`
      if (her !== sist) {
        tastatur = false
        våkne()
      }
      sist = her
    }
    const vedNed = (e: PointerEvent) => {
      vekket = e.pointerType === 'touch' && rot.dataset.tv === 'hvile'
      ned = { x: e.clientX, y: e.clientY, t: performance.now() }
      tastatur = false
      våkne()
    }
    const iKartet = (e: Event) =>
      e.target instanceof Element &&
      Boolean(e.target.closest('.maplibregl-canvas-container, .kart')) &&
      !e.target.closest('button, a, input, select, .avspilling-lapp')
    // Et trykk i kartet starter og stopper løpet. Et drag gjør det ikke, og
    // heller ikke et langt trykk, som åpner menyen for felles start.
    const vedKlikk = (e: MouseEvent) => {
      if (vekket) {
        vekket = false
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      if (!iKartet(e) || e.altKey) return
      e.stopImmediatePropagation()
      const flyttet = ned ? Math.hypot(e.clientX - ned.x, e.clientY - ned.y) : 0
      const holdt = ned ? performance.now() - ned.t : 0
      if (flyttet < 6 && holdt < 500) klokke.veksle()
    }
    const vedTast = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        nå.current.onLukk()
        return
      }
      tastatur = true
      våkne()
    }
    våkne()
    document.addEventListener('pointermove', vedFlytt, { capture: true, passive: true })
    document.addEventListener('pointerdown', vedNed, { capture: true, passive: true })
    document.addEventListener('click', vedKlikk, { capture: true })
    window.addEventListener('keydown', vedTast, { capture: true })
    return () => {
      clearTimeout(ur)
      document.removeEventListener('pointermove', vedFlytt, { capture: true })
      document.removeEventListener('pointerdown', vedNed, { capture: true })
      document.removeEventListener('click', vedKlikk, { capture: true })
      window.removeEventListener('keydown', vedTast, { capture: true })
    }
  }, [klokke])

  // Går man ut av fullskjerm (Esc eller et sveip), lukkes visningen, og omvendt.
  useEffect(() => {
    let varFull = Boolean(document.fullscreenElement)
    const vedEndring = () => {
      if (document.fullscreenElement) varFull = true
      else if (varFull) nå.current.onLukk()
    }
    document.addEventListener('fullscreenchange', vedEndring)
    return () => {
      document.removeEventListener('fullscreenchange', vedEndring)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  return (
    <div className="tv-stripe" ref={stripeRef}>
      <div className="tv-hva">
        <strong>{tittel}</strong>
        {undertittel && <span>{undertittel}</span>}
      </div>
      {løpere.length > 1 && (
        <ul className="tv-lopere">
          {løpere.map((l) => (
            <li key={l.id} style={{ '--farge': l.farge } as CSSProperties}>
              {l.navn}
            </li>
          ))}
        </ul>
      )}
      <div className="tv-naa">
        {strekk && <span className="tv-strekk">{strekk}</span>}
        <b>{tid}</b>
        {lengde && <span className="tv-lengde">/ {lengde}</span>}
      </div>
    </div>
  )
}
