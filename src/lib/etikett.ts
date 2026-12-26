// Endelsen `.ts` står med vilje så også Node-serveren (`iofXml.ts`) kan importere hit.
import type { Control, Course, Nummereringsstil } from './types.ts'

/**
 * Etiketter ved postringene og poengberegning for vanlige løyper og poengløyper
 * (Score-O) — følger Purple Pens `<labels label-kind="..." first-control-ordinal="...">`
 * og `<course kind="score">`.
 */

export interface NummereringsstilValg {
  verdi: Nummereringsstil
  navn: string
  eksempel: string
  kunPoeng?: boolean
}

export const NUMMERERINGSSTIL_VALG: readonly NummereringsstilValg[] = [
  { verdi: 'sekvens', navn: 'Postnummer', eksempel: '1, 2, 3' },
  { verdi: 'kode', navn: 'Postkode', eksempel: '31, 32' },
  { verdi: 'sekvens-kode', navn: 'Nummer og kode', eksempel: '1-31' },
  { verdi: 'kode-poeng', navn: 'Kode og poeng', eksempel: '31(20)', kunPoeng: true },
  { verdi: 'sekvens-poeng', navn: 'Nummer og poeng', eksempel: '1(20)', kunPoeng: true },
  { verdi: 'poeng', navn: 'Kun poeng', eksempel: '20', kunPoeng: true },
]

/** Sann når løypa er en poengløype (Score-O, `<course kind="score">`). */
export function erPoengløype(løype?: Course | null): boolean {
  return løype?.art === 'poeng'
}

/** Første postnummer i løypa (`first-control-ordinal`, standard 1). */
export function førsteNummer(løype?: Course | null): number {
  const n = løype?.førstePostnummer
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 ? n : 1
}

/** Gjeldende nummereringsstil på kartet for en løype. */
export function effektivNummereringsstil(løype?: Course | null): Nummereringsstil {
  if (løype?.nummereringsstil) return løype.nummereringsstil
  return erPoengløype(løype) ? 'kode' : 'sekvens'
}

/** Om valgt stil bruker sekvensnummer (og dermed har nytte av første postnummer). */
export function stilBrukerSekvens(stil: Nummereringsstil): boolean {
  return stil === 'sekvens' || stil === 'sekvens-kode' || stil === 'sekvens-poeng'
}

/** Poengverdien til en post i en løype, eller `undefined` når den ikke har poeng. */
export function poengForPost(løype: Course | null | undefined, postId: string): number | undefined {
  const p = løype?.poeng?.[postId]
  return typeof p === 'number' && Number.isFinite(p) && p > 0 ? p : undefined
}

/** Samlet poengsum for alle unike vanlige poster i løypa. */
export function poengsum(
  løype: Course | null | undefined,
  byId?: ReadonlyMap<string, Control>,
): number {
  if (!løype?.poeng) return 0
  let sum = 0
  const sett = new Set<string>()
  for (const id of løype.controlIds) {
    if (sett.has(id)) continue
    sett.add(id)
    if (byId && byId.get(id)?.kind !== 'normal') continue
    const p = poengForPost(løype, id)
    if (p) sum += p
  }
  return sum
}

/**
 * Teksten som skal stå ved postringen på kartet (skjerm og PDF).
 *
 * Når ingen løype er valgt («Alle poster»), brukes alltid postkoden.
 * Inne i en løype avgjør `nummereringsstil` om det står sekvensnummer,
 * postkode, poeng eller en kombinasjon.
 */
export function postEtikettPåKart(
  post: Control,
  løype: Course | null | undefined,
  sekvensNumre?: number | readonly number[],
  kodeOverstyring?: string,
): string {
  if (post.kind !== 'normal') return ''
  const kode = kodeOverstyring ?? post.code ?? ''
  if (!løype) return kode

  const stil = effektivNummereringsstil(løype)
  const sekv =
    sekvensNumre === undefined
      ? ''
      : typeof sekvensNumre === 'number'
        ? String(sekvensNumre)
        : sekvensNumre.join('/')
  const p = poengForPost(løype, post.id)
  const pTekst = p !== undefined ? String(p) : ''

  switch (stil) {
    case 'sekvens':
      return sekv
    case 'kode':
      return kode
    case 'sekvens-kode':
      return sekv && kode ? `${sekv}-${kode}` : sekv || kode
    case 'sekvens-poeng':
      return sekv && pTekst ? `${sekv}(${pTekst})` : sekv || pTekst
    case 'kode-poeng':
      return kode && pTekst ? `${kode}(${pTekst})` : kode || pTekst
    case 'poeng':
      return pTekst || kode
  }
}

/**
 * Nummeret på en rad i postlista: «6», eller «6/7» når posten har ulikt nummer
 * i variantene av en gaflet løype, som på kartet. Med flere enn to vises det
 * laveste og det høyeste («3–7»), siden raden bare har plass til så mye.
 */
export function nummerIListe(numre: readonly number[] | undefined): string {
  if (!numre || numre.length === 0) return ''
  return numre.length <= 2 ? numre.join('/') : `${numre[0]}–${numre.at(-1)}`
}
