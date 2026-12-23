/**
 * Arkivkartet: ett georeferert bilde av kartet i et arrangement, uten
 * løypetrykk, til et kartarkiv utenfor appen.
 *
 * Et kartarkiv som henter et klokkeløp eller et arrangement med
 * tjenestenøkkelen (`server/src/ruter/arkivkart.ts`), tegner løypene og
 * sporene selv, og trenger bare kartet under. Serveren kan ikke tegne det —
 * den har verken georefereringen eller noe som tegner OCAD — så appen tegner
 * det når noen som kan føre for laget, har arrangementet åpent
 * (`useArkivkartSynk`), og laster det opp — bare når verten har gitt en annen
 * tjeneste nøkkel hit (`TJENESTE_NOKKEL`).
 *
 * Bildet dekker postene med `ARKIVKART_MARG_M` rundt, rundet ut til et
 * rutenett på `ARKIVKART_RUTE_M`, så det ikke tegnes på nytt hver gang en post
 * dras en meter. Uten poster dekker det hele kartet.
 *
 * (Ikke det samme som kartarkivet i appen, lib/kartarkiv.ts, som er
 * kartfilene verten legger ut.)
 *
 * Modulen er ren og uten avhengigheter, og importeres av serveren.
 */

/** Et område i kartets millimeter, med y oppover som i OCAD. */
export interface Mmboks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Den fineste oppløsningen, i meter per piksel. */
export const ARKIVKART_FINESTE_MPP = 0.625

/** Lengste side på bildet, i piksler. Mange telefoner tar ikke større lerret. */
export const ARKIVKART_MAKS_SIDE = 4096

/** JPEG-kvaliteten. Et o-kart har mange skarpe kanter, og tåler lite mer. */
export const ARKIVKART_KVALITET = 0.85

/** Så langt ut fra postene bildet går, i meter. */
export const ARKIVKART_MARG_M = 300

/** Rutenettet kantene rundes ut til, i meter. */
export const ARKIVKART_RUTE_M = 160

/** Største arkivkart serveren tar imot, i byte. */
export const MAKS_ARKIVKART_BYTE = 8 * 1024 * 1024

/** Et hjørne som [breddegrad, lengdegrad]. */
export type Hjørne = [lat: number, lon: number]

/** Bildets hjørner: øverst til venstre, øverst til høyre, nederst til høyre, nederst til venstre. */
export interface Arkivhjørner {
  nw: Hjørne
  ne: Hjørne
  se: Hjørne
  sw: Hjørne
}

/** Det serveren har om arkivkartet, utenom bildet. */
export interface Arkivkartinfo {
  fv: string
  bredde: number
  høyde: number
  /** Området bildet dekker, i kartets millimeter. */
  område: Mmboks
  hjørner: Arkivhjørner
}

/**
 * Oppløsningen og størrelsen for et område på `breddeM` × `høydeM` meter:
 * så fint som `ARKIVKART_FINESTE_MPP`, men ikke over `ARKIVKART_MAKS_SIDE`
 * piksler på den lengste leden.
 */
export function arkivkartstørrelse(
  breddeM: number,
  høydeM: number,
): { mpp: number; bredde: number; høyde: number } | null {
  if (!(breddeM > 0) || !(høydeM > 0) || !Number.isFinite(breddeM) || !Number.isFinite(høydeM)) return null
  const mpp = Math.max(ARKIVKART_FINESTE_MPP, Math.max(breddeM, høydeM) / ARKIVKART_MAKS_SIDE)
  const side = (m: number) => Math.min(ARKIVKART_MAKS_SIDE, Math.max(1, Math.round(m / mpp)))
  return { mpp, bredde: side(breddeM), høyde: side(høydeM) }
}

/**
 * Området rundt postene: rektangelet rundt dem med `ARKIVKART_MARG_M` på hver
 * side, rundet ut til `ARKIVKART_RUTE_M`. `meterPerMm` er hvor mange meter
 * én kartmillimeter er i terrenget. Null uten poster.
 */
export function arkivområde(poster: { x: number; y: number }[], meterPerMm: number): Mmboks | null {
  if (!(meterPerMm > 0) || !Number.isFinite(meterPerMm)) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of poster) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  if (!Number.isFinite(minX)) return null
  const marg = ARKIVKART_MARG_M / meterPerMm
  const rute = ARKIVKART_RUTE_M / meterPerMm
  return {
    minX: Math.floor((minX - marg) / rute) * rute,
    minY: Math.floor((minY - marg) / rute) * rute,
    maxX: Math.ceil((maxX + marg) / rute) * rute,
    maxY: Math.ceil((maxY + marg) / rute) * rute,
  }
}

/**
 * Hjørnene fra `overleggHjørner` i lib/overlegg.ts (`[lon, lat]`, i
 * rekkefølgen øverst til venstre og med klokka), som `Arkivhjørner`.
 */
export function somArkivhjørner(
  hjørner: [[number, number], [number, number], [number, number], [number, number]],
): Arkivhjørner {
  const [nw, ne, se, sw] = hjørner.map(([lon, lat]) => [lat, lon] as Hjørne)
  return { nw: nw!, ne: ne!, se: se!, sw: sw! }
}

/**
 * Fra kartets millimeter til WGS84, med hjørnene til arkivkartet. Over et
 * orienteringskart er projeksjonen så godt som lineær (se lib/overlegg.ts),
 * så en bilineær interpolasjon mellom hjørnene treffer — og serveren slipper
 * projeksjonskoden.
 */
export function mmTilWgs84(
  kart: Pick<Arkivkartinfo, 'område' | 'hjørner'>,
  x: number,
  y: number,
): { lat: number; lon: number } {
  const { område: o, hjørner: h } = kart
  const u = (x - o.minX) / (o.maxX - o.minX)
  const v = (o.maxY - y) / (o.maxY - o.minY)
  const langs = (a: Hjørne, b: Hjørne, t: number): Hjørne => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const [lat, lon] = langs(langs(h.nw, h.ne, u), langs(h.sw, h.se, u), v)
  return { lat, lon }
}

/** Et hjørne fra en kropp, eller `null`. */
function lesHjørne(rå: unknown): Hjørne | null {
  if (!Array.isArray(rå) || rå.length !== 2) return null
  const [lat, lon] = rå as unknown[]
  if (typeof lat !== 'number' || typeof lon !== 'number') return null
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (Math.abs(lat) > 85 || Math.abs(lon) > 180) return null
  return [lat, lon]
}

/**
 * Så langt hjørnene kan ligge fra hverandre, i grader: over 50 kilometer, og
 * bare et vern mot tall som ikke kan være et o-kart.
 */
const MAKS_SPENN_GRADER = 0.5

/** Hjørnene fra en kropp, eller `null` når de ikke kan være et kart. */
export function lesArkivhjørner(rå: unknown): Arkivhjørner | null {
  if (!rå || typeof rå !== 'object') return null
  const r = rå as Record<string, unknown>
  const nw = lesHjørne(r.nw)
  const ne = lesHjørne(r.ne)
  const se = lesHjørne(r.se)
  const sw = lesHjørne(r.sw)
  if (!nw || !ne || !se || !sw) return null
  const alle = [nw, ne, se, sw]
  const spenn = (i: 0 | 1) => Math.max(...alle.map((h) => h[i])) - Math.min(...alle.map((h) => h[i]))
  if (spenn(0) > MAKS_SPENN_GRADER || spenn(1) > MAKS_SPENN_GRADER) return null
  if (spenn(0) === 0 || spenn(1) === 0) return null
  return { nw, ne, se, sw }
}

/** Et område i kartmillimeter fra en kropp, eller `null`. */
export function lesMmboks(rå: unknown): Mmboks | null {
  if (!rå || typeof rå !== 'object') return null
  const { minX, minY, maxX, maxY } = rå as Record<string, unknown>
  const tall = [minX, minY, maxX, maxY]
  if (!tall.every((t) => typeof t === 'number' && Number.isFinite(t) && Math.abs(t) < 1e6)) return null
  const b = { minX, minY, maxX, maxY } as Mmboks
  return b.maxX > b.minX && b.maxY > b.minY ? b : null
}

/** Om bytene begynner som en JPEG (FF D8 FF). */
export function erJpeg(data: Uint8Array): boolean {
  return data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
}

/**
 * Bredden og høyden i et JPEG, lest av rammehodet (SOF). Null når bytene
 * ikke er et JPEG, eller hodet ikke finnes før bildedataene.
 */
export function jpegMål(data: Uint8Array): { bredde: number; høyde: number } | null {
  if (!erJpeg(data)) return null
  let i = 2
  while (i + 3 < data.length) {
    if (data[i] !== 0xff) return null
    // Fyllbyte (FF) foran merket.
    while (data[i + 1] === 0xff && i + 2 < data.length) i++
    const merke = data[i + 1]!
    i += 2
    // Merker uten lengde: RST0–7 og TEM.
    if ((merke >= 0xd0 && merke <= 0xd7) || merke === 0x01) continue
    if (merke === 0xd9 || merke === 0xda) return null
    if (i + 1 >= data.length) return null
    const lengde = (data[i]! << 8) | data[i + 1]!
    if (lengde < 2) return null
    const sof = merke >= 0xc0 && merke <= 0xcf && merke !== 0xc4 && merke !== 0xc8 && merke !== 0xcc
    if (sof) {
      if (lengde < 7 || i + 6 >= data.length) return null
      const høyde = (data[i + 3]! << 8) | data[i + 4]!
      const bredde = (data[i + 5]! << 8) | data[i + 6]!
      return bredde > 0 && høyde > 0 ? { bredde, høyde } : null
    }
    i += lengde
  }
  return null
}
