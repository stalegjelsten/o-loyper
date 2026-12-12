/**
 * Automatisk opprydding i gamle arrangementer.
 *
 * Hver opplasting blir stående som en versjon, og det er hele poenget: de som
 * skal ut i skogen må kunne se hva løypeleggeren har endret siden sist. Men et
 * orienteringskart er gjerne åtte megabyte, og et løp som gikk i fjor kommer
 * ingen tilbake til. Da ligger versjonene bare og spiser plass — på serveren, og
 * på telefonen til hver enkelt i laget.
 *
 * Derfor ryddes filene bort når arrangementet er minst ett år gammelt.
 * Revisjonene selv blir liggende: versjonsnummer, dato, hvem som lastet opp og
 * forklaringen på hva som var endret er historikken, og den koster nesten
 * ingenting å ta vare på. Det er bare de tunge filene som går.
 *
 * Regelen bor her framfor i lagringen, fordi den gjelder to steder: appen rydder
 * i sin egen base på enheten, og serveren i filmappa si. To utgaver av samme
 * regel ville før eller siden sagt forskjellige ting om samme arrangement.
 */

/** Hvor gammelt et arrangement må være før filene ryddes bort. */
export const OPPRYDDINGSALDER_ÅR = 1

/** Det oppryddingen trenger å vite om en revisjon. */
export interface RyddbarRevisjon {
  id: string
  kind: 'løype' | 'kart'
  /** Løpenummer innenfor sin egen art. Det er dette «nyeste» måles på. */
  n: number
  at: string
}

/** Det oppryddingen trenger å vite om et arrangement. */
export interface RyddbartArrangement {
  /** Løpsdato som `ÅÅÅÅ-MM-DD`. Alderen regnes fra denne. */
  eventDate: string
  courseRevId?: string | null
  mapRevId?: string | null
}

/**
 * Om arrangementet er gammelt nok til å ryddes.
 *
 * Alderen regnes fra løpsdagen, ikke fra da noe sist ble endret. Det er løpet
 * som er over — at noen la inn en kommentar i etterkant gjør ikke løypene
 * aktuelle igjen.
 *
 * En dato vi ikke klarer å lese gir usant. Da blir filene stående: en base med
 * en uventet dato skal ikke ende med at noe slettes på feil grunnlag.
 */
export function erKlarForOpprydding(eventDate: string, nå: Date): boolean {
  const løpsdag = Date.parse(`${(eventDate ?? '').slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(løpsdag)) return false

  const grense = new Date(nå.getTime())
  grense.setUTCFullYear(grense.getUTCFullYear() - OPPRYDDINGSALDER_ÅR)
  // «Minst ett år»: dagen det er presis ett år siden, er med.
  return løpsdag <= grense.getTime()
}

/**
 * Hvilke revisjoner som skal miste fila si.
 *
 * Inn kommer bare de revisjonene det faktisk finnes en fil for. Hva som ligger
 * hvor vet lagringen best, og den skal ikke måtte gjette hva denne funksjonen
 * ville spurt om.
 *
 * Nyeste løypefil og nyeste bakgrunnskart beholdes, slik at arrangementet kan
 * åpnes og lastes ned igjen. Versjonene som er i bruk beholdes i tillegg, selv
 * om de skulle være eldre: noen kan ha tatt en tidligere utgave i bruk igjen, og
 * en opprydding som slettet kartet appen viser ville gjort arrangementet umulig
 * å åpne.
 */
export function filerÅRydde(
  arrangement: RyddbartArrangement,
  revisjonerMedFil: RyddbarRevisjon[],
  nå: Date,
): string[] {
  if (!erKlarForOpprydding(arrangement.eventDate, nå)) return []

  const behold = new Set<string>()
  for (const kind of ['løype', 'kart'] as const) {
    const nyeste = nyesteAv(revisjonerMedFil, kind)
    if (nyeste) behold.add(nyeste.id)
  }
  if (arrangement.courseRevId) behold.add(arrangement.courseRevId)
  if (arrangement.mapRevId) behold.add(arrangement.mapRevId)

  return revisjonerMedFil.filter((r) => !behold.has(r.id)).map((r) => r.id)
}

/**
 * Den nyeste revisjonen av sin art, eller null om det ikke finnes noen.
 *
 * Versjonsnummeret avgjør, ikke tidspunktet: nummeret betyr det samme for alle i
 * laget, mens klokka på enheten som lastet opp ikke nødvendigvis gjør det.
 * Tidspunktet er bare med for å skille to som skulle ha samme nummer.
 */
function nyesteAv(
  revisjoner: RyddbarRevisjon[],
  kind: RyddbarRevisjon['kind'],
): RyddbarRevisjon | null {
  return revisjoner
    .filter((r) => r.kind === kind)
    .reduce<RyddbarRevisjon | null>(
      (beste, r) =>
        beste === null || r.n > beste.n || (r.n === beste.n && r.at > beste.at)
          ? r
          : beste,
      null,
    )
}
