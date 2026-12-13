/**
 * Klubbens logoer på denne enheten: lista serveren ga sist, husket så den er
 * der uten dekning, som klubbens fargeoppsett (`lib/klubbensFarger.ts`).
 * Bildene er for store til localStorage, så lista ligger i `meta`-lageret i
 * IndexedDB, som logobanken. Hentes med tjenesteoppsettet i App, og settes på
 * nytt av svaret når logoene endres. Se `lib/klubblogoer.ts`.
 */
import { useSyncExternalStore } from 'react'
import { getMeta, setMeta } from './db'
import { type Klubblogoliste, lesKlubblogoliste } from './klubblogoer'

const NØKKEL = 'klubblogoer'
const TOM: Klubblogoliste = { logoer: [], kanStyre: false }
const lyttere = new Set<() => void>()

let verdi: Klubblogoliste = TOM
let lest = false

function varsle() {
  for (const lytter of lyttere) lytter()
}

/** Leser lista fra lageret første gang noen spør. */
function lesLageret() {
  if (lest) return
  lest = true
  void getMeta<{ logoer?: unknown; kanStyre?: unknown }>(NØKKEL)
    .then((data) => {
      const logoer = lesKlubblogoliste(data?.logoer)
      // Svaret fra serveren kan ha kommet først.
      if (!logoer || verdi !== TOM) return
      verdi = { logoer, kanStyre: data?.kanStyre === true }
      varsle()
    })
    .catch(() => undefined)
}

/** Lista serveren ga sist. Tom uten. */
export function klubbensLogoer(): Klubblogoliste {
  return verdi
}

/** Setter lista serveren ga, og husker den på enheten. */
export function settKlubbensLogoer(ny: Klubblogoliste): void {
  lest = true
  if (JSON.stringify(verdi) === JSON.stringify(ny)) return
  verdi = ny
  void setMeta(NØKKEL, ny).catch(() => undefined)
  varsle()
}

export function useKlubbensLogoer(): Klubblogoliste {
  lesLageret()
  return useSyncExternalStore(
    (lytter) => {
      lyttere.add(lytter)
      return () => lyttere.delete(lytter)
    },
    klubbensLogoer,
    klubbensLogoer,
  )
}
