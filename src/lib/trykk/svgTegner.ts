/**
 * Tegner appens egne SVG-tegninger inn i tegnelista.
 *
 * Postbeskrivelsen og IOF-symbolene finnes allerede, tegnet som SVG til
 * skjermen. Å tegne dem en gang til for trykk ville gitt to sett symboler som
 * kunne skli fra hverandre — og en løper som ser ett symbol i appen og et annet
 * på kartet. Her leses i stedet den samme SVG-en, og gjøres om til baner.
 *
 * Det er ikke en SVG-leser. Den kan akkurat det `iofSymbols.ts` og
 * `beskrivelsesark.ts` skriver: linjer, baner med M, L, C, A og Z, sirkler,
 * ellipser, polygoner, rektangler, tekst, og grupper som flyttes eller dreies.
 * Alt annet hoppes over, og meldes som en advarsel.
 */
import type { Bane } from './bane'
import { FLYTT, KURVE, LINJE, LUKK } from './bane'
import type { Tegneliste } from './tegneliste'
import { ENDE_BUTT, ENDE_RUND, HJØRNE_GJÆRET, HJØRNE_RUNDT } from './tegneliste'

/** En affin avbildning: x' = a·x + c·y + e, y' = b·x + d·y + f. */
type Matrise = [number, number, number, number, number, number]

export interface SvgMål {
  liste: Tegneliste
  /** Fargenummeret for svart — `currentColor` og `#000`. */
  svart: number
  /** Fargenummeret for hvitt — `#fff`. */
  hvit: number
  /** Fargenummeret for en annen farge i SVG-en. Uten det, eller med `null`, blir den svart. */
  farge?: (verdi: string) => number | null
  /** Der SVG-ens origo havner i kartet, i kart-millimeter. */
  x: number
  y: number
  /** Kart-millimeter per SVG-enhet. */
  skala: number
  advarsler: Set<string>
}

/** Tegner en SVG-tekst. SVG har y nedover, kartet har y oppover. */
export function tegnSvg(svg: string, mål: SvgMål): void {
  const bunn: Matrise = [mål.skala, 0, 0, -mål.skala, mål.x, mål.y]
  const stabel: Matrise[] = [bunn]
  const merke = /<(\/?)([a-zA-Z]+)((?:"[^"]*"|[^>"])*?)(\/?)>/g
  let treff: RegExpExecArray | null

  while ((treff = merke.exec(svg))) {
    const [, slutt, navn, attributter, selvlukket] = treff
    const m = stabel[stabel.length - 1]!
    if (slutt) {
      if (navn === 'g') stabel.pop()
      continue
    }
    const a = lesAttributter(attributter!)

    switch (navn) {
      case 'svg':
        break
      case 'g':
        if (!selvlukket) stabel.push(gang(m, transformasjon(a.transform)))
        break
      case 'line':
        // En linje har ingen flate å fylle.
        tegnForm(mål, m, { ...a, fill: 'none' }, [FLYTT, tall(a.x1), tall(a.y1), LINJE, tall(a.x2), tall(a.y2)])
        break
      case 'polygon': {
        const t = talliste(a.points)
        const bane: Bane = []
        for (let i = 0; i + 1 < t.length; i += 2) bane.push(i === 0 ? FLYTT : LINJE, t[i]!, t[i + 1]!)
        bane.push(LUKK)
        tegnForm(mål, m, a, bane)
        break
      }
      case 'rect': {
        const x = tall(a.x)
        const y = tall(a.y)
        const b = tall(a.width)
        const h = tall(a.height)
        tegnForm(mål, m, a, [FLYTT, x, y, LINJE, x + b, y, LINJE, x + b, y + h, LINJE, x, y + h, LUKK])
        break
      }
      case 'circle':
        tegnForm(mål, m, a, ellipse(tall(a.cx), tall(a.cy), tall(a.r), tall(a.r)))
        break
      case 'ellipse':
        tegnForm(mål, m, a, ellipse(tall(a.cx), tall(a.cy), tall(a.rx), tall(a.ry)))
        break
      case 'path':
        tegnForm(mål, m, a, banedata(a.d ?? ''))
        break
      case 'text': {
        const slutten = svg.indexOf('</text>', merke.lastIndex)
        if (slutten < 0) break
        const innhold = svg.slice(merke.lastIndex, slutten).replace(/<[^>]*>/g, '')
        merke.lastIndex = slutten + '</text>'.length
        tegnTekst(mål, m, a, innhold)
        break
      }
      default:
        mål.advarsler.add(`Postbeskrivelsen inneholder et tegneelement som ikke kan trykkes (${navn})`)
    }
  }
}

function lesAttributter(tekst: string): Record<string, string | undefined> {
  const ut: Record<string, string> = {}
  const par = /([a-zA-Z][a-zA-Z0-9-]*)="([^"]*)"/g
  let t: RegExpExecArray | null
  while ((t = par.exec(tekst))) ut[t[1]!] = t[2]!
  return ut
}

const tall = (v: string | undefined) => Number(v ?? 0) || 0

function talliste(v: string | undefined): number[] {
  return (v ?? '').match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? []
}

function gang(m: Matrise, n: Matrise): Matrise {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

/** `translate(x y)` og `rotate(grader cx cy)`, hver for seg eller etter hverandre. */
function transformasjon(tekst: string | undefined): Matrise {
  let m: Matrise = [1, 0, 0, 1, 0, 0]
  const ledd = /(translate|rotate)\(([^)]*)\)/g
  let t: RegExpExecArray | null
  while ((t = ledd.exec(tekst ?? ''))) {
    const v = talliste(t[2])
    if (t[1] === 'translate') {
      m = gang(m, [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0])
    } else {
      const r = ((v[0] ?? 0) * Math.PI) / 180
      const cx = v[1] ?? 0
      const cy = v[2] ?? 0
      const cos = Math.cos(r)
      const sin = Math.sin(r)
      m = gang(m, [cos, sin, -sin, cos, cx - cx * cos + cy * sin, cy - cx * sin - cy * cos])
    }
  }
  return m
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Bane {
  const k = 0.5522847498
  return [
    FLYTT, cx + rx, cy,
    KURVE, cx + rx, cy + k * ry, cx + k * rx, cy + ry, cx, cy + ry,
    KURVE, cx - k * rx, cy + ry, cx - rx, cy + k * ry, cx - rx, cy,
    KURVE, cx - rx, cy - k * ry, cx - k * rx, cy - ry, cx, cy - ry,
    KURVE, cx + k * rx, cy - ry, cx + rx, cy - k * ry, cx + rx, cy,
    LUKK,
  ]
}

/** Banedata med absolutte M, L, C, A og Z — det symbolene er skrevet med. */
function banedata(d: string): Bane {
  const ut: Bane = []
  const ledd = /([MLCAZ])([^MLCAZ]*)/gi
  let x = 0
  let y = 0
  let t: RegExpExecArray | null
  while ((t = ledd.exec(d))) {
    const v = talliste(t[2])
    switch (t[1]) {
      case 'M':
        for (let i = 0; i + 1 < v.length; i += 2) {
          ut.push(i === 0 ? FLYTT : LINJE, v[i]!, v[i + 1]!)
          x = v[i]!
          y = v[i + 1]!
        }
        break
      case 'L':
        for (let i = 0; i + 1 < v.length; i += 2) {
          ut.push(LINJE, v[i]!, v[i + 1]!)
          x = v[i]!
          y = v[i + 1]!
        }
        break
      case 'C':
        for (let i = 0; i + 5 < v.length; i += 6) {
          ut.push(KURVE, v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]!, v[i + 4]!, v[i + 5]!)
          x = v[i + 4]!
          y = v[i + 5]!
        }
        break
      case 'A':
        for (let i = 0; i + 6 < v.length; i += 7) {
          bue(x, y, v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]! !== 0, v[i + 4]! !== 0, v[i + 5]!, v[i + 6]!, ut)
          x = v[i + 5]!
          y = v[i + 6]!
        }
        break
      case 'Z':
      case 'z':
        ut.push(LUKK)
        break
    }
  }
  return ut
}

/**
 * En ellipsebue fra SVG, som Bézier-kurver.
 *
 * SVG oppgir buen ved endepunktene; for å dele den i kurver trengs senteret og
 * vinklene. Omregningen er den fra SVG-standardens vedlegg om buer.
 */
function bue(
  x1: number,
  y1: number,
  rxInn: number,
  ryInn: number,
  dreining: number,
  stor: boolean,
  medUret: boolean,
  x2: number,
  y2: number,
  ut: Bane,
): void {
  let rx = Math.abs(rxInn)
  let ry = Math.abs(ryInn)
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) {
    ut.push(LINJE, x2, y2)
    return
  }
  const phi = (dreining * Math.PI) / 180
  const cos = Math.cos(phi)
  const sin = Math.sin(phi)
  const dx = (x1 - x2) / 2
  const dy = (y1 - y2) / 2
  const xp = cos * dx + sin * dy
  const yp = -sin * dx + cos * dy
  // For små radier til å nå fram skaleres opp, slik standarden krever.
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry)
  if (lam > 1) {
    rx *= Math.sqrt(lam)
    ry *= Math.sqrt(lam)
  }
  const teller = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
  const nevner = rx * rx * yp * yp + ry * ry * xp * xp
  const k = (stor === medUret ? -1 : 1) * Math.sqrt(Math.max(0, teller / nevner))
  const cxp = (k * rx * yp) / ry
  const cyp = (-k * ry * xp) / rx
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2

  const start = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx)
  let spenn = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - start
  if (medUret && spenn < 0) spenn += 2 * Math.PI
  if (!medUret && spenn > 0) spenn -= 2 * Math.PI

  const deler = Math.max(1, Math.ceil(Math.abs(spenn) / (Math.PI / 2)))
  const steg = spenn / deler
  const h = (4 / 3) * Math.tan(steg / 4)
  const punkt = (v: number, tx: number, ty: number): [number, number] => {
    const px = rx * (Math.cos(v) + tx)
    const py = ry * (Math.sin(v) + ty)
    return [cx + cos * px - sin * py, cy + sin * px + cos * py]
  }
  for (let i = 0; i < deler; i++) {
    const a = start + i * steg
    const b = a + steg
    const k1 = punkt(a, -h * Math.sin(a), h * Math.cos(a))
    const k2 = punkt(b, h * Math.sin(b), -h * Math.cos(b))
    const ende = punkt(b, 0, 0)
    ut.push(KURVE, k1[0], k1[1], k2[0], k2[1], ende[0], ende[1])
  }
}

function avbild(bane: Bane, m: Matrise): Bane {
  const ut: Bane = []
  let i = 0
  while (i < bane.length) {
    const op = bane[i++]!
    ut.push(op)
    const par = op === KURVE ? 3 : op === LUKK ? 0 : 1
    for (let j = 0; j < par; j++) {
      const x = bane[i++]!
      const y = bane[i++]!
      ut.push(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5])
    }
  }
  return ut
}

function fargenummer(mål: SvgMål, verdi: string | undefined): number | null {
  if (!verdi || verdi === 'none' || verdi === 'transparent') return null
  if (/^#f{3}(f{3})?$/i.test(verdi) || verdi === 'white') return mål.hvit
  return mål.farge?.(verdi) ?? mål.svart
}

function tegnForm(
  mål: SvgMål,
  m: Matrise,
  a: Record<string, string | undefined>,
  lokal: Bane,
): void {
  const bane = avbild(lokal, m)
  // Uten oppgitt fyll er en SVG-form fylt svart; alle formene våre oppgir det.
  const fyll = fargenummer(mål, a.fill ?? '#000')
  if (fyll !== null) mål.liste.fyll(fyll, bane)

  const strek = fargenummer(mål, a.stroke)
  const bredde = tall(a['stroke-width']) * Math.hypot(m[0], m[1])
  if (strek === null || bredde <= 0) return
  const rund = a['stroke-linecap'] === 'round'
  const rundtHjørne = a['stroke-linejoin'] === 'round'
  const mønster = talliste(a['stroke-dasharray']).map((v) => v * Math.hypot(m[0], m[1]))
  mål.liste.strek(
    strek,
    mønster.length >= 2 ? stiplet(bane, mønster[0]!, mønster[1]!) : bane,
    bredde,
    rund ? ENDE_RUND : ENDE_BUTT,
    rundtHjørne ? HJØRNE_RUNDT : HJØRNE_GJÆRET,
  )
}

/** Stipler en rett linje. Bare merkinga mot mål er stiplet, og den er rett. */
function stiplet(bane: Bane, strek: number, mellomrom: number): Bane {
  if (bane.length !== 6 || strek <= 0 || mellomrom <= 0) return bane
  const [, x1, y1, , x2, y2] = bane as [number, number, number, number, number, number]
  const lengde = Math.hypot(x2 - x1, y2 - y1)
  const ut: Bane = []
  for (let s = 0; s < lengde; s += strek + mellomrom) {
    const t1 = s / lengde
    const t2 = Math.min(lengde, s + strek) / lengde
    ut.push(
      FLYTT, x1 + (x2 - x1) * t1, y1 + (y2 - y1) * t1,
      LINJE, x1 + (x2 - x1) * t2, y1 + (y2 - y1) * t2,
    )
  }
  return ut
}

/**
 * Hvor langt under midten av bokstavene grunnlinja ligger, som andel av
 * skriftstørrelsen. SVG-en ber om tekst midtstilt i høyden; PDF plasserer
 * teksten på grunnlinja.
 */
const MIDT_TIL_GRUNNLINJE = 0.36

function tegnTekst(
  mål: SvgMål,
  m: Matrise,
  a: Record<string, string | undefined>,
  innhold: string,
): void {
  const tekst = innhold
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
  if (!tekst.trim()) return
  const skala = Math.hypot(m[0], m[1])
  const størrelse = tall(a['font-size']) * skala
  const x = tall(a.x)
  // Større y er lenger ned i SVG, så grunnlinja ligger under midten.
  const y = tall(a.y) + (a['dominant-baseline'] === 'central' ? tall(a['font-size']) * MIDT_TIL_GRUNNLINJE : 0)
  const anker = a['text-anchor']
  mål.liste.tekst(fargenummer(mål, a.fill ?? '#000') ?? mål.svart, {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
    vinkel: 0,
    størrelse,
    linjeavstand: størrelse * 1.2,
    linjer: [tekst],
    fet: Number(a['font-weight'] ?? 400) >= 600,
    kursiv: a['font-style'] === 'italic',
    juster: anker === 'middle' ? 'midt' : anker === 'end' ? 'høyre' : 'venstre',
  })
}
