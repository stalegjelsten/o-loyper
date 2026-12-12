/**
 * Nedlastingen av georefererte bilder: bildet, world-fila og .prj, i en ZIP
 * eller hver for seg. Brukes av Eksport (hele kartet) og Utskrift (arkene).
 * Skilt fra lib/worldfil.ts, som utskriftsarbeideren også leser.
 */
import { lastNedFil } from './eksport'
import { lagZip } from './garminkart'
import { prjFil, worldEndelse, worldfil, type Affin } from './worldfil'

/** En fil som skal lastes ned. */
export interface Nedlasting {
  navn: string
  data: Uint8Array
  type: string
}

/**
 * Bildet og filene som georefererer det: world-fila, og .prj når
 * koordinatsystemet er et appen kan skrive. `navn` er uten endelse.
 */
export function georeferertBilde(
  navn: string,
  format: 'png' | 'jpeg',
  data: Uint8Array,
  georef: { epsg: number; affin: Affin } | null,
  kartet: { minX: number; maxY: number; skala: number } | undefined,
): Nedlasting[] {
  const filer: Nedlasting[] = [{ navn: `${navn}.${format === 'png' ? 'png' : 'jpg'}`, data, type: `image/${format}` }]
  if (!georef || !kartet) return filer
  const tekst = new TextEncoder()
  filer.push({
    navn: `${navn}${worldEndelse(format)}`,
    data: tekst.encode(worldfil(georef.affin, kartet, kartet.skala)),
    type: 'text/plain',
  })
  const prj = prjFil(georef.epsg)
  if (prj) filer.push({ navn: `${navn}.prj`, data: tekst.encode(prj), type: 'text/plain' })
  return filer
}

/**
 * Laster ned filene i én ZIP, eller hver for seg. Hver for seg går det litt
 * tid mellom dem: Chrome slipper ellers gjerne alle utenom den første av
 * flere nedlastinger startet i samme øyeblikk.
 */
export async function lastNedFiler(filer: Nedlasting[], somZip: boolean, zipnavn: string): Promise<string[]> {
  if (somZip && filer.length > 1) {
    const zip = lagZip(filer)
    lastNedFil(new Blob([zip as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), zipnavn)
    return [zipnavn]
  }
  for (const [i, f] of filer.entries()) {
    if (i > 0) await new Promise((r) => setTimeout(r, 400))
    lastNedFil(new Blob([f.data as Uint8Array<ArrayBuffer>], { type: f.type }), f.navn)
  }
  return filer.map((f) => f.navn)
}

