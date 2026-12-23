/**
 * Rotert kart til teknikktrening: kartet og løypa dreies om midten av arket,
 * mens layouten som står på arket (tittel, rammer, postbeskrivelse), står
 * rett. Dreiningen legges på tegnelista, ikke i hver tegner, så PDF-en,
 * forhåndsvisningen og bildene blir like.
 */
import { FLYTT, KURVE, LINJE, type Bane } from './bane'
import { Tegneliste, type Primitiv } from './tegneliste'

interface Punkt {
  x: number
  y: number
}

interface Boks {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

/** Punktet dreid `vinkel` radianer mot klokka om `midt`. */
export function dreidPunkt(p: Punkt, vinkel: number, midt: Punkt): Punkt {
  const c = Math.cos(vinkel)
  const s = Math.sin(vinkel)
  const dx = p.x - midt.x
  const dy = p.y - midt.y
  return { x: midt.x + c * dx - s * dy, y: midt.y + s * dx + c * dy }
}

/** Boksen rundt boksen etter at den er dreid om `midt`. */
export function dreidBoks(b: Boks, vinkel: number, midt: Punkt): Boks {
  const hjørner = [
    { x: b.minX, y: b.minY },
    { x: b.maxX, y: b.minY },
    { x: b.maxX, y: b.maxY },
    { x: b.minX, y: b.maxY },
  ].map((p) => dreidPunkt(p, vinkel, midt))
  return {
    minX: Math.min(...hjørner.map((p) => p.x)),
    minY: Math.min(...hjørner.map((p) => p.y)),
    maxX: Math.max(...hjørner.map((p) => p.x)),
    maxY: Math.max(...hjørner.map((p) => p.y)),
  }
}

/** En lineær avbildning med flytting: x' = a·x + c·y + e, y' = b·x + d·y + f. */
type Avbildning = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

/**
 * Avbildningen som først speiler om den loddrette linja gjennom `midt` (når
 * `speilet`), og så dreier `vinkel` radianer mot klokka om `midt`.
 */
function avbildning(vinkel: number, midt: Punkt, speilet: boolean): Avbildning {
  const c = Math.cos(vinkel)
  const s = Math.sin(vinkel)
  const a = speilet ? -c : c
  const b = speilet ? -s : s
  return [a, b, -s, c, midt.x - a * midt.x + s * midt.y, midt.y - b * midt.x - c * midt.y]
}

function omformetBane(bane: Bane, [a, b, c, d, e, f]: Avbildning): Bane {
  const ut: Bane = new Array(bane.length)
  let i = 0
  while (i < bane.length) {
    const kode = bane[i]!
    ut[i++] = kode
    const par = kode === FLYTT || kode === LINJE ? 1 : kode === KURVE ? 3 : 0
    for (let k = 0; k < par; k++) {
      const x = bane[i]!
      const y = bane[i + 1]!
      ut[i] = a * x + c * y + e
      ut[i + 1] = b * x + d * y + f
      i += 2
    }
  }
  return ut
}

const SPEILET_JUSTERING = { venstre: 'høyre', midt: 'midt', høyre: 'venstre' } as const

/**
 * En ny tegneliste med alt dreid `vinkel` radianer mot klokka om `midt`. Med
 * `speilet` speilvendes alt først om den loddrette linja gjennom `midt`:
 * kartet og løypa blir speilvendt, mens teksten står leselig på den
 * speilvendte plassen sin.
 */
export function dreidListe(liste: Tegneliste, vinkel: number, midt: Punkt, speilet = false): Tegneliste {
  const m = avbildning(vinkel, midt, speilet)
  const [a, b, c, d, e, f] = m
  const drei = (p: Primitiv): Primitiv => {
    switch (p.t) {
      case 'strek':
      case 'fyll':
        return { ...p, bane: omformetBane(p.bane, m) }
      case 'klipp':
        return { ...p, klipp: omformetBane(p.klipp, m), innhold: p.innhold.map(drei) }
      case 'tekst':
        return {
          ...p,
          x: a * p.x + c * p.y + e,
          y: b * p.x + d * p.y + f,
          vinkel: (speilet ? -p.vinkel : p.vinkel) + vinkel,
          juster: speilet ? SPEILET_JUSTERING[p.juster] : p.juster,
        }
      case 'bilde': {
        const [ba, bb, bc, bd, be, bf] = p.matrise ?? [p.bredde, 0, 0, p.høyde, p.x, p.y]
        return {
          ...p,
          matrise: [
            a * ba + c * bb,
            b * ba + d * bb,
            a * bc + c * bd,
            b * bc + d * bd,
            a * be + c * bf + e,
            b * be + d * bf + f,
          ],
        }
      }
    }
  }
  const ut = new Tegneliste()
  for (const [farge, lag] of liste.lag) ut.lag.set(farge, lag.map(drei))
  // Nordlinjene i kartet er dreid med det; rutenettet gjelder ikke lenger.
  ut.nordlinjegitter = null
  return ut
}

/** Boksen speilet om den loddrette linja gjennom `midt`. */
export function speiletBoks(b: Boks, midt: Punkt): Boks {
  return { minX: 2 * midt.x - b.maxX, minY: b.minY, maxX: 2 * midt.x - b.minX, maxY: b.maxY }
}

/** Et tall i [0, 1) av en tekst: det samme hver gang for samme tekst. */
export function tilfeldigAv(tekst: string): number {
  let h = 2166136261
  for (let i = 0; i < tekst.length; i++) {
    h ^= tekst.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 15
  h = Math.imul(h, 2246822507)
  h ^= h >>> 13
  h = Math.imul(h, 3266489909)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/**
 * Om tallet kan leses som et annet tall opp ned (6 og 9, 68 og 89, 16 og
 * 91 …), og derfor skal ha strek under, som på postflagg.
 */
export function kanForveksles(tekst: string): boolean {
  if (!/^[01689]+$/.test(tekst)) return false
  const snudd = { '0': '0', '1': '1', '6': '9', '8': '8', '9': '6' } as Record<string, string>
  const oppNed = [...tekst].reverse().map((t) => snudd[t]).join('')
  return oppNed !== tekst
}

/** Formen på kartet under «Trykk»: dreid, rundt og speilvendt. */
export interface Kartform {
  /** Dreiningen av kartet og løypa, i grader mot klokka. */
  grader?: number
  /** Frøet postnumrene dreies etter, så en ny utskrift blir lik. */
  frø?: string
  /** Kartet klippes til en sirkel midt på arket. */
  rundt?: boolean
  /** En tynn strek rundt sirkelen. */
  kant?: boolean
  /** Streken rundt sirkelen er stiplet, som en klippekant. */
  stiplet?: boolean
  /** Diameteren på sirkelen, i millimeter på arket. Uten er den størst mulig. */
  diameter?: number
  /** Kartet og løypa er speilvendt (øst og vest har byttet plass). */
  speilet?: boolean
}

/** Formen med gyldige verdier, eller `undefined` når kartet er rett og firkantet. */
export function rensKartform(v: unknown): Kartform | undefined {
  if (!v || typeof v !== 'object') return undefined
  const o = v as Record<string, unknown>
  const grader =
    typeof o.grader === 'number' && Number.isFinite(o.grader) ? ((Math.round(o.grader) % 360) + 360) % 360 : 0
  const rundt = o.rundt === true
  const speilet = o.speilet === true
  if (grader === 0 && !rundt && !speilet) return undefined
  return {
    ...(speilet ? { speilet } : {}),
    ...(grader !== 0 ? { grader, frø: typeof o.frø === 'string' && o.frø ? o.frø : 'a' } : {}),
    ...(rundt
      ? {
          rundt,
          ...(o.kant === true ? { kant: true, ...(o.stiplet === true ? { stiplet: true } : {}) } : {}),
          ...(typeof o.diameter === 'number' && Number.isFinite(o.diameter)
            ? { diameter: Math.min(1000, Math.max(MINSTE_DIAMETER_MM, Math.round(o.diameter))) }
            : {}),
        }
      : {}),
  }
}

/** En tilfeldig dreining, med nytt frø til postnumrene. Aldri nær rett vei. */
export function tilfeldigKartform(form: Kartform | undefined, tilfeldig: () => number = Math.random): Kartform {
  return {
    ...form,
    grader: 20 + Math.floor(tilfeldig() * 321),
    frø: Math.floor(tilfeldig() * 1e9).toString(36),
  }
}

/** Hvor langt fra kanten av arket det runde kartet står, i millimeter på arket. */
export const SIRKELKANT_MM = 5
export const MINSTE_DIAMETER_MM = 40

/**
 * Radien på det runde kartet, i kartets millimeter: den valgte diameteren,
 * men aldri større enn at sirkelen står `SIRKELKANT_MM` fra nærmeste kant av
 * arket. `tilKartMm` er kartmillimeter per millimeter på arket.
 */
export function sirkelradius(ark: Boks, form: Kartform | undefined, tilKartMm: number): number {
  const størst = Math.min(ark.maxX - ark.minX, ark.maxY - ark.minY) / 2 - SIRKELKANT_MM * tilKartMm
  const valgt = form?.diameter !== undefined ? (form.diameter / 2) * tilKartMm : størst
  return Math.max(0, Math.min(størst, valgt))
}

/** Den største diameteren sirkelen kan ha på arket, i millimeter på arket. */
export function størsteDiameter(papir: { bredde: number; høyde: number }): number {
  return Math.max(0, Math.floor(Math.min(papir.bredde, papir.høyde) - 2 * SIRKELKANT_MM))
}

/** Der et punkt i kartet havner når kartet er speilvendt og dreid om `midt`. */
export function medKartformen(p: Punkt, form: Kartform | undefined, midt: Punkt): Punkt {
  const q = form?.speilet ? { x: 2 * midt.x - p.x, y: p.y } : p
  return form?.grader ? dreidPunkt(q, (form.grader * Math.PI) / 180, midt) : q
}

/**
 * Det omvendte av `medKartformen`: punktet i kartet som havner på `p` på
 * arket, så noe som pekes ut på et dreid eller speilvendt ark (et klipp i
 * nordlinjene), kan lagres i kartets millimeter.
 */
export function fraKartformen(p: Punkt, form: Kartform | undefined, midt: Punkt): Punkt {
  const q = form?.grader ? dreidPunkt(p, -(form.grader * Math.PI) / 180, midt) : p
  return form?.speilet ? { x: 2 * midt.x - q.x, y: q.y } : q
}

/**
 * Hjørnene på arket slik det ligger i kartet når kartet er speilvendt og
 * dreid på arket: arket er dreid like langt den andre veien.
 */
export function formarkIKartet(ark: Boks, form: Kartform | undefined): Punkt[] {
  const midt = { x: (ark.minX + ark.maxX) / 2, y: (ark.minY + ark.maxY) / 2 }
  // Det speilvendte arket er det samme arket; da er det bare dreieretningen som snur.
  const vinkel = (((form?.speilet ? 1 : -1) * (form?.grader ?? 0)) * Math.PI) / 180
  return [
    { x: ark.minX, y: ark.minY },
    { x: ark.maxX, y: ark.minY },
    { x: ark.maxX, y: ark.maxY },
    { x: ark.minX, y: ark.maxY },
  ].map((p) => (vinkel !== 0 ? dreidPunkt(p, vinkel, midt) : p))
}

/**
 * Dreiningen som legger løypa langs den lengste sida av arket: hovedretningen
 * til punktene (der de sprer seg mest) dreies til vannrett på et liggende ark
 * og loddrett på et stående. Av de to veiene velges den som dreier minst.
 * Grader mot klokka, 0–359; 0 når punktene ikke har noen retning.
 */
export function graderLangsLøypa(punkter: readonly Punkt[], liggende: boolean): number {
  if (punkter.length < 2) return 0
  const mx = punkter.reduce((s, p) => s + p.x, 0) / punkter.length
  const my = punkter.reduce((s, p) => s + p.y, 0) / punkter.length
  let xx = 0
  let yy = 0
  let xy = 0
  for (const p of punkter) {
    xx += (p.x - mx) ** 2
    yy += (p.y - my) ** 2
    xy += (p.x - mx) * (p.y - my)
  }
  if (Math.abs(xx - yy) < 1e-9 && Math.abs(xy) < 1e-9) return 0
  const retning = (0.5 * Math.atan2(2 * xy, xx - yy) * 180) / Math.PI
  // Retningen er en linje, ikke en pil: den er den samme 180° rundt.
  let grader = Math.round((liggende ? 0 : 90) - retning) % 180
  if (grader > 90) grader -= 180
  if (grader <= -90) grader += 180
  return (grader + 360) % 360
}

/** Hvor langt fra vannrett tekst i kartet kan stå og likevel regnes som vannrett, i radianer. */
const VANNRETT_SLINGRING = Math.PI / 180

/**
 * Vinkelen en tekst i kartet tegnes med når kartet dreies for misvisningen:
 * tekst som står vannrett i kartfila, dreies `tekstdreining` (radianer mot
 * klokka) motsatt av kartet, så den står vannrett på arket. Tekst på skrå
 * (navn langs en bekk, en vei) følger terrenget og dreies med kartet.
 */
export function tekstvinkel(vinkel: number, tekstdreining: number): number {
  if (!tekstdreining) return vinkel
  const rest = Math.abs(Math.atan2(Math.sin(vinkel), Math.cos(vinkel)))
  return rest <= VANNRETT_SLINGRING ? vinkel + tekstdreining : vinkel
}
