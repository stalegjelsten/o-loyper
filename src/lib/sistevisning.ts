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
 */

/** Hvor kartet står: midtpunktet i kartets millimeter, og zoomnivået. */
export interface Kartutsnitt {
  x: number
  y: number
  zoom: number
}

export interface SisteVisning {
  /** Arrangementet som var åpent. */
  eventId: string
  view: 'kart' | 'liste'
  listefane: 'poster' | 'kommentarer'
  /** Løypa som var valgt, eller «alle». */
  courseId: string
  /** Om brukeren sto i Spor-området (avspilling) i hovedappen. */
  område?: 'felt' | 'spor'
  /**
   * Utsnittet, og kartversjonen det gjaldt. En annen kartfil kan ha et annet
   * nullpunkt, og da peker de samme millimeterne et annet sted.
   */
  utsnitt: (Kartutsnitt & { mapRevId: string }) | null
}

const endelig = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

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
    ...(v.område === 'spor' ? { område: 'spor' as const } : {}),
    utsnitt,
  }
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
