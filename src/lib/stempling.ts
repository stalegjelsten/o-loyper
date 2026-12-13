/**
 * Virtuelle stemplinger: tidene klokka ville gitt, regnet av et spor fra en
 * fil (GPX eller FIT fra Garmin Connect, Strava …).
 *
 * Reglene er de samme som på klokka (`klokke/source/Lop.mc`):
 * - Tida starter i det løperen forlater starttrekanten, regnet fra sist hen
 *   var innenfor radiusen.
 * - Bare den neste posten stemples, i rekkefølgen løypa har, når sporet er
 *   innenfor radiusen.
 * - Målet stemples når løperen kommer dit, også om poster mangler — men først
 *   etter å ha vært et stykke unna det.
 *
 * Klokka ser én posisjon i sekundet. En fil har ofte glisnere punkter, så
 * her regnes det på strekene mellom punktene, med tiden lagt ut langs
 * streken. Der klokka stempler i det den kommer innenfor radiusen, stemples
 * en post her der sporet er nærmest den mens det er innom sirkelen
 * (`nærmest`): det er der løperen tok posten. Målet stemples fortsatt i det
 * sporet kommer inn i sirkelen, siden løperen ofte blir stående rundt målet.
 *
 * Et spor som har vært gjennom starten flere ganger (oppvarming), starter ved
 * den siste utgangen før den første posten.
 *
 * I en poengløype (`Løpsløype.poeng`) stemples hver post første gang sporet
 * er innom den, i hvilken som helst rekkefølge, og starten er den siste
 * utgangen før sporet er innom en hvilken som helst post. Modulen er ren, og importeres av
 * serveren.
 */
import type { Løpsløype } from './klokkelop.ts'
import type { Passeringer } from './lopsspor.ts'
import type { Sporpunkt } from './sporfil.ts'

export interface Stempling {
  /** Start i sekunder siden 1970, som `Løpsresultat.start`. */
  start: number
  /** Tiden fra start til hver post etter starten, i sekunder; `null` mangler. */
  tider: (number | null)[]
  /** Fra og til (ms) for den delen av sporet som er løpet. */
  fra: number
  til: number
}

const JORDRADIUS = 6_371_000

/** Et lokalt plan i meter rundt et punkt: nært nok for en orienteringspost. */
function iMeter(lat0: number, lon0: number) {
  const kx = (Math.PI / 180) * JORDRADIUS * Math.cos((lat0 * Math.PI) / 180)
  const ky = (Math.PI / 180) * JORDRADIUS
  return (lat: number, lon: number): [number, number] => [(lon - lon0) * kx, (lat - lat0) * ky]
}

/**
 * Hvor langt ut på streken fra `a` til `b` (0–1) den først er innenfor
 * `radius` av posten, eller `null`.
 */
export function inn(a: Sporpunkt, b: Sporpunkt, post: { lat: number; lon: number }, radius: number): number | null {
  const m = iMeter(post.lat, post.lon)
  const [ax, ay] = m(a[0], a[1])
  const [bx, by] = m(b[0], b[1])
  const r2 = radius * radius
  if (ax * ax + ay * ay <= r2) return 0
  const dx = bx - ax
  const dy = by - ay
  const A = dx * dx + dy * dy
  if (A === 0) return null
  const B = 2 * (ax * dx + ay * dy)
  const C = ax * ax + ay * ay - r2
  const D = B * B - 4 * A * C
  if (D < 0) return null
  const s = (-B - Math.sqrt(D)) / (2 * A)
  return s >= 0 && s <= 1 ? s : null
}

/** Avstanden i meter fra et punkt til posten. */
function avstand(p: Sporpunkt, post: { lat: number; lon: number }): number {
  const [x, y] = iMeter(post.lat, post.lon)(p[0], p[1])
  return Math.hypot(x, y)
}

const tidPå = (a: Sporpunkt, b: Sporpunkt, s: number) => a[2] + (b[2] - a[2]) * s

/**
 * Stedet der sporet er nærmest posten i besøket som begynner `fra` (0–1) ut
 * på streken som slutter i punkt `i`, og varer til sporet går ut av sirkelen
 * igjen: streken (`i`, slutter i det punktet) og tiden.
 */
export function nærmest(
  punkter: readonly Sporpunkt[],
  i: number,
  fra: number,
  post: { lat: number; lon: number },
  radius: number,
): { i: number; ms: number } {
  const m = iMeter(post.lat, post.lon)
  let best = { i, ms: tidPå(punkter[i - 1], punkter[i], fra), d2: Infinity }
  for (let j = i; j < punkter.length; j++) {
    const a = punkter[j - 1]
    const b = punkter[j]
    const [ax, ay] = m(a[0], a[1])
    const [bx, by] = m(b[0], b[1])
    const dx = bx - ax
    const dy = by - ay
    const A = dx * dx + dy * dy
    const s0 = j === i ? fra : 0
    const s = A === 0 ? s0 : Math.min(1, Math.max(s0, -(ax * dx + ay * dy) / A))
    const x = ax + dx * s
    const y = ay + dy * s
    const d2 = x * x + y * y
    if (d2 < best.d2) best = { i: j, ms: tidPå(a, b, s), d2 }
    if (bx * bx + by * by > radius * radius) break
  }
  return { i: best.i, ms: best.ms }
}

/**
 * Tidene for et spor i en løype, eller `null` når sporet aldri er i
 * starttrekanten (en løype uten start starter med sporet). Punktene må stå i
 * tidsrekkefølge.
 */
export function stemple(
  løype: Pick<Løpsløype, 'poster' | 'poeng'>,
  radius: number,
  punkter: readonly Sporpunkt[],
): Stempling | null {
  if (punkter.length === 0) return null
  const startpost = løype.poster.find((p) => p[3] === 's')
  const poster = løype.poster.filter((p) => p[3] !== 's').map((p) => ({ lat: p[1], lon: p[2], art: p[3] }))
  const fri = Boolean(løype.poeng)

  // Starten: den siste utgangen fra starttrekanten før sporet når den første
  // posten (eller, uten poster, før det slutter).
  let startMs = punkter[0][2]
  let startIndeks = 0
  if (startpost) {
    const sp = { lat: startpost[1], lon: startpost[2] }
    const første = poster[0]
    let utgang: { ms: number; i: number } | null = null
    let inne = avstand(punkter[0], sp) <= radius
    for (let i = 1; i < punkter.length; i++) {
      const p = punkter[i]
      const erInne = avstand(p, sp) <= radius
      if (inne && !erInne) {
        // Ut av sirkelen mellom i-1 og i: siste øyeblikk innenfor er
        // punktet før, som på klokka.
        utgang = { ms: punkter[i - 1][2], i: i - 1 }
      }
      inne = erInne
      if (fri) {
        if (utgang && poster.some((q) => q.art !== 'm' && inn(punkter[i - 1], p, q, radius) !== null)) break
      } else if (utgang && første && første.art !== 'm' && inn(punkter[i - 1], p, første, radius) !== null) break
    }
    if (!utgang) return null
    startMs = utgang.ms
    startIndeks = utgang.i
  }

  if (fri) return stempleFritt(poster, radius, punkter, startMs, startIndeks)

  const tider: (number | null)[] = poster.map(() => null)
  const mi = poster.length - 1
  const harMål = mi >= 0 && poster[mi].art === 'm'
  const unna = Math.max(radius * 2, 50)
  let neste = 0
  let forlotMål = false
  let tilMs = punkter[punkter.length - 1][2]
  // Tiden for den siste stemplingen: den neste kan ikke komme før.
  let sistMs = startMs
  for (let i = startIndeks + 1; i < punkter.length && neste < poster.length; i++) {
    const a = punkter[i - 1]
    const b = punkter[i]
    const post = poster[neste]
    const s = inn(a, b, post, radius)
    if (s !== null) {
      let ms = tidPå(a, b, s)
      if (post.art !== 'm') {
        // Posten tas der sporet er nærmest den, og letingen etter den neste
        // går videre fra den streken.
        const n = nærmest(punkter, i, s, post, radius)
        ms = n.ms
        i = n.i
      }
      ms = Math.max(ms, sistMs)
      sistMs = ms
      tider[neste] = Math.round((ms - startMs) / 1000)
      neste++
      if (neste >= poster.length) tilMs = ms
      // Flere poster kan ligge på samme strek, når punktene er glisne.
      i--
      continue
    }
    if (harMål && mi > neste && tider.some((t) => t !== null)) {
      if (!forlotMål && avstand(b, poster[mi]) > unna) forlotMål = true
      if (forlotMål) {
        const sm = inn(a, b, poster[mi], radius)
        if (sm !== null) {
          const ms = Math.max(tidPå(a, b, sm), sistMs)
          tider[mi] = Math.round((ms - startMs) / 1000)
          neste = poster.length
          tilMs = ms
        }
      }
    }
  }
  return { start: Math.round(startMs / 1000), tider, fra: startMs, til: tilMs }
}

/**
 * Stemplingen i en poengløype: hver post første gang sporet er innom den,
 * der det er nærmest, og målet som i en vanlig løype — når minst én post er
 * tatt og sporet har vært et stykke unna. Etter målet stemples ingenting.
 */
function stempleFritt(
  poster: { lat: number; lon: number; art: string }[],
  radius: number,
  punkter: readonly Sporpunkt[],
  startMs: number,
  startIndeks: number,
): Stempling {
  const tider: (number | null)[] = poster.map(() => null)
  const mi = poster.length - 1
  const harMål = mi >= 0 && poster[mi].art === 'm'
  const unna = Math.max(radius * 2, 50)
  let forlotMål = false
  let tilMs = punkter[punkter.length - 1][2]
  let sistMs = startMs
  let tatt = false
  for (let i = startIndeks + 1; i < punkter.length; i++) {
    const a = punkter[i - 1]
    const b = punkter[i]
    // Den første posten streken kommer inn i (ved glisne punkter kan det være flere).
    let k = -1
    let s = Infinity
    for (let q = 0; q < poster.length; q++) {
      if (poster[q].art === 'm' || tider[q] !== null) continue
      const sq = inn(a, b, poster[q], radius)
      if (sq !== null && sq < s) {
        k = q
        s = sq
      }
    }
    if (k >= 0) {
      const n = nærmest(punkter, i, s, poster[k], radius)
      const ms = Math.max(n.ms, sistMs)
      sistMs = ms
      tider[k] = Math.round((ms - startMs) / 1000)
      tatt = true
      // Videre fra streken der posten ble tatt: flere poster kan ligge nær.
      i = Math.max(i, n.i) - 1
      continue
    }
    if (harMål && tatt) {
      if (!forlotMål && avstand(b, poster[mi]) > unna) forlotMål = true
      if (forlotMål) {
        const sm = inn(a, b, poster[mi], radius)
        if (sm !== null) {
          const ms = Math.max(tidPå(a, b, sm), sistMs)
          tider[mi] = Math.round((ms - startMs) / 1000)
          tilMs = ms
          break
        }
      }
    }
  }
  return { start: Math.round(startMs / 1000), tider, fra: startMs, til: tilMs }
}

/**
 * Passeringene for et spor uten tider (lastet opp i «Loggspor»), regnet av
 * løypene i løypefila: sporet stemples mot hver løype, og løypa der det
 * kommer innom flest av postene, vinner. Sporet må ha vært i starten og
 * innom minst halvparten av postene i løypa, ellers er det ikke løpt der.
 * Ved likt antall vinner løypa med færrest poster, den som passer best.
 */
export function finnPasseringer(
  løyper: readonly Løpsløype[],
  radius: number,
  punkter: readonly Sporpunkt[],
): Passeringer | null {
  let best: { løype: Løpsløype; stempling: Stempling; treff: number } | null = null
  for (const løype of løyper) {
    const poster = løype.poster.filter((p) => p[3] !== 's')
    if (poster.length === 0) continue
    const stempling = stemple(løype, radius, punkter)
    if (!stempling) continue
    const treff = stempling.tider.filter((t) => t !== null).length
    if (treff * 2 < poster.length) continue
    if (
      !best ||
      treff > best.treff ||
      (treff === best.treff && poster.length < best.stempling.tider.length)
    ) {
      best = { løype, stempling, treff }
    }
  }
  if (!best) return null
  const { løype, stempling } = best
  const koder = løype.poster.filter((p) => p[3] !== 's').map((p) => (p[3] === 'm' ? 'Mål' : p[0]))
  return {
    løype: løype.id,
    løypenavn: løype.navn,
    koder,
    tider: [stempling.fra, ...stempling.tider.map((t) => (t === null ? null : stempling.fra + t * 1000))],
  }
}

/**
 * Lengre unna posten enn dette (meter) ved klokkas stempling, og det var
 * en stempling for hånd eller GPS-en drev: da står klokkas tid.
 */
const MAKS_AVVIK_M = 60

/**
 * Passeringene klokka stemplet, flyttet dit sporet var nærmest posten.
 * Klokka stempler i det den kommer innenfor radiusen; her flyttes hver post
 * fram til der sporet er nærmest den i det samme besøket (`nærmest`), som
 * for spor fra fil. Starten og målet står, og brikketider (`kilde:
 * 'brikke'`) røres ikke. Ingen tid flyttes forbi den neste stemplingen.
 * Klokkas egne tider i resultatene endres ikke: dette er til avspillingen
 * og strekktidene klokka får etter løpet (`lib/klokkestrekk.ts`).
 * `låste` er postene (plassen etter starten) som står som de er: stemplet
 * for hånd, der løperen selv sa når hen var ved posten.
 */
export function medNærmestePasseringer(
  p: Passeringer,
  løype: Pick<Løpsløype, 'poster'>,
  punkter: readonly Sporpunkt[],
  radius: number,
  låste: ReadonlySet<number> = new Set(),
): Passeringer {
  if (p.kilde === 'brikke' || punkter.length < 2) return p
  const poster = løype.poster.filter((x) => x[3] !== 's')
  if (poster.length !== p.koder.length || p.tider.length !== poster.length + 1) return p
  const tider = [...p.tider]
  let forrige = tider[0] ?? -Infinity
  let endret = false
  // Postene i den rekkefølgen de ble tatt: i en poengløype er det ikke
  // rekkefølgen i løypa. Et nytt tidspunkt holdes mellom naboene i tid.
  const rekke = poster
    .map((_, k) => k)
    .filter((k) => p.tider[k + 1] !== null && p.tider[k + 1] !== undefined)
    .sort((x, y) => (p.tider[x + 1] as number) - (p.tider[y + 1] as number) || x - y)
  for (let r = 0; r < rekke.length; r++) {
    const k = rekke[r]
    const t = tider[k + 1]
    if (t === null || t === undefined) continue
    const post = poster[k]
    const neste = r + 1 < rekke.length ? (p.tider[rekke[r + 1] + 1] as number) : Infinity
    // Streken sporet var på da klokka stemplet.
    let lo = 0
    let hi = punkter.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (punkter[mid][2] < t) lo = mid + 1
      else hi = mid
    }
    const i = Math.max(1, lo)
    if (post[3] === 'm' || låste.has(k) || lo >= punkter.length || (lo === 0 && punkter[0][2] > t)) {
      forrige = t
      continue
    }
    const a = punkter[i - 1]
    const b = punkter[i]
    const s = b[2] > a[2] ? Math.min(1, Math.max(0, (t - a[2]) / (b[2] - a[2]))) : 1
    const der: Sporpunkt = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, t]
    const mål = { lat: post[1], lon: post[2] }
    const d = avstand(der, mål)
    if (d > MAKS_AVVIK_M) {
      forrige = t
      continue
    }
    const n = nærmest(punkter, i, s, mål, Math.max(radius, d + 1))
    const ms = Math.round(Math.min(Math.max(n.ms, forrige, t), neste))
    if (ms !== t) endret = true
    tider[k + 1] = ms
    forrige = ms
  }
  return endret ? { ...p, tider } : p
}
