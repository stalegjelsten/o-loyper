/**
 * Hvilken karttegner enheten bruker: MapLibres egne lag, eller den raske, som
 * tegner kartet av trekanter regnet ut én gang (karttrekanter.ts).
 *
 * Den raske er standard. Den kan slås av på en enhet, i kartmenyen, om kartet
 * ser feil ut der, og appen slår den selv av der den ikke lar seg starte.
 */
import { lesStreng, skrivStreng } from './lagring'

/**
 * Fra denne pikseltettheten synes ikke trappene i kantene på flatene, og
 * trekantene som jevner dem ut, lages ikke. Det gjelder i praksis telefoner.
 */
export const TETT_SKJERM = 2.5

const NØKKEL = 'loypelegging.karttegner'
const AV = 'vanlig'

export function brukRaskTegner(): boolean {
  return lesStreng(NØKKEL) !== AV
}

/** Det arbeideren trenger å vite for å lage trekantene, eller `null` med MapLibres lag. */
export function trekantvalg(): { kanter: boolean } | null {
  if (!brukRaskTegner()) return null
  return { kanter: typeof devicePixelRatio !== 'number' || devicePixelRatio < TETT_SKJERM }
}

export function settRaskTegner(på: boolean): void {
  skrivStreng(NØKKEL, på ? null : AV)
}

/**
 * Den raske tegneren lot seg ikke starte på denne enheten: slå den av og les
 * kartet på nytt med MapLibres lag. Kan ikke valget lagres, lastes ikke appen på
 * nytt, for da ville den stått og gjort det om og om igjen.
 */
export function girOppRaskTegner(feil: unknown, lastPåNytt: () => void = () => location.reload()): void {
  console.error('[karttegner] slår av rask karttegning:', feil)
  settRaskTegner(false)
  if (!brukRaskTegner()) lastPåNytt()
}
