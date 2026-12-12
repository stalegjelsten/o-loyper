import { useCallback, useEffect, useRef } from 'react'

/** Det som står i historikken over et åpent arrangement. */
const VAKT = { løypeleggingVakt: true } as const

export const erVakt = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'løypeleggingVakt' in state

/**
 * Nettleserens tilbake-knapp og tilbake-sveipet på en telefon skal gjøre det
 * samme som «‹»: spørre før appen forlater arrangementet. Mens `åpen` er sann,
 * ligger det derfor en vakt øverst i historikken. Et tilbake tar vakta bort
 * (`popstate`); da legges den på igjen, og `onTilbake` kalles.
 *
 * Gir tilbake `slipp`, som tar vakta bort når brukeren faktisk går ut, så
 * nettleserens tilbake fra lista går dit brukeren var før appen.
 */
export function useTilbakevakt(åpen: boolean, onTilbake: () => void): () => void {
  const slipper = useRef(false)
  const aktiv = useRef(åpen)
  aktiv.current = åpen
  const onTilbakeRef = useRef(onTilbake)
  onTilbakeRef.current = onTilbake

  useEffect(() => {
    // Etter en omlasting står vakta fra forrige gang der allerede.
    if (!åpen || erVakt(history.state)) return
    history.pushState({ ...VAKT }, '')
  }, [åpen])

  useEffect(() => {
    const tilbake = () => {
      if (slipper.current) {
        slipper.current = false
        return
      }
      if (!aktiv.current || erVakt(history.state)) return
      // En lenke med # (deling, merke fra klokka) er ikke et tilbake.
      if (location.hash) return
      history.pushState({ ...VAKT }, '')
      onTilbakeRef.current()
    }
    window.addEventListener('popstate', tilbake)
    return () => window.removeEventListener('popstate', tilbake)
  }, [])

  return useCallback(() => {
    if (!erVakt(history.state)) return
    slipper.current = true
    history.back()
  }, [])
}
