/**
 * Lagene kartredigereren tegner utkastet med når MapLibre tegner kartet.
 *
 * Stilen får bare lag for symbolene objektene bruker, men i redigereren kan det
 * tegnes med alle symbolene i fila. Lagene til de andre lages også, og merkes,
 * så de bare brukes til utkastet: i kartet selv er det ingenting å tegne med
 * dem, og hvert lag der koster for hvert eneste objekt.
 */
import type { LayerSpecification } from 'maplibre-gl'

type Lag = LayerSpecification & { metadata?: Record<string, unknown> }

/** Om laget bare er til for utkastet, og ikke skal stå i kartet. */
export const erBareUtkast = (lag: LayerSpecification): boolean =>
  (lag as Lag).metadata?.bareUtkast === true

/** Merker lagene til symboler ingen objekter i kartet bruker, på plass. */
export function merkBareUtkast(stil: LayerSpecification[], iBruk: ReadonlySet<number>): void {
  for (const lag of stil as Lag[]) {
    const sym = /^symbol-(\d+)/.exec(lag.id)?.[1]
    if (sym === undefined || iBruk.has(Number(sym))) continue
    lag.metadata = { ...lag.metadata, bareUtkast: true }
  }
}

/**
 * Lagene utkastet tegnes med, i den rekkefølgen de skal legges inn, og laget i
 * kartet hvert av dem skal ligge rett under. Tvillingen til et lag i kartet
 * havner rett over det, så fargerekkefølgen holder. `øverst` er det første laget
 * over kartet.
 */
export function utkastlag(
  stil: readonly LayerSpecification[],
  øverst: string | undefined,
): { lag: LayerSpecification; under: string | undefined }[] {
  const ut: { lag: LayerSpecification; under: string | undefined }[] = []
  let under = øverst
  for (let i = stil.length - 1; i >= 0; i--) {
    const lag = stil[i]!
    ut.push({ lag, under })
    if (!erBareUtkast(lag)) under = lag.id
  }
  return ut.reverse()
}
