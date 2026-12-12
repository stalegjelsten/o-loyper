// Bygger app-ikonet: én kilde til geometrien, flere utgaver ut.
//
// Motivet er løypepåtrykket fra kartnormen — startpost, to poster og strekkene
// mellom dem — som en orienterer kjenner igjen på et halvt blikk. Hvitt på
// magenta framfor magenta på hvitt, slik at ikonet også står fram mot et lyst
// bakgrunnsbilde på hjemskjermen.
//
//   node scripts/build-icons.mjs
//
// Krever rsvg-convert (brew install librsvg). Utdataene sjekkes inn, så
// skriptet trengs bare når motivet endres.

import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url))

// --- Geometri ---------------------------------------------------------------

const CANVAS = 512
const START = { x: 136, y: 378 }
const POSTER = [
  { x: 192, y: 148 },
  { x: 374, y: 322 },
]
const R_POST = 58
const R_START = 60 // omkrets-radius for trekanten
const STROKE = 25
const LUFT = STROKE / 2 + 7 // opphold mellom strek og symbol

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y })
const lengde = (v) => Math.hypot(v.x, v.y)
const enhet = (v) => ({ x: v.x / lengde(v), y: v.y / lengde(v) })
const langs = (p, u, d) => ({ x: p.x + u.x * d, y: p.y + u.y * d })
const tall = (n) => Math.round(n * 10) / 10

// Strekket stopper mot symbolkantene, slik påtrykket skal tegnes.
function strekk(a, ra, b, rb) {
  const u = enhet(sub(b, a))
  const p = langs(a, u, ra + LUFT)
  const q = langs(a, u, lengde(sub(b, a)) - rb - LUFT)
  return `M${tall(p.x)} ${tall(p.y)} ${tall(q.x)} ${tall(q.y)}`
}

// Likesidet trekant med spissen mot første post.
function trekant(c, r, mot) {
  const a0 = Math.atan2(mot.y - c.y, mot.x - c.x)
  const hjørner = [0, 1, 2].map((i) => {
    const a = a0 + (i * 2 * Math.PI) / 3
    return `${tall(c.x + r * Math.cos(a))} ${tall(c.y + r * Math.sin(a))}`
  })
  return `M${hjørner.join(' ')}Z`
}

const figurer = [
  strekk(START, R_START, POSTER[0], R_POST),
  strekk(POSTER[0], R_POST, POSTER[1], R_POST),
  trekant(START, R_START, POSTER[0]),
]

// --- Utsnitt ----------------------------------------------------------------

// Hvor langt fra midten motivet strekker seg, medregnet symbolradius og halve
// strektykkelsen.
const midten = { x: CANVAS / 2, y: CANVAS / 2 }
const rekkevidde =
  Math.max(...[...POSTER, START].map((p) => lengde(sub(p, midten)))) +
  Math.max(R_POST, R_START) +
  STROKE / 2

// Vanlig ikon: motivet fyller mest mulig, med luft nok til at det ikke ser
// avskåret ut i nettleserens fanelinje.
const SKALA_VANLIG = 1.1
// Maskable: Android kan klippe alt utenfor en sirkel med radius 40 % av bredden,
// så hele motivet må ligge innenfor den.
const SKALA_MASKABLE = (0.4 * CANVAS) / rekkevidde

function svg(skala, { bakgrunn = true } = {}) {
  const t =
    skala === 1 ? '' : ` transform="translate(${CANVAS / 2} ${CANVAS / 2}) scale(${tall(skala)
      }) translate(${-CANVAS / 2} ${-CANVAS / 2})"`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS} ${CANVAS}" role="img" aria-label="Løypelegging">
  <!-- Bygget av scripts/build-icons.mjs — endre motivet der, ikke her. -->
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#9427c2" />
      <stop offset="1" stop-color="#6a1490" />
    </linearGradient>
  </defs>
${bakgrunn ? `  <rect width="${CANVAS}" height="${CANVAS}" fill="url(#bg)" />\n` : ''}\
  <g${t} fill="none" stroke="#ffffff" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">
${figurer.map((d) => `    <path d="${d}" />`).join('\n')}
${POSTER.map((p) => `    <circle cx="${p.x}" cy="${p.y}" r="${R_POST}" />`).join('\n')}
  </g>
</svg>
`
}

// --- Skriv ------------------------------------------------------------------

mkdirSync(PUBLIC, { recursive: true })

// Denne serveres som den er: manifestet og favicon peker på den.
writeFileSync(`${PUBLIC}icon.svg`, svg(SKALA_VANLIG))

// Maskable-utgaven finnes bare som PNG. Kilden er et mellomsteg og hører ikke i
// public/, der alt blir lagt ut og lagret i offline-cachen.
const maskableKilde = join(tmpdir(), 'loypelegging-icon-maskable.svg')
writeFileSync(maskableKilde, svg(SKALA_MASKABLE))

const png = (kilde, fil, størrelse) => {
  execFileSync('rsvg-convert', [
    '-w',
    String(størrelse),
    '-h',
    String(størrelse),
    kilde,
    '-o',
    `${PUBLIC}${fil}`,
  ])
  console.log(`${fil} (${størrelse}×${størrelse})`)
}

png(`${PUBLIC}icon.svg`, 'icon-192.png', 192)
png(`${PUBLIC}icon.svg`, 'icon-512.png', 512)
png(maskableKilde, 'icon-maskable-512.png', 512)
// iOS bruker ikke manifestets ikoner, og legger selv på avrundede hjørner.
png(`${PUBLIC}icon.svg`, 'apple-touch-icon.png', 180)
png(`${PUBLIC}icon.svg`, 'favicon.png', 48)

rmSync(maskableKilde, { force: true })

console.log(`maskable-skala: ${tall(SKALA_MASKABLE)}`)
