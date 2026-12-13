/**
 * Godkjenningsmerket
 * ------------------
 * Et kart som er godkjent av kretsen, kan ha kretsens stempel på seg: «Godkjent»
 * i bue over kretsens omriss, og «o-krets 2020» under. Merket legges ut som et
 * bilde i Utskrift (`Kartobjekt.godkjenningsmerke`), men tegnes herfra, så
 * årstallet alltid er det som står i Kartopplysninger (`Kartinfo.godkjentÅr`),
 * og merket faller bort om kartet ikke lenger er merket som godkjent.
 *
 * Merkene er Agder o-krets og Vest-Agder o-krets (kretsen før
 * sammenslåingen i 2020, for kart godkjent før det). Tegningen er hentet
 * fra kretsens egen OCAD-fil, tegnet med `tegnOcad`:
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

/** Agder o-krets, fra «AgderOkretsGodkjenningsmerkeISOM2017.ocd» (sprintutgaven er lik). */
const AGDER: Godkjenningsmerke = {
  id: 'agder',
  navn: 'Agder o-krets',
  farge: '1,0,0,0',
  skjermfarge: '#009fe3',
  størrelse: 2.046,
  linjeavstand: 2.455,
  boks: { minX: -6.3, minY: -5.2, maxX: 6.8, maxY: 9.3 },
  flater: [
    [0, -3.06, 5.4, 1, -1.83, 1.28, 1, 2.25, -0.87, 1, 0.74, 3.4, 1, -3.06, 5.4, 3, 0, 0.41, 3.12, 1, 1.66, -0.17, 1, -1.43, 1.54, 3],
    [0, -2.34, 2.88, 2, -2.56, 2.92, -2.79, 2.7, -2.76, 2.45, 2, -2.68, 1.92, -2.58, 1.59, -2.76, 1.06, 2, -2.78, 1.41, -2.8, 1.62, -2.86, 1.96, 2, -2.87, 2.08, -3.01, 2.12, -3.11, 2.08, 2, -3.23, 1.99, -3.34, 1.92, -3.32, 1.78, 2, -3.2, 1.29, -3.15, 1.01, -3.15, 0.51, 2, -3.14, 0.2, -3.39, 0.11, -3.62, -0.04, 2, -3.72, -0.13, -3.74, -0.26, -3.67, -0.36, 2, -3.59, -0.49, -3.44, -0.54, -3.32, -0.45, 2, -2.88, -0.16, -2.57, -0.07, -2.07, -0.19, 2, -1.59, -0.26, -1.4, -0.31, -0.93, -0.31, 2, -0.8, -0.31, -0.76, -0.19, -0.76, -0.06, 2, -0.74, 0.08, -0.82, 0.21, -0.98, 0.23, 2, -1.41, 0.24, -1.6, 0.24, -2.01, 0.33, 2, -1.55, 0.45, -1.3, 0.36, -0.83, 0.28, 2, -0.6, 0.25, -0.25, 0.13, -0.24, 0.41, 1, -1.83, 1.28, 1, -2.15, 2.29, 2, -2.12, 2.12, -2.11, 2.02, -2.12, 1.85, 2, -2.12, 1.83, -2.2, 1.81, -2.2, 1.83, 2, -2.2, 2.03, -2.22, 2.16, -2.17, 2.34, 1, -2.34, 2.88, 3],
    [0, -1.28, 4.44, 1, -0.76, 4.18, 2, -0.76, 4.43, -0.78, 4.53, -0.77, 4.79, 2, -0.77, 4.91, -0.89, 4.97, -1.02, 4.96, 2, -1.24, 4.95, -1.28, 4.68, -1.28, 4.44, 3],
    [0, -0.61, 4.1, 1, 0, 3.8, 2, 0.32, 4.13, 0.68, 4.11, 1.19, 4.24, 2, 1.34, 4.28, 1.4, 4.46, 1.35, 4.6, 2, 1.33, 4.75, 1.18, 4.76, 1.04, 4.75, 2, 0.79, 4.68, 0.68, 4.57, 0.44, 4.48, 2, 0.76, 4.89, 1.15, 4.83, 1.64, 4.87, 2, 1.82, 4.89, 1.91, 5.05, 1.9, 5.2, 2, 1.91, 5.36, 1.79, 5.44, 1.65, 5.41, 2, 1.37, 5.34, 1.25, 5.32, 0.97, 5.24, 2, 1.14, 5.42, 1.26, 5.49, 1.42, 5.69, 2, 1.5, 5.78, 1.46, 5.9, 1.37, 5.99, 2, 1.24, 6.1, 1.07, 6.08, 0.97, 5.96, 2, 0.81, 5.67, 0.66, 5.55, 0.46, 5.29, 2, 0.44, 5.66, 0.51, 5.83, 0.49, 6.19, 2, 0.46, 6.32, 0.37, 6.38, 0.25, 6.38, 2, 0.1, 6.4, -0.04, 6.28, -0.01, 6.11, 2, -0.01, 5.74, -0.02, 5.55, 0.02, 5.18, 2, 0.02, 4.89, -0.05, 4.71, -0.19, 4.49, 2, -0.24, 4.87, -0.22, 5.07, -0.24, 5.45, 2, -0.24, 5.62, -0.37, 5.73, -0.54, 5.73, 2, -0.63, 5.73, -0.72, 5.67, -0.72, 5.58, 2, -0.7, 4.99, -0.66, 4.68, -0.61, 4.1, 3],
    [0, 0.08, 3.72, 1, 0.55, 3.5, 2, 0.63, 3.64, 0.69, 3.79, 0.57, 3.87, 2, 0.4, 3.97, 0.19, 3.88, 0.08, 3.72, 3],
    [0, 0.79, 3.24, 1, 0.99, 2.68, 2, 1.1, 2.9, 1.3, 3.19, 1.08, 3.3, 2, 0.97, 3.36, 0.85, 3.33, 0.79, 3.24, 3],
    [0, 1.01, 2.58, 1, 1.39, 1.63, 1, 1.33, 1.63, 2, 1.62, 1.53, 1.77, 1.48, 2.07, 1.38, 2, 2.21, 1.32, 2.35, 1.32, 2.42, 1.43, 2, 2.5, 1.52, 2.51, 1.65, 2.43, 1.7, 2, 2.12, 1.92, 1.95, 1.95, 1.62, 2.09, 2, 2.07, 2.1, 2.25, 1.89, 2.65, 1.68, 2, 2.76, 1.61, 2.88, 1.62, 2.97, 1.69, 2, 3.06, 1.78, 3.1, 1.93, 2.99, 2, 2, 2.7, 2.2, 2.57, 2.29, 2.25, 2.44, 2, 2.22, 2.46, 2.31, 2.4, 2.34, 2.38, 2, 2.7, 2.34, 2.82, 2.18, 3.17, 2.06, 2, 3.33, 2, 3.45, 1.97, 3.57, 2.08, 2, 3.67, 2.19, 3.68, 2.44, 3.55, 2.46, 2, 3.33, 2.53, 3.25, 2.54, 3.03, 2.6, 2, 3.01, 2.61, 3.06, 2.6, 3.08, 2.6, 2, 3.42, 2.62, 3.57, 2.66, 3.92, 2.67, 2, 4.04, 2.67, 4.09, 2.81, 4.07, 2.95, 2, 4.07, 3.06, 3.93, 3.09, 3.82, 3.08, 2, 3.53, 3.06, 3.39, 3.06, 3.09, 3.04, 2, 3.07, 3.04, 3.05, 2.98, 3.05, 3, 2, 3.21, 3.28, 3.35, 3.43, 3.6, 3.68, 2, 3.68, 3.79, 3.61, 3.93, 3.47, 4.02, 2, 3.37, 4.1, 3.2, 4.02, 3.14, 3.89, 2, 2.89, 3.5, 2.72, 3.3, 2.39, 2.95, 2, 2.45, 3.25, 2.58, 3.36, 2.75, 3.64, 2, 2.81, 3.77, 2.78, 3.93, 2.65, 3.98, 2, 2.52, 4.02, 2.4, 4, 2.33, 3.87, 2, 2.16, 3.59, 2.07, 3.47, 1.96, 3.17, 2, 1.9, 2.96, 1.75, 2.88, 1.59, 2.75, 2, 1.69, 3.04, 1.83, 3.14, 2, 3.43, 2, 2.04, 3.54, 1.98, 3.67, 1.86, 3.72, 2, 1.74, 3.76, 1.64, 3.75, 1.57, 3.65, 2, 1.31, 3.26, 1.21, 3.01, 1.01, 2.58, 3],
    [0, 1.41, 1.47, 1, 1.67, 0.77, 2, 1.8, 0.75, 1.84, 0.89, 1.86, 1.02, 2, 1.9, 1.27, 1.64, 1.35, 1.41, 1.47, 3],
  ],
  tekster: [
    { x: -5.48, y: 4.52, vinkel: 0.942, linjer: ["G"] },
    { x: -3.19, y: 7.31, vinkel: 0.405, linjer: ["d"] },
    { x: -1.81, y: 7.99, vinkel: 0.227, linjer: ["k"] },
    { x: -0.39, y: 8.26, vinkel: 0, linjer: ["j"] },
    { x: 0.24, y: 8.39, vinkel: -0.124, linjer: ["e"] },
    { x: 1.8, y: 8.2, vinkel: -0.426, linjer: ["n"] },
    { x: 3.13, y: 7.56, vinkel: -0.51, linjer: ["t"] },
    { x: 4.61, y: 6.38, vinkel: -0.927, linjer: ["a"] },
    { x: 5.45, y: 5.45, vinkel: -1.012, linjer: ["v"] },
    { x: -4.35, y: 6.35, vinkel: 0.646, linjer: ["o"] },
    { x: -5.63, y: -1.87, vinkel: 0, linjer: ["Agder", "o-krets 2020"] },
  ],
  linjerMedÅr: (år) => ['Agder', år ? `o-krets ${år}` : 'o-krets'],
}

/** Vest-Agder o-krets, fra stempelet i kartkanten på «2014-11-01 Haestad 10000.ocd» (symbol 820.0 og 821.0, godkjent 2001). */
const VEST_AGDER: Godkjenningsmerke = {
  id: 'vest-agder',
  navn: 'Vest-Agder o-krets',
  farge: '0.87,0.18,0,0',
  skjermfarge: '#0096d6',
  størrelse: 2.787,
  linjeavstand: 2.787,
  boks: { minX: -8.2, minY: -8.9, maxX: 8.2, maxY: 8.9 },
  flater: [
    [0, -3.39, 4.68, 1, -2.01, 0.6, 1, 2.25, -1.62, 1, 0.57, 2.7, 1, -3.39, 4.68, 3, 0, -1.47, 0.84, 1, 1.65, -0.9, 1, 0.15, 2.22, 1, -1.41, 0.9, 3],
    [0, -2.49, 2.16, 2, -2.79, 2.22, -2.97, 1.98, -2.97, 1.74, 2, -2.85, 1.2, -2.73, 0.9, -2.91, 0.36, 2, -2.97, 0.72, -3.03, 0.9, -3.09, 1.26, 2, -3.09, 1.38, -3.21, 1.44, -3.33, 1.38, 2, -3.39, 1.26, -3.51, 1.2, -3.51, 1.08, 2, -3.39, 0.6, -3.33, 0.3, -3.33, -0.18, 2, -3.33, -0.48, -3.51, -0.6, -3.75, -0.72, 2, -3.87, -0.84, -3.87, -0.96, -3.81, -1.08, 2, -3.75, -1.2, -3.57, -1.2, -3.45, -1.14, 2, -3.03, -0.9, -2.73, -0.78, -2.19, -0.9, 2, -1.71, -0.96, -1.53, -1.02, -1.05, -1.02, 2, -0.93, -1.02, -0.87, -0.9, -0.87, -0.78, 2, -0.87, -0.6, -0.99, -0.48, -1.11, -0.48, 2, -1.53, -0.48, -1.71, -0.48, -2.19, -0.36, 2, -1.65, -0.24, -1.41, -0.3, -0.99, -0.42, 2, -0.69, -0.48, -0.39, -0.6, -0.39, -0.3, 1, -2.01, 0.6, 1, -2.31, 1.56, 2, -2.31, 1.38, -2.31, 1.32, -2.31, 1.14, 2, -2.31, 1.14, -2.37, 1.08, -2.37, 1.14, 2, -2.37, 1.32, -2.43, 1.44, -2.37, 1.62, 1, -2.49, 2.16, 3],
    [0, -1.53, 3.72, 2, -1.53, 3.96, -1.47, 4.26, -1.29, 4.26, 2, -1.11, 4.26, -0.99, 4.2, -0.99, 4.08, 2, -0.99, 3.84, -0.99, 3.72, -0.99, 3.48, 1, -1.53, 3.72, 3],
    [0, -0.81, 3.36, 2, -0.87, 3.96, -0.99, 4.26, -0.99, 4.86, 2, -0.99, 4.98, -0.87, 5.04, -0.75, 5.04, 2, -0.63, 5.04, -0.45, 4.92, -0.45, 4.74, 2, -0.45, 4.38, -0.45, 4.2, -0.39, 3.78, 2, -0.27, 4.02, -0.21, 4.2, -0.21, 4.5, 2, -0.21, 4.8, -0.27, 5.04, -0.27, 5.4, 2, -0.27, 5.52, -0.15, 5.7, -0.03, 5.7, 2, 0.15, 5.7, 0.21, 5.64, 0.21, 5.46, 2, 0.27, 5.1, 0.21, 4.92, 0.21, 4.56, 2, 0.45, 4.8, 0.57, 4.98, 0.75, 5.22, 2, 0.81, 5.4, 1.05, 5.4, 1.11, 5.28, 2, 1.23, 5.16, 1.29, 5.1, 1.17, 4.98, 2, 1.05, 4.8, 0.93, 4.74, 0.75, 4.5, 2, 1.05, 4.62, 1.17, 4.62, 1.41, 4.68, 2, 1.59, 4.74, 1.71, 4.62, 1.71, 4.5, 2, 1.71, 4.32, 1.65, 4.2, 1.47, 4.2, 2, 0.93, 4.14, 0.51, 4.2, 0.21, 3.78, 2, 0.51, 3.9, 0.57, 3.96, 0.81, 4.02, 2, 0.99, 4.08, 1.11, 4.02, 1.17, 3.9, 2, 1.23, 3.72, 1.17, 3.6, 0.99, 3.54, 2, 0.51, 3.42, 0.15, 3.42, -0.15, 3.06, 1, -0.81, 3.36, 3],
    [0, -0.09, 3, 2, -0.03, 3.18, 0.21, 3.3, 0.39, 3.18, 2, 0.51, 3.06, 0.45, 2.94, 0.39, 2.76, 1, -0.09, 3, 3],
    [0, 0.63, 2.52, 2, 0.69, 2.64, 0.81, 2.64, 0.87, 2.58, 2, 1.11, 2.46, 0.93, 2.16, 0.81, 1.98, 1, 0.63, 2.52, 3],
    [0, 0.87, 1.86, 2, 1.11, 2.28, 1.11, 2.52, 1.41, 2.94, 2, 1.47, 3, 1.59, 3, 1.71, 3, 2, 1.83, 3, 1.89, 2.82, 1.83, 2.7, 2, 1.71, 2.4, 1.53, 2.34, 1.41, 2.04, 2, 1.59, 2.16, 1.71, 2.22, 1.83, 2.46, 2, 1.95, 2.76, 2.01, 2.88, 2.19, 3.18, 2, 2.25, 3.3, 2.37, 3.3, 2.49, 3.3, 2, 2.61, 3.24, 2.61, 3.06, 2.61, 2.94, 2, 2.43, 2.64, 2.31, 2.52, 2.25, 2.22, 2, 2.61, 2.58, 2.73, 2.76, 2.97, 3.18, 2, 3.03, 3.3, 3.21, 3.36, 3.33, 3.3, 2, 3.45, 3.24, 3.51, 3.06, 3.45, 3, 2, 3.21, 2.7, 3.09, 2.58, 2.91, 2.28, 2, 2.91, 2.28, 2.91, 2.34, 2.97, 2.34, 2, 3.27, 2.34, 3.39, 2.34, 3.69, 2.4, 2, 3.81, 2.4, 3.93, 2.34, 3.93, 2.22, 2, 3.99, 2.1, 3.93, 1.92, 3.81, 1.92, 2, 3.45, 1.92, 3.27, 1.92, 2.97, 1.86, 2, 2.91, 1.86, 2.91, 1.86, 2.91, 1.86, 2, 3.15, 1.8, 3.21, 1.8, 3.45, 1.74, 2, 3.57, 1.74, 3.57, 1.5, 3.45, 1.38, 2, 3.33, 1.26, 3.21, 1.26, 3.03, 1.32, 2, 2.73, 1.5, 2.61, 1.62, 2.19, 1.68, 2, 2.19, 1.68, 2.07, 1.74, 2.13, 1.74, 2, 2.43, 1.56, 2.61, 1.5, 2.91, 1.26, 2, 2.97, 1.2, 2.97, 1.08, 2.91, 0.96, 2, 2.79, 0.9, 2.67, 0.9, 2.55, 0.96, 2, 2.13, 1.2, 1.95, 1.38, 1.47, 1.38, 2, 1.83, 1.2, 2.01, 1.2, 2.31, 0.96, 2, 2.37, 0.9, 2.37, 0.84, 2.31, 0.72, 2, 2.25, 0.6, 2.13, 0.6, 2.01, 0.66, 2, 1.71, 0.78, 1.53, 0.84, 1.17, 0.9, 1, 1.23, 0.9, 1, 0.87, 1.86, 3],
    [0, 1.29, 0.72, 2, 1.53, 0.6, 1.77, 0.6, 1.77, 0.3, 2, 1.71, 0.18, 1.71, 0, 1.59, 0.06, 1, 1.29, 0.72, 3],
  ],
  tekster: [
    { x: -6.15, y: 2.58, vinkel: 0.942, linjer: ["G"] },
    { x: -3.93, y: 5.34, vinkel: 0.405, linjer: ["d"] },
    { x: -2.55, y: 6, vinkel: 0.227, linjer: ["k"] },
    { x: -1.11, y: 6.3, vinkel: 0, linjer: ["j"] },
    { x: -0.45, y: 6.42, vinkel: -0.124, linjer: ["e"] },
    { x: 1.11, y: 6.24, vinkel: -0.426, linjer: ["n"] },
    { x: 2.49, y: 5.58, vinkel: -0.51, linjer: ["t"] },
    { x: 3.81, y: 4.86, vinkel: -0.927, linjer: ["a"] },
    { x: 4.71, y: 3.9, vinkel: -1.012, linjer: ["v"] },
    { x: -5.07, y: 4.38, vinkel: 0.646, linjer: ["o"] },
    { x: -7.14, y: -4.44, vinkel: 0, linjer: ["Vest-Agder"] },
    { x: -7.71, y: -7.83, vinkel: 0, linjer: ["o-krets 2001"] },
  ],
  linjerMedÅr: (år) => [år ? `o-krets ${år}` : 'o-krets'],
}

export const GODKJENNINGSMERKER: readonly Godkjenningsmerke[] = [AGDER, VEST_AGDER]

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
