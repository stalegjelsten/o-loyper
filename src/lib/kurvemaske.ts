/**
 * Masker kartet: et område tegnet med bézierkurver, der kartet synes, og alt
 * utenfor er hvitt.
 *
 * Som en kartform (`kartform.ts`) er masken et vanlig hvitt felt med et hull
 * (`hvittUtenfor`), delt i korte rette stykker, så Purple Pen, kartet og
 * PDF-en tegner den uten å vite om kurven. Ankerpunktene og håndtakene står i
 * `Kartobjekt.kurve`, så den kan formes videre. De står i enhetsruta til
 * hullet — (0, 0) er nederst til venstre i boksen rundt det, (1, 1) øverst til
 * høyre — så kurven følger med når feltet flyttes eller får ny størrelse,
 * uansett hvilken kode som gjør det.
 *
 * Ramma rundt et innfelt kart (`innfelt.ts`) kan ha den samme slags kurve. Der
 * er `punkter` to hjørner i boksen rundt kurven, og ikke noe hvitt felt.
 */
import { boks, hvittUtenfor, nøkkelhull } from './layoutverktoy'
import type { Boks, Kartobjekt, Kurvepunkt, Punkt } from './types'

/** Så langt kurven kan avvike fra de rette stykkene den deles i, i kartets millimeter. */
const AVVIK_MM = 0.02
/** Lengden på håndtaket i et mykt punkt, som del av avstanden til den nærmeste naboen. */
const HÅNDTAK_ANDEL = 0.38

type Håndtak = { x: number; y: number }

/**
 * Håndtaket ut av punkt `i`: det som er dratt ut, eller for et mykt punkt et
 * som går parallelt med linja mellom naboene. Et hjørne har ingen.
 */
export function håndtakFor(punkter: readonly Kurvepunkt[], i: number, lukket = true): Håndtak {
  const p = punkter[i]!
  if (!p.myk) return { x: p.hx ?? 0, y: p.hy ?? 0 }
  const n = punkter.length
  const før = lukket ? punkter[(i - 1 + n) % n] : punkter[i - 1]
  const etter = lukket ? punkter[(i + 1) % n] : punkter[i + 1]
  // I enden av en åpen kurve er det ingen retning å følge ennå.
  if (!før || !etter) return { x: 0, y: 0 }
  const dx = etter.x - før.x
  const dy = etter.y - før.y
  const d = Math.hypot(dx, dy)
  if (!(d > 0)) return { x: 0, y: 0 }
  const lengde =
    HÅNDTAK_ANDEL * Math.min(Math.hypot(p.x - før.x, p.y - før.y), Math.hypot(etter.x - p.x, etter.y - p.y))
  return { x: (dx / d) * lengde, y: (dy / d) * lengde }
}

/** Kontrollpunktene i stykket fra punkt `i` til det neste. */
function stykke(punkter: readonly Kurvepunkt[], i: number, lukket: boolean): [Punkt, Punkt, Punkt, Punkt] {
  const j = (i + 1) % punkter.length
  const a = punkter[i]!
  const b = punkter[j]!
  const ha = håndtakFor(punkter, i, lukket)
  const hb = håndtakFor(punkter, j, lukket)
  return [
    { x: a.x, y: a.y },
    { x: a.x + ha.x, y: a.y + ha.y },
    { x: b.x - hb.x, y: b.y - hb.y },
    { x: b.x, y: b.y },
  ]
}

function påStykket([a, b, c, d]: readonly [Punkt, Punkt, Punkt, Punkt], t: number): Punkt {
  const u = 1 - t
  const led = (k: 'x' | 'y') =>
    u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]
  return { x: led('x'), y: led('y') }
}

/** Kurven gjennom punktene, delt i rette stykker. Det første punktet gjentas ikke i enden. */
export function kurvelinje(punkter: readonly Kurvepunkt[], lukket = true): Punkt[] {
  const n = punkter.length
  const ut: Punkt[] = []
  for (let i = 0; i < (lukket ? n : n - 1); i++) {
    const s = stykke(punkter, i, lukket)
    const [a, b, c, d] = s
    const bøy = Math.max(
      Math.hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y),
      Math.hypot(b.x - 2 * c.x + d.x, b.y - 2 * c.y + d.y),
    )
    const uten = (p: Punkt, q: Punkt) => p.x === q.x && p.y === q.y
    const deler = uten(a, b) && uten(c, d) ? 1 : Math.min(64, Math.max(2, Math.ceil(Math.sqrt((0.75 * bøy) / AVVIK_MM))))
    for (let k = 0; k < deler; k++) ut.push(påStykket(s, k / deler))
  }
  if (!lukket && n > 0) ut.push({ x: punkter[n - 1]!.x, y: punkter[n - 1]!.y })
  return ut
}

/** Ringen kurven gir: hullet i et nøkkelhull, ellers flata selv. */
const ringen = (punkter: Punkt[]) => nøkkelhull(punkter)?.indre ?? punkter

/** Punktene skalert med boksen: inn i enhetsruta, eller ut i kartet. */
function omregnet(punkter: readonly Kurvepunkt[], b: Boks, ut: boolean): Kurvepunkt[] {
  const bredde = b.maxX - b.minX || 1
  const høyde = b.maxY - b.minY || 1
  return punkter.map((p) => ({
    x: ut ? b.minX + p.x * bredde : (p.x - b.minX) / bredde,
    y: ut ? b.minY + p.y * høyde : (p.y - b.minY) / høyde,
    ...(p.myk ? { myk: true } : {}),
    ...(!p.myk && (p.hx || p.hy)
      ? { hx: (p.hx ?? 0) * (ut ? bredde : 1 / bredde), hy: (p.hy ?? 0) * (ut ? høyde : 1 / høyde) }
      : {}),
  }))
}

/** Ankerpunktene i kurven, i kartets millimeter — eller `null` for et felt uten kurve. */
export function kurveIKartet(
  o: Pick<Kartobjekt, 'art' | 'punkter' | 'kurve'> & Partial<Pick<Kartobjekt, 'innfelt'>>,
): Kurvepunkt[] | null {
  if (o.art === 'ramme') {
    return o.innfelt && o.kurve && o.kurve.length >= 3 && o.punkter.length >= 2
      ? omregnet(o.kurve, boks(o.punkter), true)
      : null
  }
  if (o.art !== 'whiteout' || !o.kurve || o.kurve.length < 3 || o.punkter.length < 3) return null
  return omregnet(o.kurve, boks(ringen(o.punkter)), true)
}

/** Feltene et nytt hvitt felt med alt utenfor kurven får. `ytterkant` er hvor langt det hvite går. */
export function kurvefelt(
  punkter: readonly Kurvepunkt[],
  ytterkant: (ring: Punkt[]) => Boks,
): Pick<Kartobjekt, 'punkter' | 'kurve'> {
  const ring = kurvelinje(punkter)
  return { punkter: hvittUtenfor(ring, ytterkant(ring)), kurve: omregnet(punkter, boks(ring), false) }
}

type MedKurve = Pick<Kartobjekt, 'punkter' | 'kurve'> & Partial<Pick<Kartobjekt, 'art' | 'innfelt' | 'målestokk'>>

/**
 * Det innfelte kartet i ei ramme som er endret fra `før`, så kartet i den
 * står i ro på arket: midten av området flyttes like langt i terrenget som
 * midten av ramma er flyttet på arket. Uten målestokken ramma er lagt ut i,
 * blir området stående om midten sin.
 */
export function medKartetIRo<T extends MedKurve>(før: MedKurve, etter: T): T {
  if (!før.innfelt || !etter.innfelt || !før.målestokk) return etter
  const k = før.innfelt.målestokk / før.målestokk
  const [a, b] = [boks(før.punkter), boks(etter.punkter)]
  const midt = {
    x: etter.innfelt.midt.x + ((b.minX + b.maxX - a.minX - a.maxX) / 2) * k,
    y: etter.innfelt.midt.y + ((b.minY + b.maxY - a.minY - a.maxY) / 2) * k,
  }
  return { ...etter, innfelt: { ...etter.innfelt, midt } }
}

/**
 * Det hvite feltet med nye ankerpunkter (kartets millimeter). Ytterkanten
 * står, eller vokser med kurven. Ramma rundt et innfelt kart får boksen rundt
 * kurven, og kartet i den står i ro.
 */
export function medKurve<T extends MedKurve>(o: T, punkter: readonly Kurvepunkt[]): T {
  if (punkter.length < 3) return o
  const ring = kurvelinje(punkter)
  const kurve = omregnet(punkter, boks(ring), false)
  if (o.art === 'ramme') {
    const b = boks(ring)
    return medKartetIRo(o, { ...o, kurve, punkter: [{ x: b.minX, y: b.maxY }, { x: b.maxX, y: b.minY }] })
  }
  const hull = nøkkelhull(o.punkter)
  return { ...o, kurve, punkter: hull ? hvittUtenfor(ring, boks([...hull.ytre, ...ring])) : ring }
}

/** Midt på kurven mellom punkt `i` og det neste, der et nytt punkt kan dras ut. */
export function midtPåStykket(punkter: readonly Kurvepunkt[], i: number): Punkt {
  return påStykket(stykke(punkter, i, true), 0.5)
}

/** Kurven med ankerpunkt `i` flyttet til `p`. Et håndtak som er dratt ut, følger med. */
export function medFlyttetPunkt(punkter: readonly Kurvepunkt[], i: number, p: Punkt): Kurvepunkt[] {
  return punkter.map((q, j) => (j === i ? { ...q, x: p.x, y: p.y } : q))
}

/** Kurven med håndtaket i punkt `i` dratt til `p`; det på den andre siden speiles. */
export function medHåndtak(punkter: readonly Kurvepunkt[], i: number, side: 'ut' | 'inn', p: Punkt): Kurvepunkt[] {
  const fortegn = side === 'ut' ? 1 : -1
  return punkter.map((q, j) =>
    j === i ? { x: q.x, y: q.y, hx: fortegn * (p.x - q.x), hy: fortegn * (p.y - q.y) } : q,
  )
}

/** Kurven med et nytt mykt punkt i `p`, etter punkt `i`. */
export function medNyttKurvepunkt(punkter: readonly Kurvepunkt[], i: number, p: Punkt): Kurvepunkt[] {
  return [...punkter.slice(0, i + 1), { x: p.x, y: p.y, myk: true }, ...punkter.slice(i + 1)]
}

/** Kurven uten punkt `i`, eller `null` når det ikke er nok igjen til en flate. */
export function utenKurvepunkt(punkter: readonly Kurvepunkt[], i: number): Kurvepunkt[] | null {
  return punkter.length > 3 && punkter[i] ? punkter.filter((_, j) => j !== i) : null
}

/** Kurven med punkt `i` som mykt (kurven finner retningen selv) eller som hjørne. */
export function medPunktslag(punkter: readonly Kurvepunkt[], i: number, slag: 'myk' | 'hjørne'): Kurvepunkt[] {
  return punkter.map((q, j) => (j === i ? { x: q.x, y: q.y, ...(slag === 'myk' ? { myk: true } : {}) } : q))
}

/** Om punktet er et hjørne: verken mykt eller med håndtak. */
export const erHjørne = (p: Kurvepunkt) => !p.myk && !p.hx && !p.hy

/**
 * Kurven slik den står i .ppen (`layout-map-curve`): «x,y» er et hjørne,
 * «x,y,m» et mykt punkt og «x,y,hx,hy» et punkt med håndtak, i enhetsruta.
 */
export function kurveTilAttributt(kurve: readonly Kurvepunkt[]): string {
  const tall = (n: number) => String(Math.round(n * 1e6) / 1e6)
  return kurve
    .map((p) =>
      [tall(p.x), tall(p.y), ...(p.myk ? ['m'] : p.hx || p.hy ? [tall(p.hx ?? 0), tall(p.hy ?? 0)] : [])].join(','),
    )
    .join(';')
}

/** Kurven fra attributtet, eller `undefined` når den ikke kan leses. */
export function kurveFraAttributt(tekst: string | null): Kurvepunkt[] | undefined {
  if (!tekst) return undefined
  const ut: Kurvepunkt[] = []
  for (const del of tekst.split(';')) {
    const biter = del.split(',')
    const myk = biter.length === 3 && biter[2] === 'm'
    const tall = (myk ? biter.slice(0, 2) : biter).map((b) => (b.trim() === '' ? NaN : Number(b)))
    if ((tall.length !== 2 && tall.length !== 4) || !tall.every(Number.isFinite)) return undefined
    ut.push({
      x: tall[0]!,
      y: tall[1]!,
      ...(myk ? { myk: true } : {}),
      ...(tall.length === 4 ? { hx: tall[2]!, hy: tall[3]! } : {}),
    })
  }
  return ut.length >= 3 ? ut : undefined
}
