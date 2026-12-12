/**
 * Arbeidsområde / beskjæring av kartet
 * ------------------------------------
 * Et orienteringskart dekker ofte langt mer terreng enn ett enkelt arrangement
 * bruker. Med et arbeidsområde (`kartkropp`, i kartets millimeter) klipper
 * appen både kartobjektene og bakgrunnsflisene til området som faktisk brukes,
 * mens originalfila (OCAD) forblir urørt.
 */
export interface Kartkropp {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/**
 * Leser et arbeidsområde som har kommet over nettet eller fra lageret.
 * Kaster ved ugyldig form, slik at serveren kan svare 400.
 */
export function lesKartkropp(verdi: unknown): Kartkropp | null {
  if (verdi === null || verdi === undefined) return null
  if (typeof verdi !== 'object' || Array.isArray(verdi)) {
    throw new Error('Arbeidsområdet må være et objekt.')
  }
  const v = verdi as Record<string, unknown>
  const minX = v.minX
  const minY = v.minY
  const maxX = v.maxX
  const maxY = v.maxY
  for (const [navn, x] of [
    ['minX', minX],
    ['minY', minY],
    ['maxX', maxX],
    ['maxY', maxY],
  ] as const) {
    if (typeof x !== 'number' || !Number.isFinite(x)) {
      throw new Error(`Arbeidsområdets «${navn}» må være et gyldig tall.`)
    }
  }
  if ((minX as number) >= (maxX as number) || (minY as number) >= (maxY as number)) {
    throw new Error('Arbeidsområdet må ha positiv bredde og høyde.')
  }
  return {
    minX: minX as number,
    minY: minY as number,
    maxX: maxX as number,
    maxY: maxY as number,
  }
}

/** Om to arbeidsområder er like, der ingen er lik ingen. */
export function sammeKartkropp(
  a: Kartkropp | null | undefined,
  b: Kartkropp | null | undefined,
): boolean {
  if (!a || !b) return !a && !b
  return (
    a.minX === b.minX &&
    a.minY === b.minY &&
    a.maxX === b.maxX &&
    a.maxY === b.maxY
  )
}
