import { erAdmin } from '../../../src/lib/tilgang.ts'
import { pakkUt, sporSomGpx } from '../../../src/lib/lopsspor.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import { lesLøperlister } from '../../../src/lib/loperliste.ts'
import { lesUtvalg, type Personverntreff, treffer } from '../../../src/lib/personvern.ts'
import type { DelingsArrangement } from '../store.ts'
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

  /** Navnet på løypa en løperliste hører til, i versjonen laget bruker. */
  const løypenavn = (a: DelingsArrangement, løypeId: string): string | null => {
    const rev = a.courseRevId ? store.finnRevisjon(a.courseRevId) : null
    return (rev?.kind === 'løype' && rev.event.courses.find((c) => c.id === løypeId)?.name) || null
  }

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
    for (const løp of løpene.values()) {
      for (const t of løp.tildeling ?? []) {
        if (!treffer(søk, t.navn)) continue
        treff.push({
          slag: 'tildeling',
          løpId: løp.id,
          løpTittel: løp.tittel,
          kode: løp.kode,
          arrangement: navn(løp.eventId),
          navn: t.navn,
          start: løp.opprettet,
        })
      }
    }
    for (const a of store.medLøperlister()) {
      for (const [løypeId, løpere] of Object.entries(a.løperlister ?? {})) {
        for (const l of løpere) {
          if (!l.navn || !treffer(søk, l.navn)) continue
          treff.push({
            slag: 'løper',
            eventId: a.id,
            arrangement: a.title,
            løype: løypenavn(a, løypeId),
            id: l.id,
            navn: l.navn,
            ...(l.startnr ? { startnr: l.startnr } : {}),
            ...(l.lag ? { lag: l.lag } : {}),
            start: Date.parse(a.eventDate.slice(0, 10)) || 0,
          })
        }
      }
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
        ...(punkter ? { gpx: sporSomGpx(resultat.navn, punkter, løpsspor.pulsForResultat(løpId, id)) } : {}),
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
        gpx: sporSomGpx(info.navn, pakkUt(pakket), løpsspor.pulsen(eventId, id)),
      }]
    })
    const tildelinger = utvalg.tildelinger.flatMap(({ løpId, navn: løper }) => {
      const løp = klokkeløp.finn(løpId)
      const t = løp?.tildeling?.find((x) => x.navn === løper)
      if (!løp || !t) return []
      const løype = løp.løyper.find((l) => l.id === t.løype)?.navn ?? t.løype
      return [{ løp: { tittel: løp.tittel, arrangement: navn(løp.eventId) }, navn: t.navn, løype }]
    })
    const løpere = utvalg.løpere.flatMap(({ eventId, id }) => {
      const a = store.finnArrangementPåId(eventId)
      return Object.entries(a?.løperlister ?? {}).flatMap(([løypeId, liste]) =>
        liste
          .filter((l) => l.id === id)
          .map(({ id: _id, ...l }) => ({ arrangement: a!.title, løype: løypenavn(a!, løypeId), ...l })),
      )
    })
    send(res, 200, { laget: new Date().toISOString(), tjeneste: instansnavn, resultater, spor, tildelinger, løpere })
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
    let tildelinger = 0
    for (const { løpId, navn } of utvalg.tildelinger) tildelinger += klokkeløp.slettTildelt(løpId, navn)
    let løpere = 0
    for (const { eventId, id } of utvalg.løpere) {
      const a = store.finnArrangementPåId(eventId)
      if (!a?.løperlister) continue
      const lister = Object.fromEntries(
        Object.entries(a.løperlister).map(([løype, liste]) => [løype, liste.filter((l) => l.id !== id)]),
      )
      const antall = (l: Record<string, unknown[]>) => Object.values(l).reduce((sum, x) => sum + x.length, 0)
      const borte = antall(a.løperlister) - antall(lister)
      if (borte === 0) continue
      store.oppdaterArrangement(a.shareCode, { løperlister: lesLøperlister(lister) })
      løpere += borte
    }
    // Hvem som slettet og hvor mye, men ikke hvem det gjaldt.
    console.log(
      `[server] personvern: ${hvem} slettet ${resultater} resultater, ${spor} spor, ${tildelinger} tildelinger og ${løpere} løpere i løperlister`,
    )
    send(res, 200, { resultater, spor, tildelinger, løpere })
  })
}
