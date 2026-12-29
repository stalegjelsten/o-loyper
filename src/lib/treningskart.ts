import { useCallback, useSyncExternalStore } from 'react'
import type { Trykkvalg } from './trykk/utskriftsvalg'

/**
 * Treningskart (kurvekart og annet kartinnhold, kart uten nord, maskering og
 * korridor) er for de få, og står derfor ikke framme i Utskrift før brukeren
 * har bedt om dem — i oppsettveiviseren eller ved å åpne bolken «Treningskart»
 * under «Trykk». Valget gjelder arrangementet og ligger på enheten. Det som alt er
 * i bruk (`trykketErTreningskart`, `harKorridor`), vises uansett, så ingenting
 * på arket står uten valgene sine.
 */
const PREFIKS = 'loypelegging.treningskart.'
const lyttere = new Set<() => void>()

export function lesTreningskart(id: string | null): boolean {
  if (!id) return false
  try {
    return localStorage.getItem(PREFIKS + id) === '1'
  } catch {
    return false
  }
}

export function settTreningskart(id: string | null, på: boolean): void {
  if (!id) return
  try {
    if (på) localStorage.setItem(PREFIKS + id, '1')
    else localStorage.removeItem(PREFIKS + id)
  } catch {
    // Uten lagring gjelder valget ikke videre; det som er i bruk, vises likevel.
  }
  for (const l of lyttere) l()
}

const abonner = (l: () => void) => {
  lyttere.add(l)
  return () => {
    lyttere.delete(l)
  }
}

/** Om treningskart er slått på for arrangementet, og en funksjon som setter det. */
export function useTreningskart(id: string | null): [boolean, (på: boolean) => void] {
  const på = useSyncExternalStore(abonner, () => lesTreningskart(id))
  const sett = useCallback((v: boolean) => settTreningskart(id, v), [id])
  return [på, sett]
}

/** Om trykket bruker noe av det som hører til treningskart. */
export function trykketErTreningskart(t: Trykkvalg | undefined): boolean {
  return Boolean(t && (t.filter || t.maske || t.form))
}

/**
 * Om det er tegnet en korridor, et område med eget kartinnhold eller et innfelt kart i
 * løypefila: da står verktøyene og valgene framme.
 */
export function harKorridor(event: { objekter?: Array<{ art: string; innfelt?: unknown }> }): boolean {
  return (event.objekter ?? []).some((o) => o.art === 'korridor' || o.art === 'filterområde' || o.innfelt !== undefined)
}
