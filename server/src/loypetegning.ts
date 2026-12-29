import { erPoengløp, type Løpsløype, type Løpspost } from '../../src/lib/klokkelop.ts'

/**
 * Løypa tegnet som på kartet — trekant, ringer, strek og dobbel ring — til
 * løpsarkivet og toppen av resultatsida.
 *
 * Tegningen viser hvor postene står i forhold til hverandre. Den som ber om
 * den, må derfor vite at kartet er åpent (`kanSes`); før det står
 * `lukketTegning`, som bare er starttrekanten.
 */
export interface Tegnevalg {
  bredde: number
  høyde: number
  /** Radien på postringen, i samme enhet. Ringene blir mindre når postene står tett. */
  ring: number
  strek: number
  /** Hver strek og ring for seg, så stilen kan tegne løypa fra start til mål. */
  animert?: boolean
}

/** Målene i kartnormen, i forhold til postringen (5 mm i diameter). */
const TREKANT = 3.46 / 2.5
const MÅL_INDRE = 2 / 2.5
const MÅL_YTRE = 3 / 2.5
/** Så stor del av et vanlig strekk en ring kan ta. */
const RING_ANDEL = 0.3
const MINSTE_RING = 1.6

type Punkt = { x: number; y: number; slag: Løpspost[3] }

const t = (n: number) => String(Math.round(n * 10) / 10)

const sirkel = (p: Punkt, r: number) =>
  `M${t(p.x - r)} ${t(p.y)}a${t(r)} ${t(r)} 0 1 0 ${t(2 * r)} 0a${t(r)} ${t(r)} 0 1 0 ${t(-2 * r)} 0`

/** Trekanten med spissen mot `mot`, eller rett opp. */
function trekant(p: Punkt, r: number, mot?: Punkt): string {
  const v = mot && (mot.x !== p.x || mot.y !== p.y) ? Math.atan2(mot.y - p.y, mot.x - p.x) : -Math.PI / 2
  const hjørne = (n: number) => {
    const a = v + (n * 2 * Math.PI) / 3
    return `${t(p.x + r * Math.cos(a))} ${t(p.y + r * Math.sin(a))}`
  }
  return `M${hjørne(0)}L${hjørne(1)}L${hjørne(2)}Z`
}

const svg = (v: Tegnevalg, innhold: string, klasse: string) =>
  `<svg class="${klasse}" viewBox="0 0 ${v.bredde} ${v.høyde}" fill="none" stroke="currentColor" stroke-width="${v.strek}" stroke-linejoin="round" aria-hidden="true">${innhold}</svg>`

/** `varianter` er gaflingene i én løype, eller bare løypa. Tom tekst uten poster. */
export function løypetegning(varianter: readonly Løpsløype[], valg: Tegnevalg): string {
  const alle = varianter.flatMap((l) => l.poster)
  if (alle.length === 0) return ''
  const bredt = Math.cos((alle.reduce((s, p) => s + p[1], 0) / alle.length) * (Math.PI / 180))
  const xs = alle.map((p) => p[2] * bredt)
  const ys = alle.map((p) => -p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const kant = valg.ring * TREKANT + valg.strek
  const skala = Math.min(
    x1 > x0 ? (valg.bredde - 2 * kant) / (x1 - x0) : Infinity,
    y1 > y0 ? (valg.høyde - 2 * kant) / (y1 - y0) : Infinity,
  )
  const k = Number.isFinite(skala) ? skala : 0
  const punkt = (p: Løpspost): Punkt => ({
    x: valg.bredde / 2 + (p[2] * bredt - (x0 + x1) / 2) * k,
    y: valg.høyde / 2 + (-p[1] - (y0 + y1) / 2) * k,
    slag: p[3],
  })
  const nøkkel = (p: Punkt) => `${t(p.x)},${t(p.y)},${p.slag}`

  // Et strekk eller en post gaflingene har felles, tegnes én gang.
  const strekk = new Map<string, [Punkt, Punkt]>()
  const poster = new Map<string, { p: Punkt; neste?: Punkt; nr: number }>()
  for (const l of varianter) {
    const p = l.poster.map(punkt)
    p.forEach((a, i) => {
      const neste = p[i + 1]
      if (!poster.has(nøkkel(a))) poster.set(nøkkel(a), { p: a, neste: erPoengløp(l) ? undefined : neste, nr: i })
      if (neste && !erPoengløp(l)) strekk.set(`${nøkkel(a)}>${nøkkel(neste)}`, [a, neste])
    })
  }

  const lengder = [...strekk.values()].map(([a, b]) => Math.hypot(b.x - a.x, b.y - a.y)).sort((a, b) => a - b)
  const vanlig = lengder[Math.floor(lengder.length / 2)] ?? Infinity
  const ring = Math.max(MINSTE_RING, Math.min(valg.ring, vanlig * RING_ANDEL))
  const luft = (p: Punkt) => ring * (p.slag === 's' ? TREKANT : p.slag === 'm' ? MÅL_YTRE : 1)

  const streker = [...strekk.values()].flatMap(([a, b]) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y)
    if (l <= luft(a) + luft(b)) return []
    const ux = (b.x - a.x) / l
    const uy = (b.y - a.y) / l
    return [
      `M${t(a.x + ux * luft(a))} ${t(a.y + uy * luft(a))}L${t(b.x - ux * luft(b))} ${t(b.y - uy * luft(b))}`,
    ]
  })
  const symboler = [...poster.values()].map(({ p, neste, nr }) => ({
    nr,
    d:
      p.slag === 's'
        ? trekant(p, ring * TREKANT, neste)
        : p.slag === 'm'
          ? sirkel(p, ring * MÅL_INDRE) + sirkel(p, ring * MÅL_YTRE)
          : sirkel(p, ring),
  }))

  if (!valg.animert) {
    return svg(valg, `<path d="${[...streker, ...symboler.map((s) => s.d)].join('')}"/>`, 'loype')
  }
  const siste = Math.max(1, ...varianter.map((l) => l.poster.length - 1))
  const når = (n: number) => `style="--n:${(n / siste).toFixed(3)}"`
  return svg(
    valg,
    streker.map((d, i) => `<path class="strek" pathLength="1" ${når((i * siste) / streker.length)} d="${d}"/>`).join('') +
      symboler.map((s) => `<path class="post" ${når(s.nr)} d="${s.d}"/>`).join(''),
    'loype animert',
  )
}

/** Plassen til løypa før kartet er åpent: bare starttrekanten, som ikke røper noe. */
export function lukketTegning(valg: Tegnevalg): string {
  const midt: Punkt = { x: valg.bredde / 2, y: valg.høyde / 2, slag: 's' }
  return svg(valg, `<path d="${trekant(midt, valg.ring * TREKANT)}"/>`, 'loype lukket')
}
