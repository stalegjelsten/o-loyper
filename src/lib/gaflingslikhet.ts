/**
 * Hvor like to gaflinger er: greinene de har felles. To løpere med samme grein
 * i fem av seks gaflinger løper nesten den samme løypa, også når hver grein er
 * brukt like mange ganger i alt. Den som deler ut eller velger ut gaflinger,
 * bruker derfor likheten med hver av de andre, ikke bare hvor ofte en grein er
 * brukt (`gaflingsfordeling.ts`, `gaflingsvalg.ts`).
 *
 * Likheten er i tredje potens: et par med mye felles teller mer enn flere par
 * med litt, så summen blir lavest når ingen to er svært like.
 */

/**
 * Det som skiller en kode fra en annen: greinene, og plassen de står på. I en
 * sommerfugl har alle de samme sløyfene, og det er rekkefølgen som er ulik.
 */
function merker(kode: string): Set<string> {
  return new Set([...kode].flatMap((b, i) => [b, `${b}${i}`]))
}

/**
 * Likheten mellom en gafling og hver av `koder`, regnet ut én gang per kode.
 * Koden trenger ikke være en av `koder`.
 */
export function likhetMed(koder: readonly string[]): (kode: string) => Float64Array {
  const alle = koder.map((k) => [...merker(k)])
  const rader = new Map<string, Float64Array>()
  return (kode) => {
    const kjent = rader.get(kode)
    if (kjent) return kjent
    const har = merker(kode)
    const rad = Float64Array.from(alle, (m) => {
      let felles = 0
      for (const x of m) if (har.has(x)) felles++
      return felles ** 3
    })
    rader.set(kode, rad)
    return rad
  }
}
