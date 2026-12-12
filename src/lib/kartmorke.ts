/**
 * Hvor mørkt kartet er, i et grovt rutenett — til å holde postnumrene unna
 * det mørkeste.
 *
 * Løypepåtrykket blandes ofte med kartet (`Lilla` `blandet`): lilla trykkes
 * oppå, og det som ligger under, synes gjennom. Et nummer over svart, mørkt
 * grønt, olivengrønt eller blått vann blir da nesten borte. Plasseringen av
 * numrene (`plasserNumre`) får derfor vite hvor mørkt det er der hvert nummer
 * kunne stå, og velger heller en lysere plass når den finnes like ved.
 *
 * Kartet tegnes én gang i lav oppløsning (se `trykk/morkekart.ts`), og hver
 * rute får et tall for hvor mørk den er. Et oppslag er da bare å summere de
 * få rutene et nummer dekker. Samme rutenett brukes av kartet på skjermen,
 * løypeleggeren og PDF-en, så de er enige om hvor numrene står.
 */

export interface Mørkekart {
  /** Venstre kant av rutenettet, i kart-millimeter. */
  minX: number
  /** Øvre kant av rutenettet, i kart-millimeter (første rad ligger øverst). */
  maxY: number
  /** Rutenes side, i kart-millimeter. */
  celle: number
  kolonner: number
  rader: number
  /** Mørket i hver rute, 0 (hvitt papir) til 255, rad for rad fra toppen. */
  verdi: Uint8Array
}

/** Rutenettets oppløsning: fire ruter per kartmillimeter, så et nummer dekker et par hundre. */
export const MØRKE_RUTER_PER_MM = 4

/** Flere ruter enn dette tegnes ikke; et stort kart får grovere ruter. */
export const MØRKE_MAKS_RUTER = 3e6

/** Rutestørrelsen og lerretets mål for et kart med denne utstrekningen. */
export function mørkeoppløsning(område: {
  minX: number
  minY: number
  maxX: number
  maxY: number
}): { skala: number; bredde: number; høyde: number } | null {
  const b = område.maxX - område.minX
  const h = område.maxY - område.minY
  if (!(b > 0) || !(h > 0) || !Number.isFinite(b * h)) return null
  const skala = Math.min(MØRKE_RUTER_PER_MM, Math.sqrt(MØRKE_MAKS_RUTER / (b * h)))
  const bredde = Math.max(1, Math.ceil(b * skala))
  const høyde = Math.max(1, Math.ceil(h * skala))
  return { skala, bredde, høyde }
}

/**
 * Hvor vanskelig det er å lese lilla tekst over en trykkfarge, fra 0 til 1.
 *
 * Hver trykkfarge veies etter hvor mye den skjuler lilla oppå seg: svart nesten
 * helt, cyan (vann) godt, magenta like mye — lilla blir grumsete i brunt og
 * olivengrønt — og gult nesten ikke. Cyan og gult sammen er grønt, som er
 * mørkere på papiret enn hver for seg.
 *
 * Med fargene i et norsk ISOM-kart: svart 0,9, grønt 0,62, blått 0,6,
 * olivengrønt 0,46, grønt 60 % 0,37, gult 0,2 og grønt 30 % 0,19.
 */
export function mørkeAvCmyk([c, m, y, k]: readonly [number, number, number, number]): number {
  return 1 - (1 - 0.9 * k) * (1 - 0.6 * c) * (1 - 0.6 * m) * (1 - 0.05 * y) * (1 - 0.3 * c * y)
}

/**
 * Bygger rutenettet av et kart tegnet i gråtoner, der hver farge er tegnet
 * med sitt mørke (`mørkeAvCmyk`) som svart: RGBA-pikslene fra et lerret som
 * viser `område` med `skala` piksler per millimeter, øverste rad først.
 */
export function mørkekartAvPiksler(
  data: Uint8ClampedArray | Uint8Array,
  bredde: number,
  høyde: number,
  område: { minX: number; maxY: number },
  skala: number,
): Mørkekart {
  const verdi = new Uint8Array(bredde * høyde)
  for (let i = 0, p = 0; i < verdi.length; i++, p += 4) {
    // Gjennomsnittet av kanalene, så et bilde i kartet også teller; det som
    // er gjennomsiktig, er papir.
    const lys = (data[p]! + data[p + 1]! + data[p + 2]!) / 3
    verdi[i] = Math.round((255 - lys) * (data[p + 3]! / 255))
  }
  return { minX: område.minX, maxY: område.maxY, celle: 1 / skala, kolonner: bredde, rader: høyde, verdi }
}

/**
 * Gjennomsnittlig mørke i boksen, fra 0 til 1. Hver rute teller med den delen
 * av den som ligger i boksen; utenfor kartet er det hvitt papir.
 */
export function mørkeIBoks(
  m: Mørkekart,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): number {
  const areal = (maxX - minX) * (maxY - minY)
  if (!(areal > 0)) return 0
  const c = m.celle
  // Kolonner fra venstre, rader fra toppen.
  const k0 = Math.max(0, Math.floor((minX - m.minX) / c))
  const k1 = Math.min(m.kolonner - 1, Math.floor((maxX - m.minX) / c))
  const r0 = Math.max(0, Math.floor((m.maxY - maxY) / c))
  const r1 = Math.min(m.rader - 1, Math.floor((m.maxY - minY) / c))
  if (k1 < k0 || r1 < r0) return 0
  let sum = 0
  for (let r = r0; r <= r1; r++) {
    const topp = m.maxY - r * c
    const dy = Math.min(maxY, topp) - Math.max(minY, topp - c)
    if (dy <= 0) continue
    const rad = r * m.kolonner
    for (let k = k0; k <= k1; k++) {
      const venstre = m.minX + k * c
      const dx = Math.min(maxX, venstre + c) - Math.max(minX, venstre)
      if (dx <= 0) continue
      sum += m.verdi[rad + k]! * dx * dy
    }
  }
  return sum / 255 / areal
}

/** Oppslaget `plasserNumre` tar imot, se `Bakgrunn` i postnummer.ts. */
export function bakgrunnFra(
  m: Mørkekart | null | undefined,
): ((minX: number, minY: number, maxX: number, maxY: number) => number) | undefined {
  return m ? (minX, minY, maxX, maxY) => mørkeIBoks(m, minX, minY, maxX, maxY) : undefined
}
