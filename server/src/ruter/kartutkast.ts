import type { IncomingMessage } from 'node:http'
import { lesUtkastspørsmål } from '../../../src/lib/kartutkastdeling.ts'
import type { Rutekontekst } from '../api.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { Tegner } from '../kartutkast.ts'

/** Så stor kan en sending være. Appen deler den opp lenge før. */
const MAKS_SENDING = 16 * 1024 * 1024

/** Det felles kartutkastet, se `kartutkast.ts`. */
export function kartutkastruter(k: Rutekontekst) {
  const { lukket, kartutkast, krev, spørrer, store, tegnere } = k

  /** Kartversjonen i adressen, og om det er den laget bruker. */
  const versjon = (kode: string, revId: string) => {
    const arrangement = krev(kode)
    const rev = store.finnRevisjon(revId)
    if (!rev || rev.eventId !== arrangement.id || rev.kind !== 'kart') {
      throw new HttpFeil(404, 'Ukjent kartversjon.', 'ukjent-versjon')
    }
    return { eventId: arrangement.id, iBruk: arrangement.mapRevId === rev.id }
  }
  /** Kjenner serveren brukeren, er det hen; med felles passord er det enheten. */
  const tegner = (req: IncomingMessage, enhet: string, navn: string): Tegner => {
    const hvem = spørrer(req).hvem
    return hvem?.slag === 'bruker'
      ? { id: `bruker:${hvem.bruker.id}`, navn: hvem.bruker.navn }
      : { id: `enhet:${enhet}`, ...(navn.trim() ? { navn: navn.trim() } : {}) }
  }

  /**
   * Sender endringene og henter de andres, i ett kall. Kalles hvert par sekund
   * av dem som har kartredigereren framme.
   */
  lukket('POST', '/api/events/:kode/kartutkast/:rev', async ({ req, res, params }) => {
    const spm = lesUtkastspørsmål(await lesJson<unknown>(req, MAKS_SENDING))
    if (!spm) throw new HttpFeil(400, 'Ugyldig kartutkast.')
    const { eventId, iBruk } = versjon(params.kode, params.rev)
    const hvem = tegner(req, spm.enhet, spm.navn)
    const svar = kartutkast.synk(eventId, params.rev, spm, hvem, iBruk)
    // På en eldre kartversjon tegner hver for seg.
    const andre = iBruk ? tegnere.møt(eventId, params.rev, spm.enhet, hvem, spm.her) : []
    send(res, 200, { ...svar, ...(andre.length > 0 ? { andre } : {}) }, undefined, req)
  })

  /** Lukker utkastet mens det skrives inn i en kartversjon, eller åpner det igjen. */
  lukket('POST', '/api/events/:kode/kartutkast/:rev/lukk', async ({ req, res, params }) => {
    const kropp = await lesJson<{ seq?: unknown; enhet?: unknown; navn?: unknown; åpne?: unknown }>(req)
    if (typeof kropp.enhet !== 'string' || kropp.enhet.length > 100) throw new HttpFeil(400, 'Ugyldig enhet.')
    const { eventId } = versjon(params.kode, params.rev)
    const hvem = tegner(req, kropp.enhet, typeof kropp.navn === 'string' ? kropp.navn.slice(0, 200) : '')
    if (kropp.åpne === true) {
      kartutkast.åpne(eventId, params.rev, hvem)
      return send(res, 200, { ok: true })
    }
    if (typeof kropp.seq !== 'number') throw new HttpFeil(400, 'Mangler løpenummeret.')
    send(res, 200, { ok: kartutkast.lukk(eventId, params.rev, kropp.seq, hvem) })
  })
}
