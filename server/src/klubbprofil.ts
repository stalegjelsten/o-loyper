import { readFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import {
  type Klubbprofil,
  lesKlubbprofil,
  MAKS_GODKJENNINGSMERKER,
  MAKS_PROFILLOGOER,
  type Profilbilde,
  type Profilformat,
} from '../../src/lib/klubbprofilformat.ts'

/**
 * Klubbprofilen fra mappa verten har lagt den i (`KLUBBPROFIL`, standard
 * `klubbprofil` i datamappa), se `src/lib/klubbprofil.ts`. Mappa har
 * `klubbprofil.json` og bildene den viser til:
 *
 * ```json
 * {
 *   "kortnavn": "HOK",
 *   "navn": "Heimby OK",
 *   "farger": ["#c52845", "#019444"],
 *   "merke": "merke.svg",
 *   "nordpil": "nordpil.png",
 *   "logoer": [{ "navn": "Heimby-løpet", "fil": "heimbylopet.svg" }],
 *   "godkjenningsmerker": [{ "navn": "Heimby o-krets", "fil": "godkjent.svg", "farge": "1,0,0,0" }],
 *   "utskrift": [{ "navn": "Klubbstandard", "standard": true, "modus": "utskrift",
 *                  "strek": 1.25, "grupper": ["terreng", "stein"], "isom2030Norge": true }]
 * }
 * ```
 *
 * Bare `kortnavn` må med. `godkjenningsmerker` er kretsens stempler, SVG med
 * «{år}» der året skal stå (`src/lib/godkjenningsmerke.ts`). `utskrift` er klubbens utskriftsinnstillinger
 * (`Klubbutskrift`, lest i `lesKlubbprofil`), se `lib/trykk/klubbutskrift.ts`. Bildene er SVG, PNG eller JPEG, høyst `MAKS_BILDE`
 * hver, og leses ved hver henting, så en endret profil gjelder uten omstart.
 */
export const PROFILFIL = 'klubbprofil.json'
export const MAKS_BILDE = 1024 * 1024

const FORMAT: Record<string, Profilformat> = {
  '.svg': 'svg',
  '.png': 'png',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
}

/** Bredde og høyde i et bilde, lest av fila selv, eller `null`. */
export function bildemål(data: Buffer, format: Profilformat): { bredde: number; høyde: number } | null {
  if (format === 'png') {
    if (data.length < 24 || data.toString('latin1', 12, 16) !== 'IHDR') return null
    const bredde = data.readUInt32BE(16)
    const høyde = data.readUInt32BE(20)
    return bredde > 0 && høyde > 0 ? { bredde, høyde } : null
  }
  if (format === 'jpeg') {
    if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return null
    let i = 2
    while (i + 3 < data.length) {
      if (data[i] !== 0xff) return null
      while (i < data.length && data[i] === 0xff) i++
      if (i >= data.length) return null
      const merke = data[i]!
      i++
      if (merke === 0xd9 || merke === 0xda) return null
      if (merke === 0x01 || (merke >= 0xd0 && merke <= 0xd8)) continue
      if (i + 1 >= data.length) return null
      const len = data.readUInt16BE(i)
      if (len < 2 || i + len > data.length) return null
      // SOF-merkene har målene; C4 (Huffman), C8 og CC (aritmetisk) er ikke SOF.
      if (merke >= 0xc0 && merke <= 0xcf && merke !== 0xc4 && merke !== 0xc8 && merke !== 0xcc) {
        if (i + 6 >= data.length) return null
        const høyde = data.readUInt16BE(i + 3)
        const bredde = data.readUInt16BE(i + 5)
        return bredde > 0 && høyde > 0 ? { høyde, bredde } : null
      }
      i += len
    }
    return null
  }
  const tekst = data.toString('utf8')
  const svg = /<svg\b[^>]*>/i.exec(tekst)?.[0]
  if (!svg) return null
  const viewBox = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(svg)?.[1]?.trim().split(/[\s,]+/).map(Number)
  if (viewBox?.length === 4 && viewBox[2]! > 0 && viewBox[3]! > 0) {
    return { bredde: viewBox[2]!, høyde: viewBox[3]! }
  }
  const mål = (navn: string) => Number.parseFloat(new RegExp(`\\b${navn}\\s*=\\s*["']([\\d.]+)`, 'i').exec(svg)?.[1] ?? '')
  const [bredde, høyde] = [mål('width'), mål('height')]
  return bredde > 0 && høyde > 0 ? { bredde, høyde } : null
}

/** Leser profilen i mappa. Uten fila: `null` uten feil. */
export function lesProfilmappe(mappe: string): { profil: Klubbprofil | null; feil: string[] } {
  const feil: string[] = []
  let rå: Record<string, unknown>
  try {
    rå = JSON.parse(readFileSync(join(mappe, PROFILFIL), 'utf8')) as Record<string, unknown>
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { profil: null, feil }
    return { profil: null, feil: [`${PROFILFIL} kan ikke leses: ${(e as Error).message}`] }
  }

  const bilde = (fil: unknown, navn?: unknown): Profilbilde | null => {
    if (typeof fil !== 'string' || !fil) return null
    // Bare filer i mappa selv.
    const filnavn = basename(fil)
    const format = FORMAT[extname(filnavn).toLowerCase()]
    if (!format) {
      feil.push(`${filnavn}: bare SVG, PNG og JPEG`)
      return null
    }
    let data: Buffer
    try {
      data = readFileSync(join(mappe, filnavn))
    } catch {
      feil.push(`${filnavn} finnes ikke i ${mappe}`)
      return null
    }
    if (data.length > MAKS_BILDE) {
      feil.push(`${filnavn} er større enn ${MAKS_BILDE / 1024} kB`)
      return null
    }
    const mål = bildemål(data, format)
    if (!mål) {
      feil.push(`${filnavn}: fant ikke størrelsen på bildet`)
      return null
    }
    return {
      navn: typeof navn === 'string' && navn.trim() ? navn.trim() : filnavn,
      format,
      data: data.toString('base64'),
      forhold: mål.høyde / mål.bredde,
    }
  }

  const logoer = Array.isArray(rå.logoer)
    ? rå.logoer.slice(0, MAKS_PROFILLOGOER).flatMap((l) => {
        const b =
          typeof l === 'string'
            ? bilde(l)
            : l && typeof l === 'object'
              ? bilde((l as Record<string, unknown>).fil, (l as Record<string, unknown>).navn)
              : null
        return b ? [b] : []
      })
    : []
  const godkjenningsmerker = Array.isArray(rå.godkjenningsmerker)
    ? rå.godkjenningsmerker.slice(0, MAKS_GODKJENNINGSMERKER).flatMap((m) => {
        if (!m || typeof m !== 'object') return []
        const { fil, navn, farge } = m as Record<string, unknown>
        const b = bilde(fil, navn)
        if (!b) return []
        if (b.format !== 'svg') {
          feil.push(`${b.navn}: godkjenningsmerket må være en SVG`)
          return []
        }
        return [{ ...b, farge }]
      })
    : []
  const profil = lesKlubbprofil({
    ...rå,
    merke: bilde(rå.merke),
    nordpil: bilde(rå.nordpil),
    logoer,
    godkjenningsmerker,
  })
  if (!profil) feil.push(`${PROFILFIL} mangler «kortnavn»`)
  return { profil, feil }
}

const SKJEMA = `
create table if not exists klubbprofil (
  id     integer primary key check (id = 1),
  profil text not null,
  endret integer not null
);
`

/**
 * Klubbprofilen en administrator har lagret i appen, med bildene i. Den går
 * foran mappa, som står urørt og gjelder igjen når den lagrede slettes.
 */
export class Klubbprofildata {
  #db: DatabaseSync

  constructor(db: DatabaseSync) {
    this.#db = db
    db.exec(SKJEMA)
  }

  hent(): Klubbprofil | null {
    const rad = this.#db.prepare('select profil from klubbprofil where id = 1').get() as { profil: string } | undefined
    if (!rad) return null
    try {
      return lesKlubbprofil(JSON.parse(rad.profil))
    } catch {
      return null
    }
  }

  lagre(profil: Klubbprofil) {
    this.#db
      .prepare(
        `insert into klubbprofil (id, profil, endret) values (1, ?, ?)
         on conflict (id) do update set profil = excluded.profil, endret = excluded.endret`,
      )
      .run(JSON.stringify(profil), Date.now())
  }

  slett() {
    this.#db.prepare('delete from klubbprofil where id = 1').run()
  }
}
