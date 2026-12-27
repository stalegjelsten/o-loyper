/**
 * Virtuelle stemplinger: tidene klokka ville gitt, regnet av et spor fra en
 * fil (GPX eller FIT fra Garmin Connect, Strava …).
 *
 * Reglene er de samme som på klokka (`klokke/source/Lop.mc`):
 * - Tida starter i det løperen forlater starttrekanten, regnet fra sist hen
 *   var innenfor radiusen.
 * - Postene stemples i rekkefølgen løypa har, når sporet er innenfor radiusen.
 * - Målet stemples når løperen kommer dit, også om poster mangler — men først
 *   etter å ha vært et stykke unna det.
 *
 * Klokka ser bare den neste posten, og blir stående og vente på en post GPS-en
 * bommet på. Her er hele sporet kjent, så en post som mangler, koster bare seg
 * selv (`finnKjede`), og en post sporet gikk like utenfor sirkelen til
 * (`SLINGRING_M`), er med og merkes. Det samme brukes til å finne igjen postene
 * klokka ikke stemplet (`finnManglende`).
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
import { type Avgang, dragpasseringer, iRekkefølge, type Løpspost, type Løpsløype, type Løpsresultat, type Sporfunn } from './klokkelop.ts'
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
  /**
   * Indekser i `tider` der sporet ikke var innenfor radiusen, men så nær
   * (`SLINGRING_M`) at posten likevel regnes som tatt.
   */
  utenfor: number[]
  /** Når løperen gikk fra posten hvert nytt drag begynner ved, se `Løpsresultat.avgang`. */
  avgang?: Avgang[]
}

/**
 * Så langt utenfor radiusen (meter) en post kan finnes igjen i sporet. GPS-en
 * på ei klokke bommer gjerne 5–15 meter i skog.
 */
export const SLINGRING_M = 15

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
): { i: number; ms: number; d: number } {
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
  return { i: best.i, ms: best.ms, d: Math.sqrt(best.d2) }
}

/** Så mye (meter) lenger unna posten enn det nærmeste kan løperen være når hen er kommet fram. */
const FRAMME_M = 5

/**
 * Når løperen kom til en post hen ble stående ved, som der et drag slutter:
 * første gang i besøket sporet er nesten så nær posten som det kommer. Der
 * sporet er nærmest (`nærmest`), kan være hvor som helst i pausen, siden
 * GPS-en driver mens løperen står. Avstanden er den nærmeste, som der.
 */
export function kommet(
  punkter: readonly Sporpunkt[],
  i: number,
  fra: number,
  post: { lat: number; lon: number },
  radius: number,
): { i: number; ms: number; d: number } {
  const best = nærmest(punkter, i, fra, post, radius)
  const m = iMeter(post.lat, post.lon)
  const grense = best.d + FRAMME_M
  for (let j = i; j < best.i; j++) {
    const a = punkter[j - 1]
    const b = punkter[j]
    const [ax, ay] = m(a[0], a[1])
    const [bx, by] = m(b[0], b[1])
    const dx = bx - ax
    const dy = by - ay
    const A = dx * dx + dy * dy
    const C = ax * ax + ay * ay - grense * grense
    const s0 = j === i ? fra : 0
    // Første sted på streken innenfor grensen, tidligst `s0`.
    if (C <= 0 && s0 === 0) return { i: j, ms: a[2], d: best.d }
    const B = 2 * (ax * dx + ay * dy)
    const D = B * B - 4 * A * C
    if (A === 0 || D < 0) continue
    const inn = Math.max(s0, (-B - Math.sqrt(D)) / (2 * A))
    if (inn <= Math.min(1, (-B + Math.sqrt(D)) / (2 * A))) return { i: j, ms: tidPå(a, b, inn), d: best.d }
  }
  return best
}

// --- Postene i rekkefølge, der noen kan mangle ---------------------------------

/** Én gang sporet er innom sirkelen rundt en post. */
interface Besøk {
  /** Streken det begynner på (slutter i punkt `i`), og hvor langt ut på den (0–1). */
  i: number
  s: number
  /** Fra og til (ms). */
  inn: number
  ut: number
}

/** Alle gangene sporet er innenfor `radius` av posten, i tidsrekkefølge. */
function besøkVed(punkter: readonly Sporpunkt[], post: { lat: number; lon: number }, radius: number): Besøk[] {
  const m = iMeter(post.lat, post.lon)
  const r2 = radius * radius
  // Grensene i grader: de fleste strekene i et spor er langt unna.
  const dLat = radius / ((Math.PI / 180) * JORDRADIUS)
  const dLon = dLat / Math.cos((post.lat * Math.PI) / 180)
  const ut: Besøk[] = []
  let åpent = false
  for (let i = 1; i < punkter.length; i++) {
    const a = punkter[i - 1]
    const b = punkter[i]
    if (
      (a[0] > post.lat + dLat && b[0] > post.lat + dLat) ||
      (a[0] < post.lat - dLat && b[0] < post.lat - dLat) ||
      (a[1] > post.lon + dLon && b[1] > post.lon + dLon) ||
      (a[1] < post.lon - dLon && b[1] < post.lon - dLon)
    ) {
      åpent = false
      continue
    }
    const [ax, ay] = m(a[0], a[1])
    const [bx, by] = m(b[0], b[1])
    const dx = bx - ax
    const dy = by - ay
    const A = dx * dx + dy * dy
    const C = ax * ax + ay * ay - r2
    const bInne = bx * bx + by * by <= r2
    let s1 = 0
    let s2 = 1
    if (A === 0) {
      if (C > 0) {
        åpent = false
        continue
      }
    } else {
      const B = 2 * (ax * dx + ay * dy)
      const D = B * B - 4 * A * C
      const rot = Math.sqrt(Math.max(0, D))
      if (C > 0) s1 = (-B - rot) / (2 * A)
      if (!bInne) s2 = (-B + rot) / (2 * A)
      if ((C > 0 && (D < 0 || s1 < 0 || s1 > 1)) || s2 < 0) {
        åpent = false
        continue
      }
    }
    const til = tidPå(a, b, Math.min(1, s2))
    if (åpent && C <= 0) ut[ut.length - 1].ut = til
    else ut.push({ i, s: s1, inn: tidPå(a, b, s1), ut: til })
    åpent = bInne
  }
  return ut
}

/** Posten i sporet, med besøkene innenfor radiusen og innenfor slingringen. */
interface Postbesøk {
  lat: number
  lon: number
  radius: number
  /** Et drag slutter her, og løperen blir stående: tiden er da hen kom (`kommet`). */
  stopp: boolean
  innenfor: Besøk[]
  nær: Besøk[]
}

function postbesøk(punkter: readonly Sporpunkt[], post: Løpspost, radius: number, stopp = false): Postbesøk {
  const sted = { lat: post[1], lon: post[2] }
  return {
    ...sted,
    radius,
    stopp,
    innenfor: besøkVed(punkter, sted, radius),
    nær: besøkVed(punkter, sted, radius + SLINGRING_M),
  }
}

/** Der sporet er nærmest posten i besøket, tidligst ved `t`; eller da løperen kom, der et drag slutter. */
function nærmestFra(
  punkter: readonly Sporpunkt[],
  b: Besøk,
  t: number,
  post: Postbesøk,
  radius: number,
): { ms: number; d: number } {
  let { i, s } = b
  if (t > b.inn) {
    while (i < punkter.length - 1 && punkter[i][2] < t) i++
    const fra = punkter[i - 1][2]
    const til = punkter[i][2]
    s = til > fra ? Math.min(1, Math.max(0, (t - fra) / (til - fra))) : 0
  }
  return (post.stopp ? kommet : nærmest)(punkter, i, s, post, radius)
}

/** En vei gjennom løypa så langt: når løperen var der, og hva som mangler. */
interface Vei {
  tid: number
  /** `MANGLER` for hver post som mangler, litt mer jo tidligere den står, og 1 for hver utenfor radiusen. */
  pris: number
  /** Den siste posten som er tatt, og de før den. */
  sist: { k: number; ms: number; utenfor: boolean; før: Vei['sist'] } | null
}

const MANGLER = 100_000

/** Så lenge (ms) etter en post et nytt besøk på samme sted må begynne, for å telle som en ny gang. */
const NY_GANG_MS = 10_000

/**
 * Når løperen var ved hver av postene, i rekkefølge fra `fra` til `til`: så
 * mange poster som mulig, helst innenfor radiusen, og hver så tidlig som
 * mulig. `låst` er tidene som står fast (klokka stemplet dem). Med alle postene
 * tatt er det det samme som å lete etter dem én for én.
 *
 * For hver post tas veiene videre både med og uten den. En vei som er kommet
 * senere fram uten å mangle færre, kan aldri bli bedre, så det er få å holde
 * styr på.
 */
function finnKjede(
  punkter: readonly Sporpunkt[],
  poster: readonly Postbesøk[],
  fra: number,
  til: number,
  låst: readonly (number | null)[],
): { tider: (number | null)[]; utenfor: number[] } {
  let veier: Vei[] = [{ tid: fra, pris: 0, sist: null }]
  poster.forEach((post, k) => {
    const fast = låst[k] ?? null
    const neste: Vei[] = []
    for (const v of veier) {
      if (fast !== null) {
        neste.push({ tid: Math.max(v.tid, fast), pris: v.pris, sist: { k, ms: fast, utenfor: false, før: v.sist } })
        continue
      }
      // Tok løperen to poster i omvendt rekkefølge, er det den siste i løypa
      // som mangler: den første var det klokka ventet på.
      neste.push({ ...v, pris: v.pris + MANGLER + poster.length - k })
      const forrige = v.sist ? poster[v.sist.k] : null
      const sammeSted = forrige !== null && forrige.lat === post.lat && forrige.lon === post.lon
      const ta = (besøk: Besøk[], radius: number) => {
        const b = besøk.find((x) => (sammeSted ? x.inn > v.tid + NY_GANG_MS : x.ut >= v.tid))
        if (!b) return
        const { ms, d } = nærmestFra(punkter, b, v.tid, post, radius)
        const tid = Math.max(ms, v.tid)
        const grense = nesteFaste(låst, k) ?? til
        if (tid > grense) return
        const utenfor = d > post.radius
        neste.push({ tid, pris: v.pris + (utenfor ? 1 : 0), sist: { k, ms: tid, utenfor, før: v.sist } })
      }
      ta(post.innenfor, post.radius)
      ta(post.nær, post.radius + SLINGRING_M)
    }
    neste.sort((a, b) => a.tid - b.tid || a.pris - b.pris)
    veier = []
    for (const v of neste) if (veier.length === 0 || v.pris < veier[veier.length - 1].pris) veier.push(v)
  })
  const tider: (number | null)[] = poster.map(() => null)
  const utenfor: number[] = []
  // Den billigste står sist: hver vei videre er senere, men mangler mindre.
  for (let p = veier[veier.length - 1].sist; p; p = p.før) {
    tider[p.k] = p.ms
    if (p.utenfor) utenfor.unshift(p.k)
  }
  return { tider, utenfor }
}

function nesteFaste(låst: readonly (number | null)[], k: number): number | null {
  for (let i = k + 1; i < låst.length; i++) if (låst[i] !== null) return låst[i]
  return null
}

/**
 * Tidspunktene (ms) for postene etter starten, i en løype i rekkefølge, med
 * målet: postene med `finnKjede`, og målet når løperen kommer dit. Løpet er
 * over første gang løperen er i mål etter å ha tatt en post og vært et stykke
 * unna, som på klokka; postene sporet går forbi etterpå, teller ikke.
 */
function finnTider(
  punkter: readonly Sporpunkt[],
  poster: readonly Løpspost[],
  besøk: readonly Postbesøk[],
  radius: number,
  fra: number,
  låst: readonly (number | null)[],
): { tider: (number | null)[]; utenfor: number[] } {
  const mi = poster.length - 1
  if (mi < 0 || poster[mi][3] !== 'm') return finnKjede(punkter, besøk, fra, Infinity, låst)
  const vanlige = besøk.slice(0, mi)
  const låste = låst.slice(0, mi)
  const fastMål = låst[mi] ?? null
  if (fastMål !== null) {
    const k = finnKjede(punkter, vanlige, fra, fastMål, låste)
    return { tider: [...k.tider, fastMål], utenfor: k.utenfor }
  }
  const mål = besøk[mi]
  let kjede = finnKjede(punkter, vanlige, fra, Infinity, låste)
  const første = kjede.tider.find((t) => t !== null) ?? null
  // Ingen poster tatt: målet stemples bare når løypa ikke har andre.
  if (første === null && mi > 0) return { tider: [...kjede.tider, null], utenfor: [] }
  const unna = Math.max(radius * 2, 50)
  const forlot = punkter.find((p) => p[2] > (første ?? fra) && avstand(p, mål) > unna)?.[2] ?? null
  const iMål = forlot === null ? undefined : mål.innenfor.find((b) => b.inn >= forlot)
  if (iMål && kjede.tider.some((t) => t !== null && t > iMål.inn)) {
    kjede = finnKjede(punkter, vanlige, fra, iMål.inn, låste)
  }
  const siste = kjede.tider.reduce<number>((maks, t) => (t !== null && t > maks ? t : maks), fra)
  const alle = kjede.tider.every((t) => t !== null)
  if (alle || iMål) {
    const b = alle ? mål.innenfor.find((x) => x.ut >= siste) : iMål
    if (b) return { tider: [...kjede.tider, Math.max(b.inn, siste)], utenfor: kjede.utenfor }
  }
  // Aldri innenfor sirkelen, men like ved: der sporet var nærmest.
  const nær = mål.nær.find((b) => b.ut >= Math.max(siste, alle ? 0 : (forlot ?? Infinity)))
  if (!nær) return { tider: [...kjede.tider, null], utenfor: kjede.utenfor }
  const ms = Math.max(nærmestFra(punkter, nær, siste, mål, radius + SLINGRING_M).ms, siste)
  return { tider: [...kjede.tider, ms], utenfor: [...kjede.utenfor, mi] }
}

/** Hver gang sporet går ut av starttrekanten: siste øyeblikk innenfor, som på klokka. */
function utganger(punkter: readonly Sporpunkt[], start: Løpspost, radius: number): { ms: number; i: number }[] {
  const sted = { lat: start[1], lon: start[2] }
  const ut: { ms: number; i: number }[] = []
  let inne = avstand(punkter[0], sted) <= radius
  for (let i = 1; i < punkter.length; i++) {
    const erInne = avstand(punkter[i], sted) <= radius
    if (inne && !erInne) ut.push({ ms: punkter[i - 1][2], i: i - 1 })
    inne = erInne
  }
  return ut
}

/**
 * Tidene for et spor i en løype, eller `null` når sporet aldri er i
 * starttrekanten (en løype uten start starter med sporet). Punktene må stå i
 * tidsrekkefølge.
 */
export function stemple(
  løype: Pick<Løpsløype, 'poster' | 'poeng' | 'drag'>,
  radius: number,
  punkter: readonly Sporpunkt[],
): Stempling | null {
  if (punkter.length === 0) return null
  const startpost = løype.poster.find((p) => p[3] === 's')
  const poster = løype.poster.filter((p) => p[3] !== 's')

  // Starten: den siste utgangen fra starttrekanten før den første posten som
  // tas (eller, uten poster, før sporet slutter).
  const ut = startpost ? utganger(punkter, startpost, radius) : [{ ms: punkter[0][2], i: 0 }]
  if (ut.length === 0) return null
  const sisteFør = (ms: number) => ut.reduce((a, b) => (b.ms <= ms ? b : a), ut[0])

  if (løype.poeng) {
    const steder = poster.map((p) => ({ lat: p[1], lon: p[2], art: p[3] }))
    let første = Infinity
    for (const p of steder) {
      if (p.art === 'm') continue
      const b = besøkVed(punkter, p, radius).find((x) => x.ut >= ut[0].ms)
      if (b) første = Math.min(første, Math.max(b.inn, ut[0].ms))
    }
    const start = sisteFør(første)
    return stempleFritt(steder, radius, punkter, start.ms, start.i)
  }

  const besøk = poster.map((p, i) => postbesøk(punkter, p, radius, løype.drag?.includes(i)))
  const ingen = poster.map(() => null)
  let start = ut[0]
  let funnet = finnTider(punkter, poster, besøk, radius, start.ms, ingen)
  const senere = sisteFør(funnet.tider.find((t) => t !== null) ?? Infinity)
  if (senere !== start) {
    start = senere
    funnet = finnTider(punkter, poster, besøk, radius, start.ms, ingen)
  }
  const tider = funnet.tider.map((t) => (t === null ? null : Math.round((t - start.ms) / 1000)))
  const avgang = finnAvgang(løype, radius, punkter, start.ms, tider)
  return {
    start: Math.round(start.ms / 1000),
    tider,
    fra: start.ms,
    til: funnet.tider.at(-1) ?? punkter[punkter.length - 1][2],
    utenfor: funnet.utenfor,
    ...(avgang ? { avgang } : {}),
  }
}

/**
 * Når løperen gikk fra posten hvert nytt drag begynner ved, i sekunder fra
 * start: siste gang ut av sirkelen før den neste posten. Løperen kan ha jogget
 * litt rundt i pausen. `undefined` når løypa ikke har drag.
 */
function finnAvgang(
  løype: Pick<Løpsløype, 'poster' | 'drag'>,
  radius: number,
  punkter: readonly Sporpunkt[],
  startMs: number,
  tider: readonly (number | null)[],
): Avgang[] | undefined {
  if (!løype.drag?.length) return undefined
  const poster = løype.poster.filter((p) => p[3] !== 's')
  return løype.drag.flatMap((i): Avgang[] => {
    const t = tider[i]
    if (t === null || t === undefined || !poster[i]) return []
    const ved = startMs + t * 1000
    const neste = tider.slice(i + 1).find((x) => x !== null)
    const til = neste === undefined || neste === null ? Infinity : startMs + neste * 1000
    const post = postbesøk(punkter, poster[i], radius)
    const inne = (post.innenfor.length > 0 ? post.innenfor : post.nær).filter((b) => b.ut >= ved && b.inn < til)
    const sist = inne.at(-1)
    return sist ? [[i, Math.max(t, Math.round((Math.min(sist.ut, til) - startMs) / 1000))]] : []
  })
}

/**
 * Det sporet fra klokka sier om et resultat, utover det klokka stemplet:
 * postene som mangler (`finnManglende`), når hvert drag begynte (`finnAvgang`),
 * og, i en gaflet løype, om løperen løp en annen gafling enn den som ble
 * valgt på klokka. Det siste gjelder bare når poster mangler i den valgte og
 * alle er tatt i den andre. `varianter` er gaflingene i løypa.
 */
export function lesSporet(
  løype: Løpsløype,
  varianter: readonly Løpsløype[],
  radius: number,
  punkter: readonly Sporpunkt[],
  r: Pick<Løpsresultat, 'start' | 'tider' | 'kilde'>,
): Sporfunn {
  const startMs = r.start * 1000
  const funnet = finnManglende(løype, radius, punkter, r)
  const tider = [...r.tider]
  for (const [i, t] of funnet) tider[i] = t
  if (tider.includes(null) && løype.gafling && iRekkefølge(r) && punkter.length > 1) {
    let best: { l: Løpsløype; tider: number[]; utenfor: number } | null = null
    for (const l of varianter) {
      if (l.id === løype.id || !l.gafling) continue
      const poster = l.poster.filter((p) => p[3] !== 's')
      const besøk = poster.map((p, i) => postbesøk(punkter, p, radius, l.drag?.includes(i)))
      const t = finnTider(punkter, poster, besøk, radius, startMs, poster.map(() => null))
      if (t.tider.includes(null) || (best && t.utenfor.length >= best.utenfor)) continue
      best = { l, tider: t.tider.map((ms) => Math.round((ms! - startMs) / 1000)), utenfor: t.utenfor.length }
    }
    if (best) {
      const { l } = best
      const avgang = finnAvgang(l, radius, punkter, startMs, best.tider)
      return {
        tider: best.tider.map((t, i): [number, number] => [i, t]),
        løype: { id: l.id, navn: l.navn, gafling: l.gafling!, antall: best.tider.length },
        ...(avgang ? { avgang } : {}),
      }
    }
  }
  const avgang = finnAvgang(løype, radius, punkter, startMs, tider)
  return { tider: funnet, ...(avgang ? { avgang } : {}) }
}

/**
 * Gaflingen sporet passer best i, til et spor som lastes opp: den der flest
 * poster er tatt, og så den med færrest utenfor radiusen. `null` når sporet
 * ikke går gjennom starten i noen av dem.
 */
export function stempleGafling(
  varianter: readonly Løpsløype[],
  radius: number,
  punkter: readonly Sporpunkt[],
): { løype: Løpsløype; stempling: Stempling } | null {
  let best: { løype: Løpsløype; stempling: Stempling; mangler: number } | null = null
  for (const løype of varianter) {
    const stempling = stemple(løype, radius, punkter)
    if (!stempling) continue
    const mangler = stempling.tider.filter((t) => t === null).length * 1000 + stempling.utenfor.length
    if (!best || mangler < best.mangler) best = { løype, stempling, mangler }
  }
  return best && { løype: best.løype, stempling: best.stempling }
}

/**
 * Postene klokka ikke stemplet, funnet igjen i sporet den tok opp: `[indeks i
 * tider, sekunder fra start]`. Klokka venter på den neste posten i løypa, og
 * bommer GPS-en på én, blir heller ikke postene etter den stemplet, selv om
 * løperen var ved dem. Det klokka har stemplet, står. Bare for en løype i
 * rekkefølge, og når løperen har fulgt den: i en poengløype, og med «Fri
 * rekkefølge», stempler klokka uansett hvilken post den er ved.
 */
export function finnManglende(
  løype: Pick<Løpsløype, 'poster' | 'poeng' | 'drag'>,
  radius: number,
  punkter: readonly Sporpunkt[],
  r: Pick<Løpsresultat, 'start' | 'tider' | 'kilde'>,
): [indeks: number, sekunder: number][] {
  const poster = løype.poster.filter((p) => p[3] !== 's')
  if (løype.poeng || punkter.length < 2 || poster.length !== r.tider.length) return []
  if (!r.tider.includes(null) || !iRekkefølge(r)) return []
  const start = r.start * 1000
  const låst = r.tider.map((t) => (t === null ? null : start + t * 1000))
  const besøk = poster.map((p, i) =>
    låst[i] === null
      ? postbesøk(punkter, p, radius, løype.drag?.includes(i))
      : { lat: p[1], lon: p[2], radius, stopp: false, innenfor: [], nær: [] },
  )
  const { tider } = finnTider(punkter, poster, besøk, radius, start, låst)
  return tider.flatMap((t, i): [number, number][] =>
    t !== null && låst[i] === null ? [[i, Math.round((t - start) / 1000)]] : [],
  )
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
  return { start: Math.round(startMs / 1000), tider, fra: startMs, til: tilMs, utenfor: [] }
}

/**
 * Passeringene for et spor uten tider (lastet opp i «Loggspor»), regnet av
 * løypene i løypefila: sporet stemples mot hver løype, og løypa der det
 * kommer innom flest av postene (innenfor radiusen), vinner. Sporet må ha vært i starten og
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
    const treff = stempling.tider.filter((t) => t !== null).length - stempling.utenfor.length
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
  const g = løype.gafling
  const koder = løype.poster.filter((p) => p[3] !== 's').map((p) => (p[3] === 'm' ? 'Mål' : p[0]))
  return {
    løype: g?.løype ?? løype.id,
    løypenavn: løype.navn,
    ...(g ? { gafling: g.kode } : {}),
    koder,
    tider: [stempling.fra, ...stempling.tider.map((t) => (t === null ? null : stempling.fra + t * 1000))],
    ...dragpasseringer(løype.drag, stempling.avgang, stempling.fra),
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
  løype: Pick<Løpsløype, 'poster' | 'drag'>,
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
    // Der et drag slutter, blir løperen stående: da gjelder tiden hen kom.
    const n = (løype.drag?.includes(k) ? kommet : nærmest)(punkter, i, s, mål, Math.max(radius, d + 1))
    const ms = Math.round(Math.min(Math.max(n.ms, forrige, t), neste))
    if (ms !== t) endret = true
    tider[k + 1] = ms
    forrige = ms
  }
  return endret ? { ...p, tider } : p
}
