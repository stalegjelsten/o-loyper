import { erAdmin } from '../../../src/lib/tilgang.ts'
import { pakkUt, sporSomGpx } from '../../../src/lib/lopsspor.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import { lesUtvalg, type Personverntreff, treffer } from '../../../src/lib/personvern.ts'
import type { Rutekontekst } from '../api.ts'

/** Et utvalg til innsyn eller sletting per løper, se `lib/personvern.ts`. */
const MAKS_PERSONVERNUTVALG = 256 * 1024

/** Innsyn og sletting per løper, se `src/lib/personvern.ts`. */
export function personvernruter(k: Rutekontekst) {
  const { spørrer, store, lukket, klokkeløp, løpsspor, instansnavn } = k

  // --- Innsyn og sletting per løper ------------------------------------------
  //
  // Resultatene og sporene til én løper, på tvers av løpene og arrangementene,
  // for den som svarer for personvernet: en administrator, eller alle med det
  // felles passordet (de er eiere overalt). Se `lib/personvern.ts`.

  const personvernansvarlig = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    const ok = hvem.slag === 'felles' || (hvem.slag === 'bruker' && erAdmin(hvem.bruker))
    if (!ok) {
      throw new HttpFeil(403, 'Bare en administrator kan se og slette for en løper.', 'ikke-admin')
    }
    return hvem.slag === 'bruker' ? hvem.bruker.navn : 'felles passord'
  }

  const arrangementsnavn = (() => {
    const kjent = new Map<string, string | null>()
    return (eventId: string) => {
      if (!kjent.has(eventId)) kjent.set(eventId, store.finnArrangementPåId(eventId)?.title ?? null)
      return kjent.get(eventId) ?? null
    }
  })

  /** Søker etter en løper på navnet eller Eventor-ID-en: `?q=`. */
  lukket('GET', '/api/personvern/sok', ({ req, res, url }) => {
    personvernansvarlig(req)
    const søk = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
    if (søk.length < 2) throw new HttpFeil(400, 'Skriv minst to tegn.', 'for-kort')
    const navn = arrangementsnavn()
    const løpene = new Map(klokkeløp.alle().map((l) => [l.id, l]))
    const treff: Personverntreff[] = []
    const medResultat = new Set<string>()
    for (const { løpId, resultat: r } of klokkeløp.alleResultater()) {
      if (!treffer(søk, r.navn, r.eventorPerson)) continue
      const løp = løpene.get(løpId)
      medResultat.add(`${løpId}|${r.id}`)
      treff.push({
        slag: 'resultat',
        løpId,
        løpTittel: løp?.tittel ?? '',
        kode: løp?.kode ?? '',
        arrangement: løp ? navn(løp.eventId) : null,
        id: r.id,
        navn: r.navn,
        ...(r.klubb ? { klubb: r.klubb } : {}),
        ...(r.eventorPerson ? { eventorPerson: r.eventorPerson } : {}),
        kilde: r.kilde ?? 'klokke',
        start: r.start,
        harSpor: løpsspor.harSpor(løpId, r.id),
      })
    }
    for (const s of løpsspor.alle()) {
      if (s.løp && s.resultat && medResultat.has(`${s.løp}|${s.resultat}`)) continue
      if (!treffer(søk, s.navn)) continue
      treff.push({
        slag: 'spor',
        eventId: s.eventId,
        arrangement: navn(s.eventId),
        id: s.id,
        navn: s.navn,
        kilde: s.kilde,
        start: s.start,
        antall: s.antall,
      })
    }
    treff.sort((a, b) => b.start - a.start)
    send(res, 200, { treff })
  })

  /**
   * Et utdrag av det som er valgt, til løperen: resultatene og sporene som
   * GPX. Kroppen er et `Personvernutvalg`.
   */
  lukket('POST', '/api/personvern/utdrag', async ({ req, res }) => {
    personvernansvarlig(req)
    const utvalg = lesUtvalg(await lesJson(req, MAKS_PERSONVERNUTVALG))
    if (!utvalg) throw new HttpFeil(400, 'Ugyldig utvalg.', 'ugyldig')
    const navn = arrangementsnavn()
    const resultater = utvalg.resultater.flatMap(({ løpId, id }) => {
      const løp = klokkeløp.finn(løpId)
      const resultat = klokkeløp.resultat(løpId, id)
      if (!løp || !resultat) return []
      const punkter = løpsspor.forResultat(løpId, id)
      return [{
        løp: { tittel: løp.tittel, arrangement: navn(løp.eventId), opprettet: new Date(løp.opprettet).toISOString() },
        resultat,
        ...(punkter ? { gpx: sporSomGpx(resultat.navn, punkter) } : {}),
      }]
    })
    const spor = utvalg.spor.flatMap(({ eventId, id }) => {
      const info = løpsspor.info(eventId, id)
      const pakket = løpsspor.punkter(eventId, id)
      if (!info || !pakket) return []
      return [{
        arrangement: navn(eventId),
        navn: info.navn,
        kilde: info.kilde,
        filnavn: info.filnavn,
        lastetOpp: new Date(info.opprettet).toISOString(),
        gpx: sporSomGpx(info.navn, pakkUt(pakket)),
      }]
    })
    send(res, 200, { laget: new Date().toISOString(), tjeneste: instansnavn, resultater, spor })
  })

  /**
   * Sletter det som er valgt. Et resultat tar sporet sitt med seg. Kroppen er
   * et `Personvernutvalg`; svaret er hvor mange av hvert som ble slettet.
   */
  lukket('POST', '/api/personvern/slett', async ({ req, res }) => {
    const hvem = personvernansvarlig(req)
    const utvalg = lesUtvalg(await lesJson(req, MAKS_PERSONVERNUTVALG))
    if (!utvalg) throw new HttpFeil(400, 'Ugyldig utvalg.', 'ugyldig')
    let resultater = 0
    let spor = 0
    for (const { løpId, id } of utvalg.resultater) {
      if (klokkeløp.slettResultat(løpId, id)) resultater++
      spor += løpsspor.slettForResultat(løpId, id)
    }
    for (const { eventId, id } of utvalg.spor) {
      if (løpsspor.slett(eventId, id)) spor++
    }
    // Hvem som slettet og hvor mye, men ikke hvem det gjaldt.
    console.log(`[server] personvern: ${hvem} slettet ${resultater} resultater og ${spor} spor`)
    send(res, 200, { resultater, spor })
  })
}
