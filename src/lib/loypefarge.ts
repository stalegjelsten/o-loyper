/**
 * Fargen løypetrykket trykkes i, når den ikke skal være kartets (eller
 * normens) lilla: ringene, strekene, numrene og symbolene. Lagres som CMYK i
 * andeler, «c,m,y,k», som fargene i layouten. En del av trykket
 * (`Trykkvalg.løypefarge`), så den huskes, deles og lagres med
 * utskriftsinnstillingene, og klubben kan ha den i klubbprofilen
 * (`Klubbutskrift.løypefarge`). Bare utskriften, ikke kartet i appen.
 *
 * Serveren leser fila, så den har ingenting med seg fra resten av appen.
 */

export type Løypecmyk = [number, number, number, number]

/** De ferdige fargene. Den første er normens (ISOM og ISSprOM). */
export const LØYPEFARGER: readonly { farge: string; navn: string }[] = [
  { farge: '0.35,0.85,0,0', navn: 'Normens lilla' },
  { farge: '0.5,1,0,0', navn: 'Kraftig lilla' },
  { farge: '0.7,0.9,0,0', navn: 'Blålilla' },
  { farge: '0,1,0,0', navn: 'Magenta' },
  { farge: '0,1,0.8,0', navn: 'Rød' },
]

/** Fargen som CMYK i andeler, eller `null` når den er ugyldig eller så lys at løypa ikke synes. */
export function løypecmyk(farge: unknown): Løypecmyk | null {
  if (typeof farge !== 'string' || farge.length > 60) return null
  const deler = farge.split(',')
  if (deler.length !== 4 || deler.some((d) => !d.trim())) return null
  const c = deler.map(Number)
  if (c.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) return null
  return c.reduce((sum, v) => sum + v, 0) < 0.2 ? null : (c as Løypecmyk)
}

export function løypefargeAv(cmyk: readonly number[]): string {
  return cmyk.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100).join(',')
}

export function rensLøypefarge(farge: unknown): string | undefined {
  const c = løypecmyk(farge)
  return c ? løypefargeAv(c) : undefined
}

/** Navnet på en ferdig farge, ellers CMYK i prosent. */
export function løypefargenavn(farge: string): string {
  const ferdig = LØYPEFARGER.find((f) => f.farge === farge)
  if (ferdig) return ferdig.navn
  return `CMYK ${(løypecmyk(farge) ?? []).map((v) => Math.round(v * 100)).join('/')}`
}
