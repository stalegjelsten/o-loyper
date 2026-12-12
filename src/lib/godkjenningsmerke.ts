/**
 * Godkjenningsmerket
 * ------------------
 * Et kart som er godkjent av kretsen, kan ha kretsens stempel på seg: «Godkjent»
 * i bue over kretsens omriss, og «o-krets 2020» under. Merket legges ut som et
 * bilde i Utskrift (`Kartobjekt.godkjenningsmerke`), men tegnes herfra, så
 * årstallet alltid er det som står i Kartopplysninger (`Kartinfo.godkjentÅr`),
 * og merket faller bort om kartet ikke lenger er merket som godkjent.
 *
 * Merkene står i `GODKJENNINGSMERKER`, tegnet med `tegnOcad`:
 * flatene som baner, bokstavene som tekst med dreining. Alt i millimeter på
 * arket, med y oppover, som i tegnelista.
 */
import { FLYTT, KURVE, LINJE, LUKK, type Bane } from './trykk/bane'

export interface Godkjenningsmerke {
  id: string
  navn: string
  /** Fargen i trykket, som `Kartobjekt.farge` («c,m,y,k»). */
  farge: string
  /** Fargen på skjermen. */
  skjermfarge: string
  /** Skriftstørrelse og linjeavstand i millimeter. */
  størrelse: number
  linjeavstand: number
  /** Rammen rundt merket, med litt luft. */
  boks: { minX: number; minY: number; maxX: number; maxY: number }
  flater: Bane[]
  /** Bokstavene og tekstene. Den siste er kretsen og året, se `merketekster`. */
  tekster: { x: number; y: number; vinkel: number; linjer: string[] }[]
  /** Linjene i den siste teksten, med året. */
  linjerMedÅr: (år: string) => string[]
}

export const GODKJENNINGSMERKER: readonly Godkjenningsmerke[] = []

export function finnMerke(id: string | undefined): Godkjenningsmerke | undefined {
  return GODKJENNINGSMERKER.find((m) => m.id === id)
}

/** Høyde delt på bredde, som `Logo.forhold`. */
export function merkeforhold(m: Godkjenningsmerke): number {
  return (m.boks.maxY - m.boks.minY) / (m.boks.maxX - m.boks.minX)
}

/** Tekstene i merket, med året satt inn i den siste. */
export function merketekster(m: Godkjenningsmerke, år: string): Godkjenningsmerke['tekster'] {
  return m.tekster.map((t, i) => (i === m.tekster.length - 1 ? { ...t, linjer: m.linjerMedÅr(år.trim()) } : t))
}

const tall = (v: number) => String(Math.round(v * 1000) / 1000)

/** En bane (y oppover) som SVG-sti (y nedover), med origo i øvre venstre hjørne av boksen. */
function sti(bane: Bane, x0: number, topp: number): string {
  const ut: string[] = []
  const p = (x: number, y: number) => `${tall(x - x0)} ${tall(topp - y)}`
  for (let i = 0; i < bane.length; ) {
    const op = bane[i]!
    if (op === FLYTT) {
      ut.push(`M${p(bane[i + 1]!, bane[i + 2]!)}`)
      i += 3
    } else if (op === LINJE) {
      ut.push(`L${p(bane[i + 1]!, bane[i + 2]!)}`)
      i += 3
    } else if (op === KURVE) {
      ut.push(`C${p(bane[i + 1]!, bane[i + 2]!)} ${p(bane[i + 3]!, bane[i + 4]!)} ${p(bane[i + 5]!, bane[i + 6]!)}`)
      i += 7
    } else {
      if (op === LUKK) ut.push('Z')
      i += 1
    }
  }
  return ut.join('')
}

function escape(tekst: string): string {
  return tekst.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/**
 * Merket som SVG, i millimeter: til skjermen, og som bildet i fila, så
 * Purple Pen og andre som ikke kjenner merket, har noe å vise.
 */
export function merkeSvg(m: Godkjenningsmerke, år: string): string {
  const { minX, maxX, minY, maxY } = m.boks
  const b = maxX - minX
  const h = maxY - minY
  const flater = m.flater.map((f) => sti(f, minX, maxY)).join('')
  const tekster = merketekster(m, år)
    .map((t) => {
      const grader = (-t.vinkel * 180) / Math.PI
      const linjer = t.linjer
        .map((l, i) => `<tspan x="0" y="${tall(i * m.linjeavstand)}">${escape(l)}</tspan>`)
        .join('')
      return `<text transform="translate(${tall(t.x - minX)} ${tall(maxY - t.y)}) rotate(${tall(grader)})">${linjer}</text>`
    })
    .join('')
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${tall(b)} ${tall(h)}" width="${tall(b)}mm" height="${tall(h)}mm">` +
    `<path fill="${m.skjermfarge}" fill-rule="evenodd" d="${flater}"/>` +
    `<g fill="${m.skjermfarge}" font-family="Arial, Helvetica, sans-serif" font-size="${tall(m.størrelse)}">${tekster}</g>` +
    `</svg>`
  )
}
