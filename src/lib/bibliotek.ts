/**
 * Treningsbiblioteket: klokkeløp verten har lagt ut for klubben, uten
 * bestemt dato. Hvem som helst som er logget inn (ikke gjester), ser dem på
 * startsida, skriver ut løypa (løypebildet, `lib/loypebilder.ts`) og løper
 * den med koden på klokka, når det passer.
 *
 * Et løp i biblioteket (`Klokkeløp.bibliotek`) utløper ikke: koden slipper
 * inn så lenge det ligger der (`erÅpent`), og det er bare for innloggede
 * (`offentlig` settes av når det legges ut). Tas det ut, gjelder
 * `utløper` igjen.
 *
 * Modulen er ren, uten React, og importeres av serveren.
 */

/** Det et løp i biblioteket har med seg. */
export interface Bibliotekinfo {
  /** Hva treningen er, hvor den starter, hva man bør vite. Fritekst. */
  beskrivelse: string
  /** Ms siden 1970, da løpet ble lagt i biblioteket. */
  lagtUt: number
  /**
   * Valgfri sluttdato (ms): etter den slipper koden ingen inn, og treningen
   * står ikke lenger i biblioteket. `null` eller borte: til den tas ut.
   */
  til?: number | null
}

export const MAKS_BIBLIOTEKBESKRIVELSE = 2000

/** Det appen sender: beskrivelsen og sluttdatoen. */
export interface Bibliotekvalg {
  beskrivelse: string
  til?: number | null
}

/**
 * Valget fra appen: `{ beskrivelse, til? }` legger løpet i biblioteket
 * (eller endrer det), `null` tar det ut. `undefined`: ugyldig.
 */
export function lesBibliotekvalg(rå: unknown): Bibliotekvalg | null | undefined {
  if (rå === null) return null
  if (!rå || typeof rå !== 'object') return undefined
  const { beskrivelse: b, til } = rå as { beskrivelse?: unknown; til?: unknown }
  if (b !== undefined && typeof b !== 'string') return undefined
  if (til !== undefined && til !== null && !(typeof til === 'number' && Number.isFinite(til) && til > 0)) {
    return undefined
  }
  return {
    beskrivelse: (b ?? '').trim().slice(0, MAKS_BIBLIOTEKBESKRIVELSE),
    ...(til !== undefined ? { til: til === null ? null : Math.round(til) } : {}),
  }
}

/** Det som er lagret på løpet, eller `null`. */
export function lesBibliotekinfo(rå: unknown): Bibliotekinfo | null {
  if (typeof rå !== 'string' || !rå) return null
  try {
    const b = JSON.parse(rå) as Partial<Bibliotekinfo>
    if (typeof b?.lagtUt !== 'number') return null
    return {
      beskrivelse: typeof b.beskrivelse === 'string' ? b.beskrivelse : '',
      lagtUt: b.lagtUt,
      til: typeof b.til === 'number' ? b.til : null,
    }
  } catch {
    return null
  }
}

/** Om treningen står i biblioteket nå: lagt ut, og sluttdatoen er ikke passert. */
export function iBiblioteket(bibliotek: Bibliotekinfo | null | undefined, nå: number): boolean {
  return Boolean(bibliotek) && (bibliotek!.til == null || bibliotek!.til > nå)
}

/** Om koden slipper inn: løpet står i biblioteket, eller har ikke utløpt. */
export function erÅpent(løp: { utløper: number; bibliotek?: Bibliotekinfo | null }, nå: number): boolean {
  return iBiblioteket(løp.bibliotek, nå) || løp.utløper > nå
}

/** Slutten av dagen `ÅÅÅÅ-MM-DD` i lokal tid, i ms; `null` for en tom eller ugyldig dato. */
export function sluttAvDagen(dato: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dato)) return null
  const ms = new Date(`${dato}T23:59:59`).getTime()
  return Number.isFinite(ms) ? ms : null
}

/** Datoen `ÅÅÅÅ-MM-DD` i lokal tid for et tidspunkt, til et datofelt. */
export function somDato(ms: number | null | undefined): string {
  if (ms == null) return ''
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** En løype i en trening i biblioteket. */
export interface Bibliotekløype {
  id: string
  navn: string
  /** Meter. */
  lengde: number
  /** Postene etter starten, med mål. */
  poster: number
  klasser?: string[]
  /** Poengorientering: postene i hvilken som helst rekkefølge. */
  poeng?: true
  /** Arket løypa skrives ut på, i millimeter, når serveren har løypebildet. */
  ark?: { bredde: number; høyde: number }
}

/** En trening slik `GET /api/bibliotek` gir den. */
export interface Bibliotektrening {
  kode: string
  tittel: string
  beskrivelse: string
  lagtUt: number
  /** «Vis vei» og kartet på klokka. */
  hjelp: boolean
  /** Meter. */
  radius: number
  løyper: Bibliotekløype[]
  /** Resultatene i løpet så langt. */
  antall: number
  /** Sluttdatoen (ms), når treningen har en. */
  til?: number
}

/** Løypebildene er tegnet i 300 dpi (`ARKBILDE_DPI`). */
const DPI = 300

/** Arket et løypebilde i 300 dpi er tegnet på, i hele millimeter. */
export function arkMm(bredde: number, høyde: number): { bredde: number; høyde: number } {
  const mm = (px: number) => Math.round((px / DPI) * 25.4)
  return { bredde: mm(bredde), høyde: mm(høyde) }
}

/** Adressen til utskriftssida for en løype. */
export const utskriftsadresse = (kode: string, løype: string) =>
  `/bibliotek/${encodeURIComponent(kode)}/${encodeURIComponent(løype)}`

/** Det nyeste først, så navnet. */
export function ordneBibliotek<T extends Pick<Bibliotektrening, 'lagtUt' | 'tittel'>>(liste: T[]): T[] {
  return [...liste].sort((a, b) => b.lagtUt - a.lagtUt || a.tittel.localeCompare(b.tittel, 'nb'))
}

/** Treningene der hvert ord i søket står i tittelen, beskrivelsen eller løypenavnene. */
export function silBibliotek<T extends Pick<Bibliotektrening, 'tittel' | 'beskrivelse' | 'løyper'>>(
  liste: T[],
  søk: string,
): T[] {
  const ord = søk.toLocaleLowerCase('nb').split(/\s+/).filter(Boolean)
  if (ord.length === 0) return liste
  return liste.filter((t) => {
    const tekst = [t.tittel, t.beskrivelse, ...t.løyper.map((l) => l.navn)].join(' ').toLocaleLowerCase('nb')
    return ord.every((o) => tekst.includes(o))
  })
}
