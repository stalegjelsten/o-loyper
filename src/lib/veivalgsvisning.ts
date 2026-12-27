import { useCallback, useSyncExternalStore } from 'react'
import { normForMålestokk } from './kartnorm'
import type { Lengdemåling, Punkt } from './types'

/** Fargen på det beste veivalget og den lovlige veien i kartet, som CMYK. De skrives aldri på arket. */
export const VEIVALGFARGE = '0,0.65,1,0'
export const LOVLIGFARGE = '0.9,0.1,0.45,0.25'

/**
 * Måten en ny løype måles på: i sprint langs korteste lovlige vei, i skogen langs
 * strekene. En OCAD-løypefil har ikke plass til valget, og måler selv, så der
 * får en ny løype det ikke uten at noen ber om det.
 */
export function lengdeForNyLøype(norm: string | undefined, målestokk: number, ocad: boolean): Lengdemåling | undefined {
  if (ocad) return undefined
  return (norm ?? normForMålestokk(målestokk)) === 'issprom' ? 'lovlig' : undefined
}

/**
 * Hvilke av punktene i en vei det er plass til å vise en knott på: de som er
 * minst `minst` fra den forrige knotten og fra postene i endene. Resten kommer
 * når man zoomer inn.
 */
export function medPlassTilKnott(bane: readonly Punkt[], minst: number): number[] {
  const ut: number[] = []
  const til = bane[bane.length - 1]
  let forrige = bane[0]
  for (let i = 1; i < bane.length - 1; i++) {
    const p = bane[i]!
    const langtNok = (q: Punkt | undefined) => Boolean(q) && Math.hypot(p.x - q!.x, p.y - q!.y) >= minst
    if (!langtNok(forrige) || !langtNok(til)) continue
    ut.push(i - 1)
    forrige = p
  }
  return ut
}

/** En avkrysning som er på til den slås av, og huskes på enheten. */
function visningsvalg(nøkkel: string): () => [boolean, (på: boolean) => void] {
  const lyttere = new Set<() => void>()
  const les = () => {
    try {
      return localStorage.getItem(nøkkel) !== '1'
    } catch {
      return true
    }
  }
  const abonner = (l: () => void) => {
    lyttere.add(l)
    return () => {
      lyttere.delete(l)
    }
  }
  return function useVisningsvalg() {
    const på = useSyncExternalStore(abonner, les, () => true)
    const sett = useCallback((v: boolean) => {
      try {
        if (v) localStorage.removeItem(nøkkel)
        else localStorage.setItem(nøkkel, '1')
      } catch {
        // Uten lagring gjelder standardvalget.
      }
      for (const l of lyttere) l()
    }, [])
    return [på, sett]
  }
}

/** Om veivalgene vises i kartet i Løyper også når verktøyet ikke er valgt. */
export const useVisVeivalg = visningsvalg('loypelegging.veivalg.skjult')

/** Om veiene lengden er målt langs, vises i kartet i Løyper. */
export const useVisLovlig = visningsvalg('loypelegging.lovlig.skjult')
