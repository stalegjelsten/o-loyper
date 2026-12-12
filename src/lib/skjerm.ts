import { useEffect, useState } from 'react'

/**
 * Grensen der kartet og postlista får plass side om side.
 *
 * Appen er laget for en telefon i skogen, men den brukes også på en skjerm
 * hjemme når løypene skal planlegges — og der er det sløsing å vise kartet og
 * lista hver for seg når begge får plass. Grensen er satt der en spalte på om
 * lag 22 rem blir stående uten å presse kartet sammen.
 */
export const BRED_SKJERM_PX = 900

/** Følger et media query så lenge komponenten lever. */
export function useMediaQuery(query: string): boolean {
  const [treff, setTreff] = useState(() => sjekk(query))

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia(query)
    const oppdater = () => setTreff(mq.matches)
    oppdater()
    mq.addEventListener('change', oppdater)
    return () => mq.removeEventListener('change', oppdater)
  }, [query])

  return treff
}

function sjekk(query: string): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia(query).matches
}

/** Om skjermen er bred nok til at kart og liste vises samtidig. */
export function useBredSkjerm(): boolean {
  return useMediaQuery(`(min-width: ${BRED_SKJERM_PX}px)`)
}

/**
 * Om en tast skal gå til et skrivefelt eller en nedtrekksliste, og ikke brukes
 * som hurtigtast over kartet — som mellomrom for å panorere. En knapp som bare
 * beholdt fokus etter et klikk i verktøyraden, skal ikke stoppe panoreringen
 * når pekeren står over kartet.
 */
export function iTekstfelt(mål: EventTarget | null): boolean {
  const el = mål as HTMLElement | null
  if (!el || !el.tagName) return false
  return /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable
}

/**
 * Mellomrom holdt inne mens pekeren er over et element (`over`), som i
 * Photoshop. Sann fra tasten trykkes til den slippes; tastaturet ellers er i
 * fred. `på` usann skrur det av.
 */
export function useMellomrom(over: { current: boolean }, på = true): boolean {
  const [holdt, setHoldt] = useState(false)
  useEffect(() => {
    if (!på) {
      setHoldt(false)
      return
    }
    const ned = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || !over.current || iTekstfelt(e.target)) return
      if (document.querySelector('.overlegg')) return
      e.preventDefault()
      if (!e.repeat) setHoldt(true)
    }
    const opp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      setHoldt((v) => {
        if (v) e.preventDefault()
        return false
      })
    }
    const slipp = () => setHoldt(false)
    window.addEventListener('keydown', ned)
    window.addEventListener('keyup', opp)
    window.addEventListener('blur', slipp)
    return () => {
      window.removeEventListener('keydown', ned)
      window.removeEventListener('keyup', opp)
      window.removeEventListener('blur', slipp)
    }
  }, [over, på])
  return holdt
}

/**
 * Holder skjermen våken så lenge `på` er sann og appen er framme.
 *
 * Under utsetting ligger telefonen i hånda med kartet oppe, og en skjerm som
 * slukker mellom hver post, stopper også posisjonen. Systemet slipper låsen
 * selv når appen legges bort, så den må tas på nytt når appen kommer fram.
 * Mangler nettleseren Wake Lock, eller sier den nei (strømsparing), går
 * skjermen i dvale som før.
 */
export function useVåkenSkjerm(på: boolean): void {
  useEffect(() => {
    if (!på || typeof navigator === 'undefined' || !('wakeLock' in navigator)) return
    let lås: WakeLockSentinel | null = null
    let ferdig = false

    const ta = async () => {
      if (ferdig || lås || document.visibilityState !== 'visible') return
      try {
        const ny = await navigator.wakeLock.request('screen')
        if (ferdig) {
          void ny.release().catch(() => {})
          return
        }
        lås = ny
        ny.addEventListener('release', () => {
          if (lås === ny) lås = null
        })
      } catch {
        // Avslått: skjermen slukker som vanlig.
      }
    }

    void ta()
    document.addEventListener('visibilitychange', ta)
    return () => {
      ferdig = true
      document.removeEventListener('visibilitychange', ta)
      void lås?.release().catch(() => {})
      lås = null
    }
  }, [på])
}
