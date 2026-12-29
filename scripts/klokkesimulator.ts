/**
 * Later som en flokk klokker i et klokkeløp, for å teste avspillingen av
 * klokkespor uten å løpe.
 *
 *   node scripts/klokkesimulator.ts <server> <løpskode> <mappe eller GPX/FIT-filer …>
 *
 * For hver fil gjør skriptet det klokka gjør (klokke/source/Lop.mc og
 * Lopsspor.mc): kobler seg til løpet med koden og løpernavnet, velger løypa,
 * stempler postene i sporet med klokkas regler (`stemple`), sender resultatet
 * til `POST /api/klokke/lop` og sporet i biter på fem minutter til
 * `POST /api/klokke/lop/spor` (`kodKlokkebit`), med pulsen når fila har den.
 *
 * Navnet og løypa tas fra filnavnet: «01 Ola Testløper – A lang.gpx» blir
 * løperen «Ola Testløper» i løypa «A lang». Uten løype i navnet velges løypa
 * med flest stemplede poster.
 *
 * Tidene flyttes, så den siste løperen kommer i mål nå (beholder rekkefølgen
 * og avstanden mellom startene). `--behold-tid` lar dem stå som i fila.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import { stemple } from '../src/lib/stempling.ts'
import { kodKlokkebit } from '../src/lib/lopsspor.ts'
import { lesPulsbytes, lesSporbytes, type Pulspunkt, type Sporpunkt } from '../src/lib/sporfil.ts'
import type { Løpspost } from '../src/lib/klokkelop.ts'

const BIT_S = 300

const args = process.argv.slice(2)
const beholdTid = args.includes('--behold-tid')
const [server, kode, ...stier] = args.filter((a) => !a.startsWith('--'))
if (!server || !kode || stier.length === 0) {
  console.error('Bruk: node scripts/klokkesimulator.ts <server> <løpskode> <mappe eller filer …> [--behold-tid]')
  process.exit(1)
}
const base = server.replace(/\/$/, '')

const filer = stier
  .flatMap((s) => (statSync(s).isDirectory() ? readdirSync(s).map((f) => join(s, f)) : [s]))
  .filter((f) => /\.(gpx|fit)$/i.test(f))
  .sort()
if (filer.length === 0) {
  console.error('Fant ingen GPX- eller FIT-filer.')
  process.exit(1)
}

async function kall<T>(metode: string, sti: string, kropp?: unknown, nøkkel?: string): Promise<T> {
  const svar = await fetch(base + sti, {
    method: metode,
    headers: {
      ...(kropp !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(nøkkel ? { authorization: `Bearer ${nøkkel}` } : {}),
    },
    body: kropp !== undefined ? JSON.stringify(kropp) : undefined,
  })
  const tekst = await svar.text()
  if (!svar.ok) throw new Error(`${metode} ${sti}: ${svar.status} ${tekst}`)
  return JSON.parse(tekst) as T
}

/** «01 Ola Testløper – A lang.gpx» → navn og løype. */
function fraFilnavn(fil: string): { navn: string; løype: string | null } {
  const uten = basename(fil).replace(/\.(gpx|fit)$/i, '').replace(/^\d+\s+/, '')
  const [navn, løype] = uten.split(/\s+[–-]\s+/)
  return { navn: navn.trim() || 'Løper', løype: løype?.trim() || null }
}

const spor = filer.map((fil) => {
  const data = new Uint8Array(readFileSync(fil))
  return { fil, ...fraFilnavn(fil), punkter: lesSporbytes(fil, data), puls: lesPulsbytes(fil, data) }
})
const sist = Math.max(...spor.map((s) => s.punkter[s.punkter.length - 1]?.[2] ?? 0))
const forskyv = beholdTid ? 0 : Date.now() - 60_000 - sist

// Løypene i løpet: koble én gang for å lese dem.
interface Kobling {
  lop?: number
  nokkel: string
  tittel?: string
}
const første = await kall<Kobling>('POST', '/api/klokke/koble', { kode, navn: 'Simulator' })
if (!første.lop) throw new Error('Koden er ikke til et klokkeløp.')
const oversikt = await kall<{ t: string; r: number; l: [string, number, number][] }>('GET', '/api/klokke/lop', undefined, første.nokkel)
const løyper = await Promise.all(
  oversikt.l.map((_, i) => kall<{ n: string; r: number; p: Løpspost[] }>('GET', `/api/klokke/lop/${i}`, undefined, første.nokkel)),
)
console.log(`Løpet «${oversikt.t}», radius ${oversikt.r} m, løyper: ${løyper.map((l) => l.n).join(', ')}`)

for (const s of spor) {
  const punkter: Sporpunkt[] = s.punkter.map(([la, lo, t]) => [la, lo, t + forskyv])
  // Løypa etter navnet, ellers den med flest stemplede poster.
  const kandidater = løyper
    .map((l, i) => ({ i, l, st: stemple({ poster: l.p }, oversikt.r, punkter) }))
    .filter((k) => k.st !== null)
  const valgt =
    kandidater.find((k) => s.løype && k.l.n.toLowerCase() === s.løype.toLowerCase()) ??
    kandidater.sort(
      (a, b) => b.st!.tider.filter((t) => t !== null).length - a.st!.tider.filter((t) => t !== null).length,
    )[0]
  if (!valgt?.st) {
    console.log(`✗ ${s.navn}: sporet passer ikke noen løype i løpet`)
    continue
  }
  const { st } = valgt
  const kobling = await kall<Kobling>('POST', '/api/klokke/koble', { kode, navn: s.navn })
  const melding = { n: 0, l: valgt.i, st: st.start, t: st.tider, m: [], h: [], f: true }
  const plass = await kall<{ pl?: number; av?: number }>('POST', '/api/klokke/lop', melding, kobling.nokkel)

  // Bare den delen av sporet klokka tok opp: fra start til mål.
  const iLøpet = punkter.filter(([, , t]) => t >= st.fra && t <= st.til)
  // Pulsen hvert femte sekund, som klokka.
  const puls: Pulspunkt[] = []
  for (const [t, slag] of s.puls) {
    if (puls.length === 0 || t + forskyv - puls[puls.length - 1][0] >= 5000) puls.push([t + forskyv, slag])
  }
  let biter = 0
  for (let i = 0; i < iLøpet.length; ) {
    const slutt = iLøpet[i][2] + BIT_S * 1000
    const bit: Sporpunkt[] = []
    while (i < iLøpet.length && iLøpet[i][2] < slutt) bit.push(iLøpet[i++])
    await kall('POST', '/api/klokke/lop/spor', kodKlokkebit(0, bit, puls.filter(([t]) => t >= bit[0][2] && t <= bit[bit.length - 1][2])), kobling.nokkel)
    biter++
  }
  const tid = st.tider[st.tider.length - 1]
  const stemplet = st.tider.filter((t) => t !== null).length
  console.log(
    `✓ ${s.navn} i ${valgt.l.n}: ${stemplet}/${st.tider.length} poster` +
      (tid !== null ? `, ${Math.floor(tid / 60)}:${String(tid % 60).padStart(2, '0')}` : '') +
      (plass.pl ? `, nr. ${plass.pl} av ${plass.av}` : '') +
      `, ${iLøpet.length} punkter i ${biter} biter`,
  )
}
