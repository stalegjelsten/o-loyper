/**
 * Klubbens fargeoppsett på denne enheten: lista serveren ga sist, husket så
 * den er der uten dekning, som klubbprofilen (`lib/klubbprofil.ts`). Hentes
 * med tjenesteoppsettet i App, og settes på nytt av svaret når en
 * administrator lagrer eller tar bort. Se `lib/klubbfarger.ts`.
 */
import { useSyncExternalStore } from 'react'
import { type Klubbfargeliste, lesKlubbfargeliste } from './klubbfarger'

const NØKKEL = 'o-loyper.klubbfarger'
const TOM: Klubbfargeliste = { oppsett: [], kanStyre: false }
const lyttere = new Set<() => void>()

function fraLager(): Klubbfargeliste {
  try {
    const rå = typeof localStorage === 'undefined' ? null : localStorage.getItem(NØKKEL)
    if (!rå) return TOM
    const data = JSON.parse(rå) as { oppsett?: unknown; kanStyre?: unknown }
    const oppsett = lesKlubbfargeliste(data.oppsett)
    return oppsett ? { oppsett, kanStyre: data.kanStyre === true } : TOM
  } catch {
    return TOM
  }
}

let verdi: Klubbfargeliste | undefined

/** Lista serveren ga sist. Tom uten. */
export function klubbensFarger(): Klubbfargeliste {
  if (verdi === undefined) verdi = fraLager()
  return verdi
}

/** Setter lista serveren ga, og husker den på enheten. */
export function settKlubbensFarger(ny: Klubbfargeliste): void {
  if (JSON.stringify(klubbensFarger()) === JSON.stringify(ny)) return
  verdi = ny
  try {
    localStorage.setItem(NØKKEL, JSON.stringify(ny))
  } catch {
    // Uten lager gjelder den til appen lukkes.
  }
  for (const lytter of lyttere) lytter()
}

export function useKlubbensFarger(): Klubbfargeliste {
  return useSyncExternalStore(
    (lytter) => {
      lyttere.add(lytter)
      return () => lyttere.delete(lytter)
    },
    klubbensFarger,
    klubbensFarger,
  )
}
