import { useSyncExternalStore } from 'react'

/**
 * Om serveren er koblet til arrangørsystemet (`ARRANGORSYSTEM` på serveren, se
 * `server/src/konfig.ts`). Det er av som standard: O-løyper står for seg selv,
 * og bare en vert som bruker arrangørsystemet, slår det på.
 *
 * Det meste fra arrangørsystemet (klasseplanen, postregisteret, løpet i Eventor)
 * vises bare når det finnes, og en server med koblingen av gir det ikke ut.
 * Bryteren her er for det som ellers ville stått fast: tekster som forklarer
 * hva koblingen gir, og navnet på systemet et arrangement er opprettet i.
 *
 * Svaret fra `/api/konfig` huskes på enheten, så appen vet det også når den
 * starter uten dekning. Uten svar noen gang er det av.
 */
const NØKKEL = 'o-loyper.arrangorsystem'
const lyttere = new Set<() => void>()

/** Svaret i minnet; lest fra enheten første gang det trengs. */
let verdi: boolean | null = null

export function lesArrangørsystem(): boolean {
  if (verdi === null) {
    try {
      verdi = localStorage.getItem(NØKKEL) === '1'
    } catch {
      verdi = false
    }
  }
  return verdi
}

/** Husker hva serveren svarte, og sier fra til dem som viser noe av det. */
export function settArrangørsystem(på: boolean): void {
  if (på === lesArrangørsystem()) return
  verdi = på
  try {
    if (på) localStorage.setItem(NØKKEL, '1')
    else localStorage.removeItem(NØKKEL)
  } catch {
    // Uten lagring gjelder svaret bare til appen lukkes.
  }
  for (const l of lyttere) l()
}

const abonner = (l: () => void) => {
  lyttere.add(l)
  return () => {
    lyttere.delete(l)
  }
}

/** Om serveren er koblet til arrangørsystemet. */
export function useArrangørsystem(): boolean {
  return useSyncExternalStore(abonner, lesArrangørsystem)
}
