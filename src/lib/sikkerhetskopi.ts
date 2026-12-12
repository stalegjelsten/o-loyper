/**
 * Sikkerhetskopi på egen disk: løypefila og kartet lastes ned hver gang appen
 * lager en ny versjon av dem.
 *
 * Serveren står hjemme hos noen. Mister den nettet eller går den i stykker
 * dagen før løpet, skal løypeleggeren likevel ha siste utgave av fila på sin
 * egen maskin, klar til å åpnes i Purple Pen. Valget gjelder enheten, ikke
 * arrangementet: det er laptopen ved kjøkkenbordet som skal ha kopiene, ikke
 * telefonen i skogen.
 */

const PÅ = 'sikkerhetskopi.lastNedVedLagring'
const KART = 'sikkerhetskopi.kart:'

function les(nøkkel: string): string | null {
  try {
    return localStorage.getItem(nøkkel)
  } catch {
    return null
  }
}

function skriv(nøkkel: string, verdi: string | null): void {
  try {
    if (verdi === null) localStorage.removeItem(nøkkel)
    else localStorage.setItem(nøkkel, verdi)
  } catch {
    // Privat vindu eller full lagring: valget huskes ikke, men ingenting går i stykker.
  }
}

/** Om nye versjoner skal lastes ned av seg selv på denne enheten. */
export function lastNedVedLagring(): boolean {
  return les(PÅ) === '1'
}

export function settLastNedVedLagring(på: boolean): void {
  skriv(PÅ, på ? '1' : null)
}

/** Kartversjonen som sist ble lastet ned for arrangementet på denne enheten. */
export function sistNedlastetKart(eventId: string): string | null {
  return les(KART + eventId)
}

export function merkKartNedlastet(eventId: string, kartRevId: string): void {
  skriv(KART + eventId, kartRevId)
}

/**
 * Hvilke filer en ny versjon skal ta med seg ned.
 *
 * Den nye versjonen alltid. Er det en løypeversjon, følger kartet med når
 * denne enheten ikke alt har lastet ned kartversjonen som er i bruk — en
 * løypefil uten kartet under er lite verdt om serveren er borte. Kartet er
 * gjerne mange megabyte, så det hentes bare når det er nytt.
 */
export function filerÅLasteNed(
  ny: { id: string; kind: 'løype' | 'kart' },
  gjeldendeKart: string | null,
  sistNedlastet: string | null,
): string[] {
  if (ny.kind === 'kart') return [ny.id]
  return gjeldendeKart && gjeldendeKart !== sistNedlastet
    ? [ny.id, gjeldendeKart]
    : [ny.id]
}
