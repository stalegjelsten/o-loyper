/**
 * IOF-symbolene tegnet som SVG.
 *
 * Kilde: «International Specification for Control Descriptions – 2024».
 *
 * Postbeskrivelser leses som symboler, ikke som tekst — en o-løper kjenner
 * igjen formen på en kolle eller et stup raskere enn hen rekker å lese ordet.
 * Derfor tegnes rutene grafisk, slik de ser ut på en trykt postbeskrivelse.
 *
 * Alle symboler tegnes i et kvadrat på 100 × 100 enheter med senter i (50,50),
 * og bruker `currentColor`, slik at de arver farge fra omgivelsene.
 *
 * Formene er forenklet der detaljene ikke bærer mening — det viktige er at
 * hvert symbol er entydig og kjennbart i den størrelsen det vises i.
 */

import type { DescriptionBox } from './types'

/** Standard strektykkelse i symbolrutenettet. */
const S = 6

/** Retningsindeks 0–7, med klokka fra nord. */
export const RETNINGER = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
export type Retning = (typeof RETNINGER)[number]

export const RETNING_NAVN: Record<Retning, string> = {
  N: 'nord',
  NE: 'nordøst',
  E: 'øst',
  SE: 'sørøst',
  S: 'sør',
  SW: 'sørvest',
  W: 'vest',
  NW: 'nordvest',
}

/** Vinkel i grader for en retning, med 0 rett opp. */
export function retningGrader(retning: Retning): number {
  return RETNINGER.indexOf(retning) * 45
}

const rund = (n: number) => Math.round(n * 10) / 10

const linje = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w = S,
) =>
  `<line x1="${rund(x1)}" y1="${rund(y1)}" x2="${rund(x2)}" y2="${rund(y2)}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`

const bane = (d: string, fyll = 'none', w = S) =>
  `<path d="${d}" fill="${fyll}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`

const sirkel = (cx: number, cy: number, r: number, fyll = 'none', w = S) =>
  `<circle cx="${rund(cx)}" cy="${rund(cy)}" r="${r}" fill="${fyll}" stroke="currentColor" stroke-width="${w}"/>`

/** Fylt punkt — postenheten i kolonne C og G, og prikkmønstre ellers. */
const prikk = (cx: number, cy: number, r = 6) => sirkel(cx, cy, r, 'currentColor', 0)

const ellipse = (cx: number, cy: number, rx: number, ry: number, w = S) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="currentColor" stroke-width="${w}"/>`

/** Fylt polygon, oppgitt som par av x/y. */
const fyltPolygon = (punkter: number[][]) =>
  `<polygon points="${punkter.map((p) => p.map(rund).join(',')).join(' ')}" fill="currentColor"/>`

/** Likebeint fylt trekant med gitt senter, bredde og høyde. */
const fyltTrekant = (cx: number, cy: number, b: number, h: number) =>
  fyltPolygon([
    [cx, cy - h / 2],
    [cx + b / 2, cy + h / 2],
    [cx - b / 2, cy + h / 2],
  ])

/**
 * Bølgelinje — vannflaten i sjø-, pytt-, vannhull-, brønn- og vanntanksymbolene.
 * Ekte sinusform med vekselvis bølgetopp og bølgedal, slik IOF-normen tegner vann.
 */
const bølge = (x1: number, x2: number, y: number, halvbølger = 5, amp = 10, w = 5) => {
  const s = (x2 - x1) / halvbølger
  let d = `M${rund(x1)} ${rund(y + 4)} L${rund(x1)} ${rund(y)}`
  for (let i = 0; i < halvbølger; i++) {
    const a = x1 + i * s
    const retning = i % 2 === 0 ? -1 : 1
    d += ` C${rund(a)} ${rund(y + amp * retning)} ${rund(a + s)} ${rund(y + amp * retning)} ${rund(a + s)} ${rund(y)}`
  }
  d += ` L${rund(x2)} ${rund(y + 4)}`
  return bane(d, 'none', w)
}

/** Enhetsvektor langs og på tvers av en strekning. */
const akser = (x1: number, y1: number, x2: number, y2: number) => {
  const len = Math.hypot(x2 - x1, y2 - y1)
  const ux = (x2 - x1) / len
  const uy = (y2 - y1) / len
  return { len, ux, uy, nx: -uy, ny: ux }
}

/** Slyngende vannløp, brukt av bekk, grøft og kilde. */
const slyng = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  amp = 12,
  bukter = 5,
  w = 6,
) => {
  const { len, ux, uy, nx, ny } = akser(x1, y1, x2, y2)
  const s = len / bukter
  let d = `M${rund(x1)} ${rund(y1)}`
  for (let i = 0; i < bukter; i++) {
    const side = i % 2 === 0 ? 1 : -1
    const a = i * s
    const c1x = x1 + ux * (a + s * 0.1) + nx * amp * side
    const c1y = y1 + uy * (a + s * 0.1) + ny * amp * side
    const c2x = x1 + ux * (a + s * 0.9) + nx * amp * side
    const c2y = y1 + uy * (a + s * 0.9) + ny * amp * side
    d += ` C${rund(c1x)} ${rund(c1y)} ${rund(c2x)} ${rund(c2y)} ${rund(x1 + ux * (a + s))} ${rund(y1 + uy * (a + s))}`
  }
  return bane(d, 'none', w)
}

/** Prikker jevnt fordelt langs en rett strekning. */
const prikkelinje = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  antall: number,
  r = 3.4,
) =>
  Array.from({ length: antall }, (_, i) => {
    const t = antall === 1 ? 0.5 : i / (antall - 1)
    return prikk(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, r)
  }).join('')

/** Prikker jevnt fordelt rundt en sirkel. */
const prikkering = (cx: number, cy: number, r: number, antall: number, pr = 3.4) =>
  Array.from({ length: antall }, (_, i) => {
    const a = (i * 2 * Math.PI) / antall - Math.PI / 2
    return prikk(cx + r * Math.cos(a), cy + r * Math.sin(a), pr)
  }).join('')

/** Stråler ut fra et punkt, eventuelt med et åpent midtfelt. */
const stråler = (
  cx: number,
  cy: number,
  antall: number,
  rIndre: number,
  rYtre: number,
  w = 5,
) =>
  Array.from({ length: antall }, (_, i) => {
    const a = (i * 2 * Math.PI) / antall - Math.PI / 2
    return linje(
      cx + rIndre * Math.cos(a),
      cy + rIndre * Math.sin(a),
      cx + rYtre * Math.cos(a),
      cy + rYtre * Math.sin(a),
      w,
    )
  }).join('')

/**
 * Symboltegninger per IOF-referanse (2024-nummerering, felles for ISOM og ISSprOM).
 */
const TEGNINGER: Record<string, string> = {
  // --- Kolonne C: hvilket av flere like objekter ---
  // 0.1 og 0.2 er retningspiler og tegnes egne, se pilSymbol().
  // Prikken sitter på den streken som er «den ene» av de to like objektene.
  '0.3': linje(20, 34, 80, 34) + linje(20, 66, 80, 66) + prikk(50, 34, 8),
  '0.4': linje(20, 34, 80, 34) + linje(20, 66, 80, 66) + prikk(50, 66, 8),
  '0.5':
    linje(26, 22, 26, 78) + linje(50, 22, 50, 78) + linje(74, 22, 74, 78) + prikk(50, 50, 8),

  // --- Kolonne D, landformer ---
  // Platå (terrasse): skråningen til venstre, og den flate hylla som buler ut til høyre.
  '1.1':
    bane('M20 85 C25 65 25 35 20 15') +
    bane('M34 85 C35 80 35 74 50 73 C65 72 75 73.5 75 50 C75 26.5 65 28 50 27 C35 26 35 20 34 15'),
  // Rygg (tunge): samme skråning, men en smal nese som stikker lenger ut.
  '1.2':
    bane('M15 85 C20 65 20 35 15 15') +
    bane('M29 85 C31.5 71 30 61.5 45 60.5 C60 59.5 85 63.5 85 50 C85 36.5 60 40.5 45 39.5 C30 38.5 31.5 29 29 15'),
  // Søkk: motsatt av rygg — klokkeform med føtter som svinger utover.
  '1.3': bane('M15 85 C29 86.5 31 70 32 55 C33 40 36.5 15 50 15 C63.5 15 67 40 68 55 C69 70 71 86.5 85 85'),
  // Jordskråning: bue som krummer nedover med fire tagger under.
  '1.4':
    bane('M15 40 C35 55 65 55 85 40') +
    [
      [22.5, 45.5, 17.5, 56.5],
      [40, 52.5, 37.5, 64.5],
      [60, 52.5, 62.5, 64.5],
      [77.5, 45.5, 82.5, 56.5],
    ]
      .map(([x1, y1, x2, y2]) => linje(x1, y1, x2, y2, 5.5))
      .join(''),
  // Sandtak / grustak: nesten lukket grop med tagger inn mot midten.
  '1.5':
    bane('M28 80 C12 64 14 24 50 24 C86 24 88 64 72 80') +
    [
      [42, 27, 46, 44],
      [58, 27, 54, 44],
      [24, 60, 38, 57],
      [76, 60, 62, 57],
    ]
      .map(([x1, y1, x2, y2]) => linje(x1, y1, x2, y2, 5))
      .join(''),
  // Jordvoll: vannrett linje med fire tverrstreker, litt lengre i midten.
  '1.6':
    linje(15, 50, 85, 50) +
    linje(26, 41.5, 26, 58.5) +
    linje(42, 37.5, 42, 62.5) +
    linje(58, 37.5, 58, 62.5) +
    linje(74, 41.5, 74, 58.5),
  // Erosjonskløft: smal omvendt V.
  '1.7': bane('M30 85 L50 15 L70 85'),
  // Fure (liten erosjonsgrøft): går skrått fra oppe til venstre mot nede til høyre,
  // med fem prikker mellom to parallelle kanter.
  '1.8':
    linje(39.5, 19.5, 80.5, 60.5) +
    linje(19.5, 39.5, 60.5, 80.5) +
    prikkelinje(30, 30, 70, 70, 5, 3.8),
  '1.9': ellipse(50, 50, 35, 23),
  // Høydepunkt: forstørret prikk etter IOF 2018/2024 (r = 15 i 100×100).
  '1.10': prikk(50, 50, 15),
  '1.11': bane('M34 20 C46 32 46 68 34 80') + bane('M66 20 C54 32 54 68 66 80'),
  // Senkning: ellipse med korte tagger inn fra venstre og høyre kant.
  '1.12': ellipse(50, 50, 35, 23) + linje(15, 50, 35, 50) + linje(65, 50, 85, 50),
  '1.13': bane('M24 28 C24 80 76 80 76 28'),
  '1.14': bane('M26 24 L50 80 L74 24'),
  // Bruddfelt (ujevnt terreng): tre små groper (to oppe, én nede).
  '1.15':
    bane('M17.5 25 C12.5 35 19.5 43.5 27.5 43.5 C35.5 43.5 42.5 35 37.5 25') +
    bane('M62.5 25 C57.5 35 64.5 43.5 72.5 43.5 C80.5 43.5 87.5 35 82.5 25') +
    bane('M40 60 C35 70 42 78.5 50 78.5 C58 78.5 65 70 60 60'),
  '1.16': stråler(50, 50, 8, 0, 33, 5.5),

  // --- Kolonne D, stein og berg ---
  // Stup: rett overkant med fire nedoverpekende tagger (ytterkantene flukter).
  '2.1':
    bane('M15 60 L15 40 L85 40 L85 60') +
    linje(38.3, 40, 38.3, 60) +
    linje(61.7, 40, 61.7, 60),
  '2.2': fyltPolygon([
    [50, 15],
    [68, 85],
    [32, 85],
  ]),
  // Hule: bergveggen som bue, med åpningen som en kile inn i veggen.
  '2.3': bane('M60 12 C44 32 44 68 60 88') + linje(32, 50, 84, 34) + linje(32, 50, 84, 66),
  '2.4': fyltTrekant(50, 52, 56, 50),
  '2.5':
    fyltTrekant(28, 30, 26, 23) +
    fyltTrekant(72, 30, 26, 23) +
    fyltTrekant(50, 52, 22, 20) +
    fyltTrekant(28, 74, 26, 23) +
    fyltTrekant(72, 74, 26, 23),
  '2.6':
    fyltPolygon([
      [36, 24],
      [64, 74],
      [8, 74],
    ]) +
    fyltPolygon([
      [68, 40],
      [92, 74],
      [44, 74],
    ]),
  // Steingrunn: 5 × 5 prikker.
  '2.7': [20, 35, 50, 65, 80]
    .flatMap((y) => [20, 35, 50, 65, 80].map((x) => prikk(x, y, 3.6)))
    .join(''),
  '2.8': stråler(50, 50, 8, 12, 33, 5),
  // Smal passasje: to bergvegger med tydelig åpning imellom.
  '2.9': bane('M27.5 85 L40 85 L40 15 L27.5 15') + bane('M72.5 85 L60 85 L60 15 L72.5 15'),
  '2.10': bane('M17.5 25 L32.5 25 L32.5 75 L67.5 75 L67.5 25 L82.5 25'),

  // --- Kolonne D, vann og myr ---
  '3.1': ellipse(50, 50, 36, 24) + bølge(30.5, 69.5, 50, 3, 10, 5),
  '3.2': bane('M30 45 C20 65 34 83 50 83 C66 83 80 65 70 45') + bølge(17.5, 82.5, 22.5, 5, 10, 5),
  '3.3': bane('M30 45 L50 85 L70 45') + bølge(17.5, 82.5, 22.5, 5, 10, 5),
  // Bekk: jevnt slyngende vannløp på skrå over hele ruta.
  '3.4': slyng(16, 16, 84, 84, 12, 6, 6),
  // Liten kanal / grøft: slyngende løp med tre oppdelte kantstreker på hver side.
  '3.5':
    slyng(23, 23, 77, 77, 9.5, 5, 5) +
    linje(34, 10, 47.5, 23.5, 5) +
    linje(55, 31, 69, 45, 5) +
    linje(76.5, 52.5, 90, 66, 5) +
    linje(10, 34, 23.5, 47.5, 5) +
    linje(31, 55, 45, 69, 5) +
    linje(52.5, 76.5, 66, 90, 5),
  '3.6': prikkelinje(22, 24, 78, 76, 5, 3.8),
  // Myr: fem vannrette streker, bredest på midten.
  '3.7': [
    [34, 66, 18],
    [26, 74, 34],
    [18, 82, 50],
    [26, 74, 66],
    [34, 66, 82],
  ]
    .map(([x1, x2, y]) => linje(x1, y, x2, y))
    .join(''),
  // Fast mark i myr: fem rader der de tre midterste brytes av det tørre feltet.
  '3.8':
    linje(15, 18, 85, 18) +
    linje(15, 34, 35, 34) +
    linje(65, 34, 85, 34) +
    linje(15, 50, 28, 50) +
    linje(72, 50, 85, 50) +
    linje(15, 66, 35, 66) +
    linje(65, 66, 85, 66) +
    linje(15, 82, 85, 82),
  '3.9': sirkel(50, 37.5, 22) + bølge(30.5, 69.5, 75, 3, 10, 5),
  '3.10':
    bane('M45 25 C31 4 4 31 25 45') +
    slyng(33, 33, 82, 82, 10, 4, 6),
  '3.11': bane('M25 45 L25 75 L75 75 L75 45 Z') + bølge(17.5, 82.5, 22.5, 5, 10, 5),

  // --- Kolonne D, vegetasjon ---
  '4.1': bane('M50 18 L82 50 L50 82 L18 50 Z'),
  '4.2': [
    [50, 18],
    [61, 29],
    [72, 40],
    [82, 50],
    [72, 61],
    [61, 72],
    [50, 82],
    [39, 72],
    [28, 61],
    [18, 50],
    [28, 39],
    [39, 28],
  ]
    .map(([x, y]) => prikk(x, y, 3.6))
    .join(''),
  // Skogshjørne: en spiss av skog som stikker ut i det åpne.
  '4.3': bane('M14 50 L50 14 L50 50 L86 50 L50 86 Z'),
  '4.4': prikkering(50, 50, 29, 12, 3.6),
  // Tett vegetasjon: et skrått rutenett, tettere enn kolonne E-gjengrodd.
  '4.5': [-16, 0, 16]
    .flatMap((d) => [
      linje(24 + d, 24 - d, 76 + d, 76 - d, 5.5),
      linje(76 - d, 24 - d, 24 - d, 76 - d, 5.5),
    ])
    .join(''),
  // Vegetasjonsstripe: buskene på rekke, med løpet brutt mellom dem.
  '4.6':
    [
      [18, 82, 26, 74],
      [40, 60, 44, 56],
      [56, 44, 60, 40],
      [74, 26, 82, 18],
    ]
      .map(([x1, y1, x2, y2]) => linje(x1, y1, x2, y2, 5))
      .join('') +
    [
      [33, 67],
      [50, 50],
      [67, 33],
    ]
      .map(([x, y]) => sirkel(x, y, 9.5, 'none', 5))
      .join(''),
  '4.7': prikkelinje(24, 20, 74, 50, 5, 3.6) + prikkelinje(24, 80, 74, 50, 5, 3.6),
  // Treklynge: to spisse kroner på hver sin stamme.
  '4.8':
    bane('M20 67.5 L38.5 15 L50 47.5 L61.5 15 L80 67.5 Z') +
    linje(38.5, 67.5, 38.5, 85) +
    linje(61.5, 67.5, 61.5, 85),
  '4.9': bane('M31.5 67.5 L50 15 L68.5 67.5 Z') + linje(50, 67.5, 50, 85),
  '4.10': sirkel(50, 50, 28) + linje(30, 30, 70, 70) + linje(70, 30, 30, 70),

  // --- Kolonne D, menneskelaget ---
  '5.1': linje(20, 80, 80, 20, 8),
  '5.2': [
    [18, 82, 34, 66],
    [42, 58, 58, 42],
    [66, 34, 82, 18],
  ]
    .map(([x1, y1, x2, y2]) => linje(x1, y1, x2, y2, 6.5))
    .join(''),
  // Branngate / råk: to prikkede løp.
  '5.3': prikkelinje(14, 72, 64, 22, 6, 3.6) + prikkelinje(36, 86, 86, 36, 6, 3.6),
  // Bro: to kanter som fører over det underliggende objektet.
  '5.4': bane('M16 62 L32 62 L62 32 L62 16') + bane('M38 84 L38 68 L68 38 L84 38'),
  '5.5':
    linje(16, 84, 84, 16) +
    [
      [32, 68],
      [50, 50],
      [68, 32],
    ]
      .map(([x, y]) => linje(x - 14, y - 14, x + 14, y + 14))
      .join(''),
  // Kraftmast: kraftledning med sirkel rundt midttverrstreken.
  '5.6':
    linje(14, 86, 86, 14, 5) +
    linje(62.5, 22.5, 77.5, 37.5, 5) +
    linje(22.5, 62.5, 37.5, 77.5, 5) +
    linje(42.5, 42.5, 57.5, 57.5, 5) +
    sirkel(50, 50, 19, 'none', 5),
  // Tunnel: to parallelle streker med vinkler som peker inn fra oversiden og undersiden.
  '5.7':
    linje(17.5, 35, 82.5, 35) +
    linje(17.5, 65, 82.5, 65) +
    bane('M37.5 17.5 L50 35 L62.5 17.5') +
    bane('M37.5 82.5 L50 65 L62.5 82.5'),
  '5.8':
    linje(20, 80, 80, 20, 5) +
    [
      [32, 68],
      [50, 50],
      [68, 32],
    ]
      .map(([x, y]) => prikk(x, y, 9))
      .join(''),
  // Gjerde: skrålinje med fire loddrette tagger nedover, fra begge endepunktene og imellom.
  '5.9':
    linje(25, 65, 75, 15) +
    linje(25, 65, 25, 85) +
    linje(41.7, 48.3, 41.7, 68.3) +
    linje(58.3, 31.7, 58.3, 51.7) +
    linje(75, 15, 75, 35),
  '5.10':
    linje(14, 50, 38, 50) +
    linje(62, 50, 86, 50) +
    linje(38, 18, 38, 82) +
    linje(62, 18, 62, 82),
  '5.11': `<rect x="22" y="22" width="56" height="56" fill="currentColor"/>`,
  '5.12':
    `<rect x="20" y="20" width="60" height="60" fill="none" stroke="currentColor" stroke-width="6"/>` +
    [62, 85, 108, 131]
      .map((k) => linje(Math.max(20, k - 80), Math.min(80, k - 20), Math.min(80, k - 20), Math.max(20, k - 80), 5))
      .join(''),
  // Ruin: bygningens hjørner står igjen.
  '5.13': [
    'M20 40 L20 20 L40 20',
    'M60 20 L80 20 L80 40',
    'M80 60 L80 80 L60 80',
    'M40 80 L20 80 L20 60',
  ]
    .map((d) => bane(d))
    .join(''),
  // Rørledning: skråstrek med tre rette vinkelhaker som peker opp-høyre.
  '5.14':
    linje(21, 79, 85, 15) +
    bane('M15 65 L35 65 L35 85') +
    bane('M35 45 L55 45 L55 65') +
    bane('M55 25 L75 25 L75 45'),
  '5.15': linje(20, 22, 80, 22) + linje(50, 22, 50, 82),
  '5.16': bane('M28 82 L28 22 L72 22'),
  '5.17': sirkel(50, 50, 29) + prikk(50, 50, 9),
  '5.18': bane('M50 84 L50 20 M33 37 L50 20 L67 37') + linje(28, 84, 72, 84),
  '5.19': sirkel(50, 50, 31) + bane('M50 22 L74 66 L26 66 Z', 'none', 5.5),
  '5.20': bane('M50 18 L68 78 L32 78 Z') + linje(20, 78, 80, 78),
  '5.21': linje(20, 24, 80, 24) + linje(30, 24, 30, 80) + linje(70, 24, 70, 80),
  '5.22': bane('M18 80 L35 80 L35 63 L52 63 L52 46 L69 46 L69 29 L84 29'),
  // Forbudt område: fembladet blomst med midtprikk innenfor ramme (IOF 2018/2024).
  '5.23':
    `<rect x="15" y="15" width="70" height="70" fill="none" stroke="currentColor" stroke-width="6"/>` +
    bane(
      'M50 68.5 C46.2 71.7 40.5 76.8 34.4 72.4 C28.4 68 31.5 61 33.4 56.4 C29.1 53.8 22.5 49.9 24.8 42.8 C27.1 35.7 34.7 36.5 39.7 36.8 C40.9 32 42.5 24.5 50 24.5 C57.5 24.5 59.1 32 60.3 36.8 C65.3 36.5 72.9 35.7 75.2 42.8 C77.5 49.9 70.9 53.8 66.6 56.4 C68.5 61 71.6 68 65.6 72.4 C59.5 76.8 53.8 71.7 50 68.5 Z',
      'none',
      5,
    ) +
    prikk(50, 51, 6),
  // Jernbane / sporvei (nytt symbol i IOF 2024): to parallelle skinner med seks sviller
  // som stikker tydelig ut på begge sider.
  '5.24':
    linje(27.5, 83.9, 87.3, 33.7, 5) +
    linje(12.7, 66.3, 72.5, 16.1, 5) +
    linje(37.3, 85.4, 12.9, 56.3, 5) +
    linje(47.3, 77.1, 22.9, 48, 5) +
    linje(57.2, 68.7, 32.8, 39.6, 5) +
    linje(67.2, 60.4, 42.8, 31.3, 5) +
    linje(77.2, 52, 52.7, 22.9, 5) +
    linje(87.1, 43.7, 62.7, 14.6, 5),

  // --- Spesielle objekter ---
  '6.1': linje(24, 24, 76, 76, 6.5) + linje(76, 24, 24, 76, 6.5),
  '6.2': sirkel(50, 50, 29, 'none', 6.5),

  // --- Kolonne E: utseende ---
  '8.1': bane('M18 58 C35 42 65 42 82 58'),
  '8.2': bane('M18 42 C35 58 65 58 82 42'),
  '8.3': bane('M20 20 C32 20 36 28 36 44 L36 62 C36 82 64 82 64 62 L64 44 C64 28 68 20 80 20'),
  '8.4':
    [26, 42, 58, 74].map((x) => linje(x, 18, x, 82, 4.8)).join('') +
    [26, 42, 58, 74].map((y) => linje(18, y, 82, y, 4.8)).join(''),
  // Åpen: prikkene ligger som en ramme, ikke som et fylt felt.
  '8.5':
    [22, 40.7, 59.3, 78].flatMap((x) => [prikk(x, 22, 3.8), prikk(x, 78, 3.8)]).join('') +
    [40.7, 59.3].flatMap((y) => [prikk(22, y, 3.8), prikk(78, y, 3.8)]).join(''),
  '8.6': fyltTrekant(30, 38, 24, 22) + fyltTrekant(70, 38, 24, 22) + fyltTrekant(50, 66, 24, 22),
  // Bløt: tre korte vannrette streker i midten (smalere enn myr-symbolet 3.7).
  '8.7': [32.5, 50, 67.5].map((y) => linje(35, y, 65, y)).join(''),
  // Sandete: mange små korn, tettere enn «åpen».
  '8.8': [20, 31, 42, 53, 64, 75]
    .flatMap((y, r) =>
      [20, 31, 42, 53, 64, 75].map((x, c) => prikk(x + (r % 2 ? 4 : 0) + (c % 3), y + (c % 2 ? 3 : 0), 2.4)),
    )
    .join(''),
  // Bartre: todelt gran-silhuett (to trekanter oppå hverandre + stamme).
  '8.9':
    bane('M50 15 L32.5 42.5 L67.5 42.5 Z') +
    bane('M41.5 45 L30 67.5 L70 67.5 L58.5 45') +
    linje(50, 68, 50, 85),
  // Løvtre: femfliket løvkrone på stamme.
  '8.10':
    bane(
      'M50 60 C57.5 84 85.5 64.5 64.3 49.6 C90 50.2 79.6 17 58.8 32.9 C67.4 9 32.6 9 41.2 32.9 C20.4 17 10 50.2 35.7 49.6 C14.5 64.5 42.5 84 50 60',
      'none',
      5.5,
    ) + bane('M50 60 C50 70 50 80 53.5 85', 'none', 5.5),
  // Nedfallen: bue opp og framover med pilspiss ned mot høyre.
  '8.11':
    bane('M20 80 C21 46 16.5 28 27.5 21 C37.5 15 59 40 80 65') +
    bane('M60 65 L80 65 L80 45'),

  // --- Kolonne F: kombinasjoner ---
  '10.1': linje(20, 20, 80, 80) + linje(80, 20, 20, 80),
  '10.2': linje(22.5, 85, 77.5, 15) + linje(50, 50, 22.5, 15),

  // --- Kolonne H: annen informasjon ---
  '13.1': `<rect x="38" y="18" width="24" height="64" fill="currentColor"/><rect x="18" y="38" width="64" height="24" fill="currentColor"/>`,
  // Væskepost: drikkebeger med oval åpning og avrundet bunn.
  '13.2':
    ellipse(50, 22.5, 30, 7.5) +
    linje(20, 22.5, 30, 80) +
    linje(80, 22.5, 70, 80) +
    bane('M30 80 C30 84 39 85 50 85 C61 85 70 84 70 80'),
  '13.3':
    prikk(50, 22, 10) +
    linje(50, 32, 50, 56) +
    linje(50, 56, 35, 84) +
    linje(50, 56, 65, 84) +
    linje(28, 48, 50, 40) +
    linje(50, 40, 72, 48),
}

/**
 * Retningspilene i kolonne C: 0.1 peker rett i en himmelretning, 0.2 peker
 * diagonalt. I praksis er det samme pil, rotert.
 */
function pilSymbol(grader: number): string {
  return `<g transform="rotate(${grader} 50 50)">${bane('M50 82 L50 20 M33 37 L50 20 L67 37')}</g>`
}

/**
 * Symboler som roteres etter himmelretning: postens plassering i kolonne G,
 * og svingen i kolonne F.
 *
 * Grunnformen her er alltid retningen rett nord. Normen illustrerer disse
 * symbolene i hver sin retning, så tegningene under er de illustrasjonene
 * dreid tilbake til nord. Endrer du en av dem, kontroller mot normen ved å
 * rendre den retningen den er avbildet i — ellers peker ikonet én vei og
 * teksten en annen:
 *
 *   11.1 sving (vest) · 12.1 siden (nordøst) · 12.2 kanten (sørøst)
 *   12.3 delen (vest) · 12.4 hjørnet innside (øst) · 12.5 hjørnet utside (sør)
 *   12.6 spissen (sørvest) · 12.7 enden (nordvest) · 12.12 foten (nordøst)
 */
const ROTERBARE: Record<string, string> = {
  // Kolonne F — sving på et linjeobjekt (avrundet 90°-sving).
  '11.1': bane('M15 67.5 L38.3 37.5 C46.1 27.5 53.9 27.5 61.7 37.5 L85 67.5'),

  // Kolonne G — postenheten sitter der prikken står.
  '12.1': sirkel(50, 60, 26, 'none', 5.5) + prikk(50, 17.5, 6.5),
  '12.2': sirkel(50, 54, 26, 'none', 5.5) + linje(50, 14, 50, 36, 5.5),
  '12.3': sirkel(50, 50, 29, 'none', 5.5) + prikk(50, 32, 6.5),
  // 12.4 og 12.5 er rette vinkler (90°), som tydelig skiller hjørne fra spissen (12.6).
  '12.4': bane('M17.5 57.5 L50 25 L82.5 57.5', 'none', 5.5) + prikk(50, 44, 6.5),
  '12.5': bane('M17.5 70 L50 37.5 L82.5 70', 'none', 5.5) + prikk(50, 22.5, 6.5),
  // 12.6 er en symmetrisk spiss vinkel med prikken ytterst i spissen.
  '12.6': bane('M35 82.5 L50 35 L65 82.5', 'none', 5.5) + prikk(50, 20, 6.5),
  '12.7': linje(50, 84, 50, 20, 5.5) + linje(36, 20, 64, 20, 5.5),
}

/**
 * 12.12 (foten, med retning): i IOF-normen står L-merket alltid rett opp
 * (som i 12.11) og flyttes rundt sirkelen i himmelretningen — det roteres ikke.
 * Hvert innslag er [sirkelCx, sirkelCy, lVenstre, lTopp].
 */
const FOT_RETNING: Record<Retning, [number, number, number, number]> = {
  N: [50, 65, 45, 10],
  NE: [40, 60, 70, 15],
  E: [37.5, 50, 75, 40],
  SE: [40, 40, 70, 65],
  S: [50, 35, 45, 70],
  SW: [60, 40, 17.5, 65],
  W: [62.5, 50, 12.5, 40],
  NW: [60, 60, 17.5, 15],
}

function fotRetningSymbol(retning: Retning): string {
  const [cx, cy, lx, ly] = FOT_RETNING[retning]
  return sirkel(cx, cy, 25, 'none', 5) + bane(`M${lx} ${ly} L${lx} ${ly + 20} L${lx + 12.5} ${ly + 20}`, 'none', 5)
}

/** Kolonne G-symboler uten retning. */
const G_FASTE: Record<string, string> = {
  '12.8': linje(32, 20, 32, 80) + linje(68, 20, 68, 80) + prikk(50, 26, 7),
  '12.9': linje(32, 20, 32, 80) + linje(68, 20, 68, 80) + prikk(50, 74, 7),
  '12.10': bane('M30 84 L30 40 L70 40 L70 84') + prikk(50, 20, 7),
  '12.11': bane('M28 20 L28 76 L76 76') + prikk(52, 58, 7),
  '12.13': bane('M26 78 L26 32 L74 32 L74 78') + prikk(50, 60, 7),
  '12.14': linje(18, 30, 82, 30) + linje(18, 70, 82, 70) + prikk(50, 50, 7),
}

/** Skiller en referanse som "0.1SE" i grunnkode og retning. */
export function delRef(ref: string): { base: string; retning?: Retning } {
  const m = /^(\d+\.\d+)([NSEW]{1,2})?$/.exec(ref.trim())
  if (!m) return { base: ref.trim() }
  const retning = m[2] && RETNINGER.includes(m[2] as Retning) ? (m[2] as Retning) : undefined
  if (m[2] && !retning) return { base: ref.trim() }
  return { base: m[1]!, retning }
}

/** Om symbolet i denne kolonnen tar en himmelretning. */
export function harRetning(box: DescriptionBox, base: string): boolean {
  if (box === 'C') return base === '0.1' || base === '0.2'
  if (box === 'G' && base === '12.12') return true
  if (box === 'F' || box === 'G') return base in ROTERBARE
  return false
}

/**
 * SVG-innmaten for et symbol, uten ytre `<svg>`-element.
 * Returnerer null når koden ikke er kjent.
 */
export function symbolSvg(box: DescriptionBox, ref: string): string | null {
  const { base, retning } = delRef(ref)

  if (box === 'C' && (base === '0.1' || base === '0.2')) {
    // 0.1 peker rett nord/sør/øst/vest, 0.2 peker diagonalt. Uten oppgitt
    // retning viser vi symbolets grunnform, slik normen illustrerer den.
    const standard = base === '0.1' ? 'N' : 'SE'
    return pilSymbol(retningGrader(retning ?? standard))
  }

  if (box === 'G' && base === '12.12') {
    return fotRetningSymbol(retning ?? 'N')
  }

  if ((box === 'F' || box === 'G') && base in ROTERBARE) {
    const grader = retning ? retningGrader(retning) : 0
    return `<g transform="rotate(${grader} 50 50)">${ROTERBARE[base]}</g>`
  }

  if (box === 'G' && base in G_FASTE) return G_FASTE[base]

  return TEGNINGER[base] ?? null
}

/** Alle symboler som er gyldige i en kolonne, i standardens rekkefølge. */
export function symbolerFor(box: DescriptionBox): string[] {
  const iOmrade = (fra: number, til: number) =>
    Object.keys(TEGNINGER)
      .filter((k) => {
        const gruppe = Number(k.split('.')[0])
        return gruppe >= fra && gruppe <= til
      })
      .sort(sorterRef)

  switch (box) {
    case 'C':
      return ['0.1', '0.2', '0.3', '0.4', '0.5']
    case 'D':
      return iOmrade(1, 6)
    case 'E':
      // Kolonne E tar både utseende og et eventuelt objekt nummer to.
      return [...iOmrade(8, 8), ...iOmrade(1, 6)]
    case 'F':
      return ['10.1', '10.2', '11.1']
    case 'G':
      return [
        ...Object.keys(ROTERBARE).filter((k) => k.startsWith('12.')),
        '12.12',
        ...Object.keys(G_FASTE),
      ].sort(sorterRef)
    case 'H':
      return iOmrade(13, 13)
    default:
      return []
  }
}

function sorterRef(a: string, b: string): number {
  const [a1, a2] = a.split('.').map(Number)
  const [b1, b2] = b.split('.').map(Number)
  return a1 - b1 || a2 - b2
}
