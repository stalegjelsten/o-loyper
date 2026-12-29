/**
 * Tiden i avspillingen: når hver løper går ut fra start, starten som justeres
 * for én løper, felles start fra hver post, og pausene som kortes ned.
 *
 * Alt gjøres ved å klippe og flytte sporene, så resten av avspillingen kan
 * regne som før: med felles start er tiden i sporet `punkter[0].t + t`.
 *
 * Modulen er ren. Regnestykkene følger kartarkivet utenfor appen (`timeline`
 * og `breaksIn` i `playback.js` der).
 */
import { utsnittMedEnder, type Avspillingsspor } from './avspilling'
import type { Tidspunkt } from './lopsspor'

// --- Starten ------------------------------------------------------------------

/**
 * Sporet med starten flyttet `ms` fram i sporet (tilbake når den er negativ),
 * slik brukeren har sagt i lista over løperne.
 *
 * - Med brikketider er strekktidene riktige, og det er klokka i GPS-en som går
 *   feil: alle tidene flyttes like mye.
 * - Er tidene tatt av sporet selv (klokka, eller regnet av en fil), er det bare
 *   starten som er feil. Den flyttes aldri forbi den neste posten.
 * - Uten tider ved postene klippes sporet til den nye starten.
 */
export function medJustertStart(s: Avspillingsspor, ms: number): Avspillingsspor {
  if (!ms || s.punkter.length === 0) return s
  const p = s.passeringer
  const start = p?.tider[0]
  if (!p || start === null || start === undefined) {
    const slutt = s.punkter[s.punkter.length - 1].t
    const punkter = utsnittMedEnder(s.punkter, Math.min(s.punkter[0].t + ms, slutt - 1000), slutt)
    return punkter.length > 1 ? { ...s, punkter } : s
  }
  if (p.kilde === 'brikke') {
    return {
      ...s,
      passeringer: {
        ...p,
        tider: p.tider.map((t) => (t === null ? null : t + ms)),
        ...(p.drag ? { drag: p.drag.map(([plass, gikk]) => [plass, gikk === null ? null : gikk + ms] as [number, number | null]) } : {}),
      },
    }
  }
  const neste = Math.min(...p.tider.slice(1).filter((t): t is number => t !== null))
  return {
    ...s,
    passeringer: { ...p, tider: [Math.min(start + ms, neste - 1000), ...p.tider.slice(1)] },
  }
}

/**
 * Sporene klippet til løpet, til felles start: fra løperen gikk ut fra
 * starten, til hen var i mål. Et spor kan begynne med oppvarmingen, og en fil
 * lastet opp på resultatsida har et minutt før starten, så det første punktet
 * er ikke starten. Uten tider er hele sporet med.
 */
export function fraStart(spor: readonly Avspillingsspor[]): Avspillingsspor[] {
  return spor.map((s) => {
    const tider = s.passeringer?.tider
    const fra = tider?.[0]
    if (!tider || fra === null || fra === undefined || s.punkter.length === 0) return s
    const slutt = s.punkter[s.punkter.length - 1].t
    // En start etter at sporet er slutt (klokka i GPS-en er feil), sier ingenting om det.
    if (fra >= slutt) return s
    const mål = tider[tider.length - 1]
    const punkter = utsnittMedEnder(s.punkter, fra, mål !== null && mål > fra ? mål : slutt)
    return punkter.length > 1 ? { ...s, punkter } : s
  })
}

// --- Felles start fra hver post -------------------------------------------------

/** Et sted alle samles: plassen i `passeringer.tider` for hver løper, i samme rekkefølge som løperne. */
type Samlingssted = number[]

/** Så få steder er det ikke noe å samles ved: starten, en post og målet. */
const MINST_STEDER = 3

const koderFor = (s: Avspillingsspor): string[] => ['', ...(s.passeringer?.koder ?? [])]

/** Tidene ved postene er kjent fra starten, og løperen tok dem i rekkefølgen i løypa. */
function iRekkefølge(s: Avspillingsspor): boolean {
  const tider = s.passeringer?.tider
  if (!tider || tider[0] === null || tider[0] === undefined || s.punkter.length < 2) return false
  let forrige = -Infinity
  for (const t of tider) {
    if (t === null) continue
    if (t <= forrige) return false
    forrige = t
  }
  return true
}

/**
 * Postene løperne har felles, i samme rekkefølge (lengste felles delrekke av
 * kodene). I en gaflet løype er det postene utenom greinene. Løperne som
 * har for lite felles med dem flest løp med, er ikke med.
 */
function samlingssteder(spor: readonly Avspillingsspor[]): { med: Avspillingsspor[]; steder: Samlingssted[] } {
  const grupper = new Map<string, Avspillingsspor[]>()
  for (const s of spor) {
    if (!iRekkefølge(s)) continue
    const nøkkel = koderFor(s).join('|')
    grupper.set(nøkkel, [...(grupper.get(nøkkel) ?? []), s])
  }
  const størst = [...grupper.values()].sort((a, b) => b.length - a.length)
  if (størst.length === 0) return { med: [], steder: [] }
  const med: Avspillingsspor[] = []
  let felles: { kode: string; plass: number[] }[] = koderFor(størst[0][0]).map((kode) => ({ kode, plass: [] }))
  for (const gruppe of størst) {
    const koder = koderFor(gruppe[0])
    const n = felles.length
    const m = koder.length
    const best = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        best[i][j] = felles[i].kode === koder[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1])
      }
    }
    if (best[0][0] < Math.max(MINST_STEDER, n / 2)) continue
    const nye: typeof felles = []
    for (let i = 0, j = 0; i < n && j < m; ) {
      if (felles[i].kode === koder[j]) {
        nye.push({ kode: koder[j], plass: [...felles[i].plass, ...gruppe.map(() => j)] })
        i++
        j++
      } else if (best[i + 1][j] >= best[i][j + 1]) i++
      else j++
    }
    felles = nye
    med.push(...gruppe)
  }
  return { med, steder: felles.map((f) => f.plass) }
}

/** Om løperne har poster felles å samles ved, så «Fra hver post» gir mening. */
export function kanSamles(spor: readonly Avspillingsspor[]): boolean {
  const { med, steder } = samlingssteder(spor)
  return med.length > 1 && steder.length >= MINST_STEDER
}

/** Når løperen kom til hvert sted og gikk videre, i sporets tid. */
interface Opphold {
  kom: number
  gikk: number
}

/**
 * Når løperen var ved stedene. Et sted hen mangler tid for, midt i løpet,
 * får en tid mellom naboene, fordelt som strekkene ellers løpes (`vanlig`).
 * Etter den siste kjente tiden er det `null`: løperen brøt, og står der.
 */
function oppholdene(s: Avspillingsspor, plass: readonly number[], vanlig: readonly number[]): (Opphold | null)[] {
  const p = s.passeringer!
  const ut: (Opphold | null)[] = plass.map((k) => {
    const t = p.tider[k]
    if (t === null || t === undefined) return null
    const gikk = p.drag?.find(([d]) => d === k)?.[1]
    return { kom: t, gikk: gikk && gikk > t ? gikk : t }
  })
  let siste = 0
  for (let i = 1; i < ut.length; i++) {
    const nå = ut[i]
    if (!nå) continue
    if (i - siste > 1) {
      const fra = ut[siste]!.gikk
      const vekt = vanlig.slice(siste, i)
      const sum = vekt.reduce((a, b) => a + b, 0)
      let brukt = 0
      for (let j = siste + 1; j < i; j++) {
        brukt += vekt[j - siste - 1]
        const t = fra + ((nå.kom - fra) * brukt) / sum
        ut[j] = { kom: t, gikk: t }
      }
    }
    siste = i
  }
  return ut
}

const midtverdi = (tall: readonly number[]): number => {
  const s = [...tall].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/**
 * Sporene med felles start fra hver post: alle løper et strekk, venter ved
 * posten på den siste, og tar fatt på det neste samtidig. Tidene i sporene er
 * da ms fra den felles starten, og `pauser` er når løperen ventet.
 *
 * `skjulte` er løperne som ikke tegnes: ingen venter på dem, og de står i lista
 * som ellers. Løpere uten tider, eller i en annen løype, er ikke med. `null` når
 * det ikke er noe å samles ved.
 */
export function samletVedPostene(
  spor: readonly Avspillingsspor[],
  skjulte: ReadonlySet<string> = new Set(),
): Avspillingsspor[] | null {
  const { med, steder } = samlingssteder(spor.filter((s) => !skjulte.has(s.id)))
  if (med.length < 2 || steder.length < MINST_STEDER) return null
  const n = steder.length - 1

  // Hvor lenge strekkene vanligvis varer, av dem som har begge tidene.
  const vanlig = Array.from({ length: n }, (_, i) => {
    const tider = med.flatMap((s, k) => {
      const a = s.passeringer!.tider[steder[i][k]]
      const b = s.passeringer!.tider[steder[i + 1][k]]
      return a !== null && a !== undefined && b !== null && b !== undefined ? [b - a] : []
    })
    return tider.length ? Math.max(1, midtverdi(tider)) : 60_000
  })
  const opphold = med.map((s, k) => oppholdene(s, steder.map((sted) => sted[k]), vanlig))

  // Når hvert strekk begynner i den felles tiden: når den siste er framme.
  const felles = [0]
  for (let i = 0; i < n; i++) {
    const lengst = Math.max(
      0,
      ...opphold.map((o) => (o[i] && o[i + 1] ? o[i + 1]!.kom - o[i]!.gikk : 0)),
    )
    felles.push(felles[i] + lengst)
  }

  const samlet = new Map<string, Avspillingsspor>()
  med.forEach((s, k) => {
    const o = opphold[k]
    const punkter: Tidspunkt[] = []
    const pauser: [number, number][] = []
    const tider = s.passeringer!.tider.map((): number | null => null)
    tider[steder[0][k]] = 0
    for (let i = 0; i < n; i++) {
      const [fra, til] = [o[i]?.gikk, o[i + 1]?.kom]
      if (fra === undefined || til === undefined) break
      const flytt = felles[i] - fra
      for (const p of utsnittMedEnder(s.punkter, fra, til)) {
        const t = p.t + flytt
        if (punkter.length === 0 || t > punkter[punkter.length - 1].t) punkter.push({ ...p, t })
      }
      // Postene på strekket, også dem i en grein bare hen løp, og den det slutter ved.
      for (let j = steder[i][k] + 1; j <= steder[i + 1][k]; j++) {
        const t = s.passeringer!.tider[j]
        if (t !== null && t !== undefined) tider[j] = t + flytt
      }
      const framme = til + flytt
      if (i + 1 < n && o[i + 2] && felles[i + 1] > framme) pauser.push([framme, felles[i + 1]])
    }
    if (punkter.length < 2) return
    const { drag: _drag, ...pass } = s.passeringer!
    samlet.set(s.id, { ...s, punkter, pauser, passeringer: { ...pass, tider } })
  })
  if (samlet.size < 2) return null
  const resten = new Map(fraStart(spor.filter((s) => skjulte.has(s.id))).map((s) => [s.id, s]))
  return spor.flatMap((s) => samlet.get(s.id) ?? resten.get(s.id) ?? [])
}

// --- Pausene -------------------------------------------------------------------

/** En kortere pause enn dette (ms) spilles som den er. */
const KORTESTE_PAUSE_MS = 8_000

/**
 * Tidene på tidslinja der ingen løper: pausene mellom dragene i en
 * intervalløype, og dagene mellom løperne når løpet har stått åpent lenge.
 * Klokka går fort gjennom dem (`Avspillingsklokke.settPauser`).
 */
export function fellespauser(spor: readonly Avspillingsspor[], felles: boolean): [number, number][] {
  const ute: [number, number][] = []
  for (const s of spor) {
    if (s.punkter.length < 2) continue
    const nullpunkt = felles ? s.punkter[0].t : 0
    let fra = s.punkter[0].t
    const slutt = s.punkter[s.punkter.length - 1].t
    for (const [plass, gikk] of s.passeringer?.drag ?? []) {
      const kom = s.passeringer!.tider[plass]
      if (kom === null || kom === undefined || gikk === null || kom <= fra || gikk <= kom || gikk >= slutt) continue
      ute.push([fra - nullpunkt, kom - nullpunkt])
      fra = gikk
    }
    ute.push([fra - nullpunkt, slutt - nullpunkt])
  }
  ute.sort((a, b) => a[0] - b[0])
  const pauser: [number, number][] = []
  let til = ute[0]?.[1] ?? 0
  for (const [a, b] of ute) {
    if (a - til >= KORTESTE_PAUSE_MS) pauser.push([til, a])
    til = Math.max(til, b)
  }
  return pauser
}

// --- Strekkene på tidslinja -----------------------------------------------------

/** Et strekk på tidslinja, i den felles tiden. */
export interface Tidslinjestrekk {
  i: number
  navn: string
  fra: number
  til: number
}

/**
 * Strekkene til én løper lagt ut på tidslinja, så den kan leses som løypa.
 * En post uten tid slår strekket før og etter sammen. Venter løperne på
 * hverandre ved postene (`pauser`), går strekket til den siste er framme.
 */
export function tidslinjestrekk(s: Avspillingsspor, felles: boolean): Tidslinjestrekk[] {
  const p = s.passeringer
  if (!p || s.punkter.length === 0 || !iRekkefølge(s)) return []
  const nullpunkt = felles ? s.punkter[0].t : 0
  const navn = ['Start', ...p.koder]
  const ut: Tidslinjestrekk[] = []
  let forrige = 0
  let fra = p.tider[0]!
  for (let i = 1; i < p.tider.length; i++) {
    const kom = p.tider[i]
    if (kom === null || kom === undefined) continue
    const til = s.pauser?.find(([a]) => Math.abs(a - kom) < 1)?.[1] ?? kom
    ut.push({ i: i - 1, navn: `${navn[forrige]} → ${navn[i]}`, fra: fra - nullpunkt, til: til - nullpunkt })
    forrige = i
    fra = til
  }
  return ut
}
