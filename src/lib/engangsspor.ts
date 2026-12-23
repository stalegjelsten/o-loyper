/**
 * Sporet i en engangsløype på eget kart (lib/engangsloype.ts), med tiden
 * synlig: farget etter farten som i avspillingen (rødt er tregt, grønt er
 * raskt), og et merke for hvert minutt. Løpere bremser ved postene, så de
 * røde bitene viser hvor postene trolig sto, også uten strekktider, og
 * minuttene gjør at en strekktid på papir kan finnes igjen på sporet.
 *
 * Modulen er ren.
 */
import { fartsbiter, fartsskala, medFart, tidsmerker, type Tidsmerke } from './avspilling.ts'
import type { Engangssporpunkt } from './engangsloype.ts'
import { haversineM } from './geo.ts'
import type { Tidspunkt } from './lopsspor.ts'

const MINUTT_MS = 60_000

/** Et minuttmerke på sporet, i kartets millimeter. */
export interface Minuttmerke extends Tidsmerke {
  /** Hele minutter fra starten. */
  minutt: number
}

export interface SporMedTid {
  /** Sporet i biter med farge etter farten, eller `null` når farten ikke kan regnes. */
  biter: { farge: string; punkter: { x: number; y: number }[] }[] | null
  minutter: Minuttmerke[]
}

/**
 * `løp` er når løperen startet og kom i mål (ms, med klokkeavviket lagt til),
 * når det er kjent. Minuttene telles fra starten, ellers fra der sporet
 * begynner, og fargeskalaen regnes av løpet, så oppvarmingen og ventingen før
 * start ikke gjør hele løpet grønt.
 */
export function sporMedTid(
  spor: readonly Engangssporpunkt[],
  tilMm: (lat: number, lon: number) => readonly [number, number],
  løp: { fra?: number; til?: number } = {},
): SporMedTid {
  if (spor.length < 2) return { biter: null, minutter: [] }
  let m = 0
  const punkter: Tidspunkt[] = medFart(
    spor.map(([lat, lon, t], i) => {
      const [x, y] = tilMm(lat, lon)
      if (i > 0) m += haversineM(spor[i - 1]![0], spor[i - 1]![1], lat, lon)
      return { x, y, t, m }
    }),
  )
  const { fra = -Infinity, til = Infinity } = løp
  const skala = fartsskala(punkter.filter((p) => p.t >= fra && p.t <= til)) ?? fartsskala(punkter)
  const først = punkter[0]!.t
  const sist = punkter[punkter.length - 1]!.t
  // En start utenfor sporet (feil klokkeavvik) sier ikke noe om minuttene.
  const anker = løp.fra !== undefined && løp.fra < sist && løp.fra > først - MINUTT_MS ? løp.fra : først
  return {
    biter: skala ? fartsbiter(punkter, skala) : null,
    minutter: tidsmerker(punkter, anker, Math.max(anker, først), sist, MINUTT_MS).map((k) => ({
      ...k,
      minutt: Math.round((k.t - anker) / MINUTT_MS),
    })),
  }
}

/**
 * Hvilke minutter som får tallet sitt i kartet, når merkene står på `p`
 * (skjermpiksler): hvert tiende først, så hvert femte, så resten, så lenge
 * det er minst `avstand` piksler til dem som alt har fått plass.
 */
export function synligeMinutter(p: readonly { x: number; y: number; minutt: number }[], avstand = 34): Set<number> {
  const rang = (n: number) => (n % 10 === 0 ? 0 : n % 5 === 0 ? 1 : 2)
  const valgt: { x: number; y: number; minutt: number }[] = []
  // Et rutenett med rutene `avstand`: bare naboene trenger å måles.
  const ruter = new Map<string, { x: number; y: number }[]>()
  const rute = (v: number) => Math.floor(v / avstand)
  for (const k of [...p].sort((a, b) => rang(a.minutt) - rang(b.minutt) || a.minutt - b.minutt)) {
    let ledig = true
    for (let i = -1; i <= 1 && ledig; i++) {
      for (let j = -1; j <= 1 && ledig; j++) {
        ledig = !ruter
          .get(`${rute(k.x) + i},${rute(k.y) + j}`)
          ?.some((v) => Math.hypot(v.x - k.x, v.y - k.y) < avstand)
      }
    }
    if (!ledig) continue
    valgt.push(k)
    const nøkkel = `${rute(k.x)},${rute(k.y)}`
    ruter.set(nøkkel, [...(ruter.get(nøkkel) ?? []), k])
  }
  return new Set(valgt.map((k) => k.minutt))
}
