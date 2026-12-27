// Bokstavformene i Nimbus Sans, til src/lib/trykk/skrifter/nimbusSans.ts.
// Trenger Ghostscript, som har skriften med seg: node scripts/nimbusformer.mjs
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Tegnene utenfor Latin-1 som Helvetica har i PDF-en, etter navnet i skriften. */
const EKSTRA = {
  '–': 'endash', '—': 'emdash', '‘': 'quoteleft', '’': 'quoteright', '“': 'quotedblleft', '”': 'quotedblright',
  '„': 'quotedblbase', '•': 'bullet', '…': 'ellipsis', '€': 'Euro', '−': 'minus',
}
const koder = []
for (let k = 0x20; k <= 0x7e; k++) koder.push([k, String.fromCharCode(k)])
for (let k = 0xa0; k <= 0xff; k++) koder.push([k, String.fromCharCode(k)])
const navn = Object.entries(EKSTRA)
navn.forEach(([tegn], i) => koder.push([0x80 + i, tegn]))

const ps = (skrift) => `
/${skrift} findfont dup length dict begin
{ 1 index /FID ne { def } { pop pop } ifelse } forall
/Encoding ISOLatin1Encoding 256 array copy def
Encoding 39 /quotesingle put Encoding 45 /hyphen put Encoding 96 /grave put
${navn.map(([, n], i) => `Encoding ${0x80 + i} /${n} put`).join(' ')}
currentdict end /Former exch definefont 1000 scalefont setfont
/ut { 20 string cvs print ( ) print } def
/par { exch ut ut } def
[ ${koder.map(([k]) => k).join(' ')} ] {
  /kode exch def /s 1 string def s 0 kode put
  (T ) print kode ut s stringwidth pop ut
  newpath 0 0 moveto s true charpath
  { (M ) print par } { (L ) print par }
  { 6 copy (C ) print 6 -1 roll ut 5 -1 roll ut 4 -1 roll ut 3 -1 roll ut exch ut ut pop pop pop pop pop pop }
  { (Z ) print } pathforall
  (\\n) print
} forall
quit
`

const mappe = mkdtempSync(join(tmpdir(), 'nimbus-'))
function snitt(skrift) {
  const fil = join(mappe, `${skrift}.ps`)
  writeFileSync(fil, ps(skrift))
  const svar = execFileSync('gs', ['-q', '-dNODISPLAY', '-dBATCH', '-dNOPAUSE', fil], { encoding: 'latin1' })
  const tegnet = new Map(koder)
  const tegn = {}
  for (const linje of svar.split('\n')) {
    const [t, kode, bredde, ...resten] = linje.trim().split(/\s+/)
    if (t !== 'T') continue
    let omriss = ''
    for (const del of resten.join(' ').matchAll(/([MLCZ])([^MLCZ]*)/g)) {
      omriss += del[1] + (del[2].trim() ? del[2].trim().split(' ').map((v) => Math.round(Number(v))).join(' ') : '')
    }
    // Banen slutter med et flytt til neste tegn.
    tegn[tegnet.get(Number(kode))] = [Math.round(Number(bredde)), omriss.replace(/M[^MLCZ]*$/, '')]
  }
  return { tegn, knip: {} }
}

const former = JSON.stringify({ vanlig: snitt('NimbusSans-Regular'), fet: snitt('NimbusSans-Bold') })
const ut = fileURLToPath(new URL('../src/lib/trykk/skrifter/nimbusSans.ts', import.meta.url))
writeFileSync(
  ut,
  `/**
 * Nimbus Sans, vanlig og fet, som bokstavformer: bredden og omrisset til hvert
 * tegn i tusendeler av skriftstørrelsen (y oppover). Det er URWs utgave av
 * Helvetica, med de samme målene, og skriften i løypetrykket der Helvetica
 * ikke kan brukes. Laget av \`scripts/nimbusformer.mjs\`; ikke rediger for hånd.
 *
 * Copyright 2014, 2017 (URW)++ Design & Development. Fra Ghostscript, GNU AGPL
 * versjon 3 eller senere, som appen (se LICENSE).
 */
export const NIMBUS_SANS = \`${former.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')}\`
`,
)
console.log(ut, former.length)
