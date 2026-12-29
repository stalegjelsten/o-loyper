/**
 * Om en opplastet fil er det samme løpet som et spor klokkeappen alt har sendt.
 *
 * Fila fra Garmin Connect har pulsen, som et løp fra før klokka sendte den,
 * mangler. Resultatsida kjenner da igjen løpet og spør om pulsen skal legges til
 * det, framfor å lage en rad til. Den spør alltid: to som løper sammen, har
 * nesten like spor, og pulsen til den ene skal ikke havne på den andre.
 *
 * Modulen er ren, og importeres av serveren.
 */
import { meterMellom } from './dragpause.ts'
import { sistFør } from './lopsspor.ts'
import type { Sporpunkt } from './sporfil.ts'

/** Så langt fra hverandre kan sporene være på samme tid: to klokker på samme arm. */
const NÆR_M = 30
/** Så stor del av punktene fra klokka må ha fila ved seg. */
const MINSTE_ANDEL = 0.8
/** Fila kan ha glisne punkter («smart opptak»), men et hull er ikke noe spor. */
const STØRSTE_HULL_MS = 60_000
/** Under dette er sporet fra klokka for kort til å kjenne igjen. */
const MINSTE_VARIGHET_MS = 60_000
const MAKS_PRØVER = 200

/**
 * Avstanden (m, midtverdien) mellom sporet fra klokka og fila på samme tid, når
 * det er det samme løpet, ellers `null`. Begge er i tidsrekkefølge.
 */
export function avstandISammeLøp(klokke: readonly Sporpunkt[], fil: readonly Sporpunkt[]): number | null {
  if (klokke.length < 2 || klokke[klokke.length - 1][2] - klokke[0][2] < MINSTE_VARIGHET_MS) return null
  const filtider = fil.map(([, , t]) => ({ t }))
  const antall = Math.min(MAKS_PRØVER, klokke.length)
  const avstander: number[] = []
  for (let i = 0; i < antall; i++) {
    const [lat, lon, t] = klokke[Math.round((i * (klokke.length - 1)) / (antall - 1))]
    const j = sistFør(filtider, t)
    if (j < 0) continue
    const a = fil[j]
    const b = fil[j + 1] ?? a
    if (b === a ? t !== a[2] : b[2] - a[2] > STØRSTE_HULL_MS) continue
    const andel = b === a ? 0 : (t - a[2]) / (b[2] - a[2])
    const fila = { lat: a[0] + (b[0] - a[0]) * andel, lon: a[1] + (b[1] - a[1]) * andel }
    avstander.push(meterMellom({ lat, lon }, fila))
  }
  if (avstander.filter((d) => d <= NÆR_M).length < antall * MINSTE_ANDEL) return null
  avstander.sort((x, y) => x - y)
  return avstander[Math.floor(avstander.length / 2)]
}
