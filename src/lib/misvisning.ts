/**
 * Misvisningen: hvor magnetisk nord peker, holdt mot hvor kartet står.
 *
 * Et o-kart er tegnet mot magnetisk nord slik den var da kartet ble laget,
 * og magnetisk nord flytter seg. I Sør-Norge går den østover med omtrent
 * 0,15–0,2° i året, så et kart fra 2005 kan ha nordlinjer som bommer med 2–3°
 * mot et kompass i dag — også et kart som ble dreid for misvisningen den
 * gangen. Kompasset som brukes er et vanlig kompass uten justering for
 * misvisning: nåla peker mot magnetisk nord på løpsdagen. Sonebalanseringen
 * gjelder bare hvordan nåla heller, ikke retningen.
 *
 * Hvor kartet står, leses av georefereringen (`kartnordGrader`): retningen
 * kartets «opp» har i terrenget, målt der løypene ligger. Den tar med
 * grivasjonen og meridiankonvergensen, og en dreining kartet har fått før.
 * Hvor magnetisk nord er på løpsdagen, regnes med World Magnetic Model 2025
 * (`magnetiskNord`), uten nett. Rettingen er forskjellen, og foreslås bare
 * når den er minst `MINSTE_RETTING_GRADER`.
 *
 * Rettingen gjelder bare utskriften: kartet og løypa dreies på arket, og
 * nordlinjene tegnes på nytt mot magnetisk nord på løpsdagen, parallelt med
 * kanten av arket (se `løypetegning` i trykk/loypePdf.ts). Kartfila endres
 * aldri.
 *
 * WMM er nøyaktig til omtrent en halv grad. Lokale avvik i berggrunnen er
 * ikke med.
 */
import { mmToWgs84 } from './geo'
import type { Georef, Punkt } from './types'
import type { Kartform } from './trykk/dreining'

/**
 * Den minste rettingen som foreslås, i grader. Under det er avviket ikke
 * større enn det et kompass og et kart uansett skiller.
 */
export const MINSTE_RETTING_GRADER = 2

/**
 * Avviket må være over dette før det varsles ved «Lag PDF». Mellom de to
 * grensene kan misvisningen rettes, men ingen blir mast på om det.
 */
export const VARSEL_OVER_GRADER = 4

/** Årene modellen gjelder for. */
export const WMM_FRA = 2025
export const WMM_TIL = 2030

/**
 * WMM2025 fra NOAA/NCEI og British Geological Survey (offentlig eiendom):
 * n, m, g, h (nT) og endringen i året, ġ og ḣ (nT/år), fra epoken 2025,0.
 */
const WMM2025: readonly (readonly [number, number, number, number, number, number])[] = [
  [1, 0, -29351.8, 0.0, 12.0, 0.0],
  [1, 1, -1410.8, 4545.4, 9.7, -21.5],
  [2, 0, -2556.6, 0.0, -11.6, 0.0],
  [2, 1, 2951.1, -3133.6, -5.2, -27.7],
  [2, 2, 1649.3, -815.1, -8.0, -12.1],
  [3, 0, 1361.0, 0.0, -1.3, 0.0],
  [3, 1, -2404.1, -56.6, -4.2, 4.0],
  [3, 2, 1243.8, 237.5, 0.4, -0.3],
  [3, 3, 453.6, -549.5, -15.6, -4.1],
  [4, 0, 895.0, 0.0, -1.6, 0.0],
  [4, 1, 799.5, 278.6, -2.4, -1.1],
  [4, 2, 55.7, -133.9, -6.0, 4.1],
  [4, 3, -281.1, 212.0, 5.6, 1.6],
  [4, 4, 12.1, -375.6, -7.0, -4.4],
  [5, 0, -233.2, 0.0, 0.6, 0.0],
  [5, 1, 368.9, 45.4, 1.4, -0.5],
  [5, 2, 187.2, 220.2, 0.0, 2.2],
  [5, 3, -138.7, -122.9, 0.6, 0.4],
  [5, 4, -142.0, 43.0, 2.2, 1.7],
  [5, 5, 20.9, 106.1, 0.9, 1.9],
  [6, 0, 64.4, 0.0, -0.2, 0.0],
  [6, 1, 63.8, -18.4, -0.4, 0.3],
  [6, 2, 76.9, 16.8, 0.9, -1.6],
  [6, 3, -115.7, 48.8, 1.2, -0.4],
  [6, 4, -40.9, -59.8, -0.9, 0.9],
  [6, 5, 14.9, 10.9, 0.3, 0.7],
  [6, 6, -60.7, 72.7, 0.9, 0.9],
  [7, 0, 79.5, 0.0, -0.0, 0.0],
  [7, 1, -77.0, -48.9, -0.1, 0.6],
  [7, 2, -8.8, -14.4, -0.1, 0.5],
  [7, 3, 59.3, -1.0, 0.5, -0.8],
  [7, 4, 15.8, 23.4, -0.1, 0.0],
  [7, 5, 2.5, -7.4, -0.8, -1.0],
  [7, 6, -11.1, -25.1, -0.8, 0.6],
  [7, 7, 14.2, -2.3, 0.8, -0.2],
  [8, 0, 23.2, 0.0, -0.1, 0.0],
  [8, 1, 10.8, 7.1, 0.2, -0.2],
  [8, 2, -17.5, -12.6, 0.0, 0.5],
  [8, 3, 2.0, 11.4, 0.5, -0.4],
  [8, 4, -21.7, -9.7, -0.1, 0.4],
  [8, 5, 16.9, 12.7, 0.3, -0.5],
  [8, 6, 15.0, 0.7, 0.2, -0.6],
  [8, 7, -16.8, -5.2, -0.0, 0.3],
  [8, 8, 0.9, 3.9, 0.2, 0.2],
  [9, 0, 4.6, 0.0, -0.0, 0.0],
  [9, 1, 7.8, -24.8, -0.1, -0.3],
  [9, 2, 3.0, 12.2, 0.1, 0.3],
  [9, 3, -0.2, 8.3, 0.3, -0.3],
  [9, 4, -2.5, -3.3, -0.3, 0.3],
  [9, 5, -13.1, -5.2, 0.0, 0.2],
  [9, 6, 2.4, 7.2, 0.3, -0.1],
  [9, 7, 8.6, -0.6, -0.1, -0.2],
  [9, 8, -8.7, 0.8, 0.1, 0.4],
  [9, 9, -12.9, 10.0, -0.1, 0.1],
  [10, 0, -1.3, 0.0, 0.1, 0.0],
  [10, 1, -6.4, 3.3, 0.0, 0.0],
  [10, 2, 0.2, 0.0, 0.1, -0.0],
  [10, 3, 2.0, 2.4, 0.1, -0.2],
  [10, 4, -1.0, 5.3, -0.0, 0.1],
  [10, 5, -0.6, -9.1, -0.3, -0.1],
  [10, 6, -0.9, 0.4, 0.0, 0.1],
  [10, 7, 1.5, -4.2, -0.1, 0.0],
  [10, 8, 0.9, -3.8, -0.1, -0.1],
  [10, 9, -2.7, 0.9, -0.0, 0.2],
  [10, 10, -3.9, -9.1, -0.0, -0.0],
  [11, 0, 2.9, 0.0, 0.0, 0.0],
  [11, 1, -1.5, 0.0, -0.0, -0.0],
  [11, 2, -2.5, 2.9, 0.0, 0.1],
  [11, 3, 2.4, -0.6, 0.0, -0.0],
  [11, 4, -0.6, 0.2, 0.0, 0.1],
  [11, 5, -0.1, 0.5, -0.1, -0.0],
  [11, 6, -0.6, -0.3, 0.0, -0.0],
  [11, 7, -0.1, -1.2, -0.0, 0.1],
  [11, 8, 1.1, -1.7, -0.1, -0.0],
  [11, 9, -1.0, -2.9, -0.1, 0.0],
  [11, 10, -0.2, -1.8, -0.1, 0.0],
  [11, 11, 2.6, -2.3, -0.1, 0.0],
  [12, 0, -2.0, 0.0, 0.0, 0.0],
  [12, 1, -0.2, -1.3, 0.0, -0.0],
  [12, 2, 0.3, 0.7, -0.0, 0.0],
  [12, 3, 1.2, 1.0, -0.0, -0.1],
  [12, 4, -1.3, -1.4, -0.0, 0.1],
  [12, 5, 0.6, -0.0, -0.0, -0.0],
  [12, 6, 0.6, 0.6, 0.1, -0.0],
  [12, 7, 0.5, -0.1, -0.0, -0.0],
  [12, 8, -0.1, 0.8, 0.0, 0.0],
  [12, 9, -0.4, 0.1, 0.0, -0.0],
  [12, 10, -0.2, -1.0, -0.1, -0.0],
  [12, 11, -1.3, 0.1, -0.0, 0.0],
  [12, 12, -0.7, 0.2, -0.1, -0.1],
]

const EPOKE = 2025.0
const GRAD = 12
/** WGS84-ellipsoiden. */
const A_KM = 6378.137
const FLATTRYKNING = 1 / 298.257223563
const E2 = FLATTRYKNING * (2 - FLATTRYKNING)
/** Modellens referanseradius. */
const RE_KM = 6371.2

const tom = () => Array.from({ length: GRAD + 1 }, () => new Array<number>(GRAD + 1).fill(0))
const G = tom()
const H = tom()
const DG = tom()
const DH = tom()
for (const [n, m, g, h, dg, dh] of WMM2025) {
  G[n]![m] = g
  H[n]![m] = h
  DG[n]![m] = dg
  DH[n]![m] = dh
}

/** De Schmidt-seminormerte Legendre-funksjonene P[n][m] av sin(φ′). */
function legendre(φ: number): number[][] {
  const μ = Math.sin(φ)
  const c = Math.cos(φ)
  const P = tom()
  P[0]![0] = 1
  for (let n = 1; n <= GRAD; n++) {
    P[n]![n] = n === 1 ? c : Math.sqrt((2 * n - 1) / (2 * n)) * c * P[n - 1]![n - 1]!
    for (let m = 0; m < n; m++) {
      const forrige = n - 2 >= m ? P[n - 2]![m]! : 0
      P[n]![m] =
        ((2 * n - 1) * μ * P[n - 1]![m]! - Math.sqrt((n - 1) * (n - 1) - m * m) * forrige) / Math.sqrt(n * n - m * m)
    }
  }
  return P
}

/**
 * Misvisningen etter WMM2025, i grader, positiv når magnetisk nord ligger øst
 * for geografisk nord. `år` er desimalår (2026,5 er midt i 2026), og
 * `høydeKm` er høyden over ellipsoiden.
 */
export function magnetiskNord(lat: number, lon: number, år: number, høydeKm = 0): number {
  const φ = (lat * Math.PI) / 180
  const λ = (lon * Math.PI) / 180
  // Fra geodetisk til geosentrisk bredde.
  const sin = Math.sin(φ)
  const Rn = A_KM / Math.sqrt(1 - E2 * sin * sin)
  const p = (Rn + høydeKm) * Math.cos(φ)
  const z = (Rn * (1 - E2) + høydeKm) * sin
  const r = Math.hypot(p, z)
  const φg = Math.asin(z / r)
  const dt = år - EPOKE

  // Den deriverte etter bredden regnes som en differanse; feilen er langt
  // under det som teller for en retning.
  const ε = 1e-6
  const P = legendre(φg)
  const Pp = legendre(φg + ε)
  const Pm = legendre(φg - ε)
  const cosφg = Math.max(1e-12, Math.cos(φg))
  let X = 0
  let Y = 0
  let Z = 0
  for (let n = 1; n <= GRAD; n++) {
    const ar = Math.pow(RE_KM / r, n + 2)
    for (let m = 0; m <= n; m++) {
      const g = G[n]![m]! + dt * DG[n]![m]!
      const h = H[n]![m]! + dt * DH[n]![m]!
      const cm = Math.cos(m * λ)
      const sm = Math.sin(m * λ)
      const dP = (Pp[n]![m]! - Pm[n]![m]!) / (2 * ε)
      X -= ar * (g * cm + h * sm) * dP
      Y += (ar * m * (g * sm - h * cm) * P[n]![m]!) / cosφg
      Z -= (n + 1) * ar * (g * cm + h * sm) * P[n]![m]!
    }
  }
  // Tilbake til geodetisk: bare nordkomponenten endres.
  const ψ = φg - φ
  const nord = X * Math.cos(ψ) - Z * Math.sin(ψ)
  return (Math.atan2(Y, nord) * 180) / Math.PI
}

/** Datoen som desimalår, regnet i UTC. `"2026-07-02"` er omtrent 2026,5. */
export function desimalår(dato: Date): number {
  const år = dato.getUTCFullYear()
  const start = Date.UTC(år, 0, 1)
  const slutt = Date.UTC(år + 1, 0, 1)
  return år + (dato.getTime() - start) / (slutt - start)
}

/** Løpsdatoen (`ÅÅÅÅ-MM-DD`) som dato, eller `null` når den ikke kan leses. */
export function lesLøpsdato(tekst: string | null | undefined): Date | null {
  const m = tekst ? /^(\d{4})-(\d{2})-(\d{2})/.exec(tekst) : null
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
  return Number.isNaN(d.getTime()) ? null : d
}

/**
 * Retningen kartets «opp» har i terrenget ved `punkt` (kartets millimeter),
 * i grader fra geografisk nord, positiv mot øst. Målt gjennom
 * georefereringen, så grivasjonen, meridiankonvergensen og en kalibrering
 * er med.
 */
export function kartnordGrader(georef: Georef, punkt: Punkt): number | null {
  const a = mmToWgs84(georef, punkt.x, punkt.y)
  const b = mmToWgs84(georef, punkt.x, punkt.y + 10)
  if (![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) return null
  // Over noen millimeter på kartet er ellipsoiden flat: øst og nord i meter,
  // med krumningsradiene der.
  const φ = (((a.lat + b.lat) / 2) * Math.PI) / 180
  const sin = Math.sin(φ)
  const w = Math.sqrt(1 - E2 * sin * sin)
  const N = A_KM / w
  const M = (A_KM * (1 - E2)) / (w * w * w)
  const x = (((b.lat - a.lat) * Math.PI) / 180) * M
  const y = (((b.lon - a.lon) * Math.PI) / 180) * N * Math.cos(φ)
  if (x === 0 && y === 0) return null
  return (Math.atan2(y, x) * 180) / Math.PI
}

/** Vinkelen til mellom −180 og 180 grader. */
const normert = (v: number) => ((((v + 180) % 360) + 360) % 360) - 180

export interface Misvisning {
  /** Retningen kartet står i, i grader øst for geografisk nord. */
  kartnord: number
  /** Magnetisk nord på løpsdagen, i grader øst for geografisk nord. */
  magnetisk: number
  /**
   * Hvor mye kartet må dreies mot klokka på arket, i grader, så arkets «opp»
   * peker mot magnetisk nord på løpsdagen. Positiv når magnetisk nord har gått
   * østover siden kartet ble tegnet.
   */
  retting: number
  /** Året magnetisk nord er regnet for. */
  år: number
  /** Om året ligger utenfor årene modellen gjelder for. */
  utenforModellen: boolean
}

/**
 * Misvisningen for et georeferert kart: hvor kartet står, hvor magnetisk nord
 * er på `dato`, og rettingen mellom dem. `null` uten georeferering.
 */
export function misvisningFor(georef: Georef | null | undefined, punkt: Punkt, dato: Date): Misvisning | null {
  if (!georef) return null
  const kartnord = kartnordGrader(georef, punkt)
  if (kartnord === null) return null
  const { lat, lon } = mmToWgs84(georef, punkt.x, punkt.y)
  const år = desimalår(dato)
  const magnetisk = magnetiskNord(lat, lon, år)
  if (!Number.isFinite(magnetisk)) return null
  return {
    kartnord,
    magnetisk,
    retting: normert(magnetisk - kartnord),
    år,
    utenforModellen: år < WMM_FRA || år > WMM_TIL,
  }
}

/** Om rettingen er stor nok til å foreslås. */
export function børRettes(m: Misvisning | null | undefined): m is Misvisning {
  return Boolean(m && Math.abs(m.retting) >= MINSTE_RETTING_GRADER)
}

/** Om misvisningen er så stor at det skal sies fra før kartet skrives ut. */
export function børVarsles(m: Misvisning | null | undefined): m is Misvisning {
  return Boolean(m && Math.abs(m.retting) > VARSEL_OVER_GRADER)
}

/** Grader med én desimal og komma, og retningen: «2,7° øst». */
export function graderTekst(v: number): string {
  const tall = Math.abs(v).toFixed(1).replace('.', ',')
  return Math.abs(v) < 0.05 ? '0,0°' : `${tall}° ${v > 0 ? 'øst' : 'vest'}`
}

/**
 * Kartformen med rettingen lagt til dreiningen, så plass-sjekken, arket i
 * kartet og tegningen dreier kartet like mye. Rettingen har desimaler, og
 * går derfor ikke gjennom `rensKartform`, som runder av.
 */
export function medRetting(form: Kartform | undefined, retting: number): Kartform | undefined {
  if (!retting) return form
  const grader = (form?.grader ?? 0) + retting
  return { ...(form ?? {}), grader }
}
