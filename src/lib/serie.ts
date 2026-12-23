/**
 * Serien et arrangement hører til: «Tirsdagstreninger høst 2026»,
 * «KM-helga», et løp over to dager. Bare et navn, uten egen liste på
 * serveren; arrangementene med samme navn er serien. Startsida samler dem
 * (`samleSerier` i lib/startliste.ts).
 *
 * Navnet settes i «Navn og dato» og deles med laget som modulene
 * (`serieUsendt`, `synkSerie` i lib/deltarrangement.ts, feltet `serie` på
 * serveren, retten `løyper`): den siste som sender, vinner.
 *
 * Ren modul uten React, importeres av serveren.
 */

/** Lengste navn på en serie. */
export const MAKS_SERIENAVN = 80

/** Navnet slik det lagres: uten mellomrom i endene, og `null` når det er tomt. */
export function vaskSerie(navn: string | null | undefined): string | null {
  const vasket = (navn ?? '').replace(/\s+/g, ' ').trim()
  return vasket ? vasket.slice(0, MAKS_SERIENAVN) : null
}

/** Vasker serien fra en forespørsel. Kaster med en tekst som sier hva som var galt. */
export function lesSerie(verdi: unknown): string | null {
  if (verdi === null) return null
  if (typeof verdi !== 'string') throw new Error('Serien må være en tekst.')
  return vaskSerie(verdi)
}

/** Om to arrangementer står i samme serie (navnet uten store og små bokstaver). */
export function sammeSerie(a: string | null | undefined, b: string | null | undefined): boolean {
  return (vaskSerie(a)?.toLocaleLowerCase('nb') ?? null) === (vaskSerie(b)?.toLocaleLowerCase('nb') ?? null)
}

/** Seriene som finnes, i alfabetisk rekkefølge, hver én gang. */
export function serienavn(arrangementer: readonly { serie?: string | null }[]): string[] {
  const navn = new Map<string, string>()
  for (const a of arrangementer) {
    const s = vaskSerie(a.serie)
    if (s && !navn.has(s.toLocaleLowerCase('nb'))) navn.set(s.toLocaleLowerCase('nb'), s)
  }
  return [...navn.values()].sort((a, b) => a.localeCompare(b, 'nb'))
}
