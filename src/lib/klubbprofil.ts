/**
 * Klubbprofilen: det som gjør arkene til klubbens egne — kortnavnet,
 * fargene i ramma, klubbmerket, nordpila og andre logoer.
 *
 * Profilen hører til tjenesten, ikke til koden. Verten legger den i en mappe
 * på serveren (`KLUBBPROFIL`, se `server/src/klubbprofil.ts` og
 * `.env.eksempel`), serveren gir den ut på `/api/klubbprofil`, og appen
 * husker den på enheten, så den er der uten dekning. Arkmalene med ramme og
 * tittelfelt bygges av den (`standardoppsett` i `kartoppsettBibliotek.ts`),
 * og bildene står i logobanken (`innebygdeLogoer` i `logobank.ts`). Uten
 * profil får malene svart ramme og ingen merke.
 */
import { useSyncExternalStore } from 'react'
import { type Klubbprofil, lesKlubbprofil } from './klubbprofilformat'

export * from './klubbprofilformat'

// --- Profilen på denne enheten ------------------------------------------------

const NØKKEL = 'o-loyper.klubbprofil'
const lyttere = new Set<() => void>()

function fraLager(): Klubbprofil | null {
  try {
    const rå = typeof localStorage === 'undefined' ? null : localStorage.getItem(NØKKEL)
    return rå ? lesKlubbprofil(JSON.parse(rå)) : null
  } catch {
    return null
  }
}

let verdi: Klubbprofil | null | undefined

/** Profilen serveren ga sist, eller `null`. */
export function klubbprofil(): Klubbprofil | null {
  if (verdi === undefined) verdi = fraLager()
  return verdi
}

/** Setter profilen serveren ga, og husker den på enheten. */
export function settKlubbprofil(ny: Klubbprofil | null): void {
  const før = klubbprofil()
  if (JSON.stringify(før) === JSON.stringify(ny)) return
  verdi = ny
  try {
    if (ny) localStorage.setItem(NØKKEL, JSON.stringify(ny))
    else localStorage.removeItem(NØKKEL)
  } catch {
    // Uten lager gjelder den til appen lukkes.
  }
  for (const lytter of lyttere) lytter()
}

export function useKlubbprofil(): Klubbprofil | null {
  return useSyncExternalStore(
    (lytter) => {
      lyttere.add(lytter)
      return () => lyttere.delete(lytter)
    },
    klubbprofil,
    klubbprofil,
  )
}
