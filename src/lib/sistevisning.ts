/**
 * Der brukeren var sist
 * ---------------------
 *
 * iOS kaster appen ut av minnet når telefonen har ligget låst en stund, og da
 * starter den på nytt fra lista. Den som står i skogen med kartet oppe, skal
 * komme tilbake akkurat dit hen var: samme arrangement, samme visning, samme
 * løype og samme utsnitt av kartet.
 *
 * Alt dette lagres hver gang det endres, ikke når appen lukkes. En app som
 * kastes ut av minnet får ikke noe varsel om det.
 *
 * Den som selv går ut til lista, kommer også tilbake dit hen var, når det
 * samme arrangementet åpnes derfra. Da ligger visningen på arrangementet
 * (`hentVisning` og `lagreVisning` i lib/db.ts), så hvert løp husker sitt.
 */

/** Hvor kartet står: midtpunktet i kartets millimeter, og zoomnivået. */
export interface Kartutsnitt {
  x: number
  y: number
  zoom: number
}

/** Områdene i appen, slik de lagres. Uten feltet er det Poster (`felt`). */
const OMRÅDER = ['oppsett', 'kart', 'løyper', 'layout', 'felt', 'spor', 'eksport'] as const
export type Visningsområde = (typeof OMRÅDER)[number]

export interface SisteVisning {
  /** Arrangementet som var åpent. */
  eventId: string
  view: 'kart' | 'liste'
  listefane: 'poster' | 'kommentarer'
  /** Løypa som var valgt, eller «alle». */
  courseId: string
  /** Området brukeren sto i. Uten feltet: Poster. Hvor det åpnes, avgjør `områdeVedÅpning`. */
  område?: Visningsområde
  /** Løypa som var åpen i løypeleggeren (Løyper og Utskrift). */
  redigererløype?: string
  /**
   * Utsnittet, og kartversjonen det gjaldt. En annen kartfil kan ha et annet
   * nullpunkt, og da peker de samme millimeterne et annet sted.
   */
  utsnitt: (Kartutsnitt & { mapRevId: string }) | null
}

const endelig = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

const erOmråde = (v: unknown): v is Visningsområde =>
  (OMRÅDER as readonly unknown[]).includes(v)

/** Leser det som er lagret, og gir `null` for alt som ikke ser riktig ut. */
export function lesSisteVisning(lagret: unknown): SisteVisning | null {
  // Før visningen ble husket, var det bare arrangementets id som ble lagret.
  if (typeof lagret === 'string' && lagret) lagret = { eventId: lagret }
  if (!lagret || typeof lagret !== 'object') return null
  const v = lagret as Record<string, unknown>
  if (typeof v.eventId !== 'string' || !v.eventId) return null

  let utsnitt: SisteVisning['utsnitt'] = null
  const u = v.utsnitt as Record<string, unknown> | null | undefined
  if (
    u &&
    typeof u === 'object' &&
    typeof u.mapRevId === 'string' &&
    endelig(u.x) &&
    endelig(u.y) &&
    endelig(u.zoom)
  ) {
    utsnitt = { mapRevId: u.mapRevId, x: u.x, y: u.y, zoom: u.zoom }
  }

  return {
    eventId: v.eventId,
    view: v.view === 'liste' ? 'liste' : 'kart',
    listefane: v.listefane === 'kommentarer' ? 'kommentarer' : 'poster',
    courseId: typeof v.courseId === 'string' && v.courseId ? v.courseId : 'alle',
    ...(erOmråde(v.område) && v.område !== 'felt' ? { område: v.område } : {}),
    ...(typeof v.redigererløype === 'string' && v.redigererløype
      ? { redigererløype: v.redigererløype }
      : {}),
    utsnitt,
  }
}

/**
 * Området arrangementet åpnes i igjen.
 *
 * En telefon åpner aldri rett i en redigerer (Kart, Løyper og Utskrift): den
 * leser et kart til, og den som tar fram telefonen, skal som regel ut til
 * postene. Der er det Poster. Oppsett er ikke et eget område på en telefon: det
 * står bak «Mer».
 */
export function områdeVedÅpning(
  sist: Pick<SisteVisning, 'område'> | null | undefined,
  bredSkjerm: boolean,
): Visningsområde {
  const område = sist?.område ?? 'felt'
  if (bredSkjerm) return område
  return område === 'oppsett' || område === 'kart' || område === 'løyper' || område === 'layout'
    ? 'felt'
    : område
}

/**
 * Det lagrede utsnittet, bare om det gjelder kartversjonen som er åpen nå.
 */
export function utsnittFor(
  sist: SisteVisning | null,
  mapRevId: string,
): Kartutsnitt | null {
  const u = sist?.utsnitt
  if (!u || u.mapRevId !== mapRevId) return null
  return { x: u.x, y: u.y, zoom: u.zoom }
}
