/**
 * Trygg lesing og skriving mot nettleserens `localStorage`.
 *
 * I privat modus eller når kvota er full kan `localStorage` kaste feil; her
 * faller lesing tilbake til `null` og skriving ignoreres stille.
 */

export function lesStreng(nøkkel: string): string | null {
  try {
    return localStorage.getItem(nøkkel)
  } catch {
    return null
  }
}

export function skrivStreng(nøkkel: string, verdi: string | null): void {
  try {
    if (verdi === null) localStorage.removeItem(nøkkel)
    else localStorage.setItem(nøkkel, verdi)
  } catch {
    // Uten lagring gjelder valget bare for denne økten.
  }
}

export function lesJson<T>(nøkkel: string): T | null {
  const rå = lesStreng(nøkkel)
  if (rå === null) return null
  try {
    return JSON.parse(rå) as T
  } catch {
    return null
  }
}

export function skrivJson(nøkkel: string, verdi: unknown): void {
  skrivStreng(nøkkel, verdi === null ? null : JSON.stringify(verdi))
}
