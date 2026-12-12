import { lesJson, skrivJson } from '../lagring'

/**
 * Tynnere streker når et skogskart forstørres.
 *
 * Et skogskart tegnes for 1:15 000, og kartnormen sier at andre målestokker
 * skal være rene forstørrelser av det. I 1:7 500 blir da alle streker dobbelt
 * så tykke som de er tegnet: en høydekurve på 0,14 mm blir 0,28 mm. Kartet blir
 * tungt og mørkt, og det blir lite luft mellom kurvene i bratte lier. Derfor er
 * det vanlig å trykke strekene i noen symbolgrupper tynnere enn den rene
 * forstørrelsen gir, for eksempel slik de blir i 1:10 000 (150 %). Er kartet
 * selv tegnet med kraftige streker, kan de også trykkes tynnere enn de er
 * tegnet (under 100 %), ned til `MINSTE_STREKFORSTØRRELSE`.
 *
 * Tynningen gjelder bare selve linja i linjesymbolene. Punktsymboler, flater,
 * mønstre, dobbeltlinjer (veier) og stiplingens lengder står som de er, så
 * symbolene kjennes igjen. Gruppene følger nummereringen i ISOM: 1xx terreng,
 * 2xx stein, 3xx vann, 4xx vegetasjon, 5xx menneskeskapt.
 */

export type Strekgruppe = 'terreng' | 'stein' | 'vann' | 'vegetasjon' | 'menneskeskapt'

export interface Strektynning {
  /**
   * Hvor tykke strekene blir på trykket, i forhold til hvordan de er tegnet i
   * kartets egen målestokk. 2 er en ren forstørrelse fra 1:15 000 til 1:7 500,
   * 1,5 er det samme som i 1:10 000, 0,8 er tynnere enn kartet er tegnet.
   * Aldri tykkere enn forstørrelsen gir.
   */
  strekforstørrelse: number
  grupper: Strekgruppe[]
  /** Egen strekforstørrelse for noen av gruppene; de andre har `strekforstørrelse`. */
  perGruppe?: Pergruppe
}

/** Strekforstørrelsen for enkelte grupper, når de ikke skal ha den felles. */
export type Pergruppe = Partial<Record<Strekgruppe, number>>

/** Tynnere enn dette blir ikke strekene, i forhold til hvordan de er tegnet. */
export const MINSTE_STREKFORSTØRRELSE = 0.5

export const STREKGRUPPER: { gruppe: Strekgruppe; navn: string; hundre: number }[] = [
  { gruppe: 'terreng', navn: 'Høydekurver og andre brune linjer (1xx)', hundre: 1 },
  { gruppe: 'vegetasjon', navn: 'Vegetasjonsgrenser og grønne linjer (4xx)', hundre: 4 },
  { gruppe: 'vann', navn: 'Bekker, grøfter og blå linjer (3xx)', hundre: 3 },
  { gruppe: 'menneskeskapt', navn: 'Stier, gjerder og andre svarte linjer (5xx)', hundre: 5 },
  { gruppe: 'stein', navn: 'Stup og andre steinlinjer (2xx)', hundre: 2 },
]

/** Gruppene som tynnes når ingen har valgt noe annet: det som gjør kartet tungt. */
export const STANDARDGRUPPER: Strekgruppe[] = ['terreng', 'vegetasjon', 'vann']

/** Gruppa et symbolnummer som «101.0» eller «505» hører til, om noen. */
export function strekgruppe(symbolnummer: string): Strekgruppe | null {
  const hel = Number.parseInt(symbolnummer, 10)
  if (!Number.isFinite(hel)) return null
  const hundre = Math.floor(hel / 100)
  return STREKGRUPPER.find((g) => g.hundre === hundre)?.gruppe ?? null
}

/**
 * Andelen av strekbredden et symbol skal tegnes med, når kartet forstørres med
 * `forstørrelse`. 1 er uendret.
 */
export function strekandel(
  symbolnummer: string,
  forstørrelse: number,
  tynning: Strektynning | undefined,
): number {
  if (!tynning || !(forstørrelse > 0)) return 1
  const gruppe = strekgruppe(symbolnummer)
  if (!gruppe || !tynning.grupper.includes(gruppe)) return 1
  // Aldri tykkere enn forstørrelsen gir, og ikke tynnere enn den minste.
  const mål = Math.max(MINSTE_STREKFORSTØRRELSE, tynning.perGruppe?.[gruppe] ?? tynning.strekforstørrelse)
  return Math.min(1, mål / forstørrelse)
}

/** Det PDF-dialogen husker mellom gangene: strekforstørrelsen og gruppene. */
export interface Strekvalg {
  /** `null` er ren forstørrelse. */
  strek: number | null
  grupper: Strekgruppe[]
  perGruppe?: Pergruppe
}

/**
 * Bare de gruppene som har en gyldig strekforstørrelse. Uten noen er det
 * `undefined`, så tomme verdier ikke skiller to ellers like valg.
 */
export function rensPergruppe(v: unknown): Pergruppe | undefined {
  if (!v || typeof v !== 'object') return undefined
  const ut: Pergruppe = {}
  for (const { gruppe } of STREKGRUPPER) {
    const x = (v as Record<string, unknown>)[gruppe]
    if (typeof x === 'number' && Number.isFinite(x) && x >= MINSTE_STREKFORSTØRRELSE) ut[gruppe] = x
  }
  return Object.keys(ut).length > 0 ? ut : undefined
}

const NØKKEL = 'loypelegging.strekvalg'

/**
 * Det som sist ble valgt i denne nettleseren. Mangler det, eller er det
 * ødelagt, er det ren forstørrelse og standardgruppene.
 */
export function lesStrekvalg(): Strekvalg {
  const standard: Strekvalg = { strek: null, grupper: STANDARDGRUPPER }
  const v = lesJson<Partial<Strekvalg>>(NØKKEL)
  if (!v || typeof v !== 'object') return standard
  const strek =
    typeof v.strek === 'number' && Number.isFinite(v.strek) && v.strek >= MINSTE_STREKFORSTØRRELSE
      ? v.strek
      : null
  const kjente = new Set(STREKGRUPPER.map((g) => g.gruppe))
  const grupper = Array.isArray(v.grupper)
    ? v.grupper.filter((g): g is Strekgruppe => kjente.has(g as Strekgruppe))
    : standard.grupper
  const perGruppe = rensPergruppe(v.perGruppe)
  return { strek, grupper, ...(perGruppe ? { perGruppe } : {}) }
}

/** Husker valget. Går det ikke — privat vindu, full lagring — glemmes det bare. */
export function lagreStrekvalg(valg: Strekvalg): void {
  skrivJson(NØKKEL, valg)
}
