/**
 * Skriftene som følger med appen, tegnet som bokstavformer.
 *
 * PDF-en har ellers bare Helvetica (innebygd i alle PDF-lesere), og skjermen
 * det maskinen har. En skrift herfra tegnes som flater, både på arket og i
 * kartet, så den blir lik overalt uten at noen fontfil må lastes inn,
 * installeres eller legges i PDF-en.
 */
import { FLYTT, KURVE, LINJE, LUKK, type Bane } from './bane'
import { NOTO_SANS } from './skrifter/notoSans'
import { tekstbredde } from './tekstbredde'

/** Navnet på Noto Sans i smal utgave, som fontfila heter når den er installert. */
export const NOTO = 'Noto Sans SemiCondensed'

/** Skriftene som følger med, etter navnet i `Kartobjekt.skrift`. */
export const INNEBYGDE_SKRIFTER: readonly string[] = [NOTO]

interface Snitt {
  /** Bredden og omrisset i tusendeler av skriftstørrelsen. */
  tegn: Record<string, [number, string]>
  knip: Record<string, number>
}

/** Bokstavformene i en skrift, fra en av filene i `skrifter/`. */
export interface Skriftformer {
  vanlig: Snitt
  fet: Snitt
}

let noto: Skriftformer | null = null

function snitt(skrift: Skriftvalg | undefined): Snitt | null {
  const former = skrift?.former ?? (skrift?.navn === NOTO ? (noto ??= JSON.parse(NOTO_SANS) as Skriftformer) : null)
  return former && (skrift?.fet ? former.fet : former.vanlig)
}

export const erInnebygd = (navn: string | undefined): boolean => navn !== undefined && INNEBYGDE_SKRIFTER.includes(navn)

/** Tegnet i skriften, bokstaven uten aksent når det mangler, ellers et spørsmålstegn. */
function glyf(s: Snitt, tegn: string): [number, string] {
  return s.tegn[tegn] ?? s.tegn[tegn.normalize('NFD')[0]!] ?? s.tegn['?']!
}

export interface Skriftvalg {
  navn?: string
  fet?: boolean
  kursiv?: boolean
  /** Bokstavformene, når skriften ikke er en av dem brukeren kan velge. */
  former?: Skriftformer
}

/** Bredden på en linje som andel av skriftstørrelsen, i skriften den tegnes med. */
export function skriftbredde(tekst: string, skrift: Skriftvalg | undefined): number {
  const s = snitt(skrift)
  if (!s) return tekstbredde(tekst, Boolean(skrift?.fet))
  let sum = 0
  let forrige = ''
  for (const tegn of tekst) {
    sum += (s.knip[forrige + tegn] ?? 0) + glyf(s, tegn)[0]
    forrige = tegn
  }
  return sum / 1000
}

/** Hellingen på kursiv: skriften har ikke noe eget kursivt snitt, og skråstilles. */
const KURSIV = Math.tan((12 * Math.PI) / 180)

/**
 * Én linje som flater (fylles «nonzero»), med venstre ende av grunnlinja i
 * `x, y` og y oppover. `null` når skriften ikke følger med appen.
 */
export function skriftbane(
  tekst: string,
  skrift: Skriftvalg | undefined,
  plass: { x: number; y: number; størrelse: number; vinkel?: number },
): Bane | null {
  const s = snitt(skrift)
  if (!s) return null
  const k = plass.størrelse / 1000
  const cos = Math.cos(plass.vinkel ?? 0) * k
  const sin = Math.sin(plass.vinkel ?? 0) * k
  const helling = skrift?.kursiv ? KURSIV : 0
  const ut: Bane = []
  let fram = 0
  let forrige = ''
  for (const tegn of tekst) {
    fram += s.knip[forrige + tegn] ?? 0
    forrige = tegn
    const [bredde, omriss] = glyf(s, tegn)
    const punkt = (u: number, v: number): [number, number] => {
      const uu = fram + u + v * helling
      return [plass.x + uu * cos - v * sin, plass.y + uu * sin + v * cos]
    }
    let her: [number, number] = [0, 0]
    for (const [, op, tall] of omriss.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const t = tall ? tall.trim().split(' ').map(Number) : []
      if (op === 'M' || op === 'L') {
        her = punkt(t[0]!, t[1]!)
        ut.push(op === 'M' ? FLYTT : LINJE, ...her)
      } else if (op === 'Q') {
        // En TrueType-kurve har ett kontrollpunkt; banene har to.
        const c = punkt(t[0]!, t[1]!)
        const til = punkt(t[2]!, t[3]!)
        ut.push(
          KURVE,
          her[0] + ((c[0] - her[0]) * 2) / 3, her[1] + ((c[1] - her[1]) * 2) / 3,
          til[0] + ((c[0] - til[0]) * 2) / 3, til[1] + ((c[1] - til[1]) * 2) / 3,
          til[0], til[1],
        )
        her = til
      } else if (op === 'C') {
        her = punkt(t[4]!, t[5]!)
        ut.push(KURVE, ...punkt(t[0]!, t[1]!), ...punkt(t[2]!, t[3]!), ...her)
      } else ut.push(LUKK)
    }
    fram += bredde
  }
  return ut
}

/** Linja som `d` til en `<path>` i en SVG, der y går nedover. `null` som i `skriftbane`. */
export function skriftSvg(
  tekst: string,
  skrift: Skriftvalg | undefined,
  plass: { x: number; y: number; størrelse: number; vinkel?: number },
): string | null {
  const bane = skriftbane(tekst, skrift, { ...plass, y: -plass.y })
  if (!bane) return null
  const tall = (v: number) => String(Math.round(v * 100) / 100)
  let d = ''
  for (let i = 0; i < bane.length; ) {
    const op = bane[i++]!
    if (op === LUKK) {
      d += 'Z'
      continue
    }
    const antall = op === KURVE ? 3 : 1
    d += op === FLYTT ? 'M' : op === LINJE ? 'L' : 'C'
    for (let j = 0; j < antall; j++, i += 2) d += `${j > 0 ? ' ' : ''}${tall(bane[i]!)} ${tall(-bane[i + 1]!)}`
  }
  return d
}
