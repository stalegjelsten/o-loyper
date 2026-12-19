import { lesKartrapport, type Kartrapport } from '../../../src/lib/kartrapport.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'

/** Rapportene til karttegneren, se `kartrapporter.ts`. */
export function kartrapportruter(k: Rutekontekst) {
  const { lukket, kartrapporter, krevId, adgang } = k

  // --- Rapporter til karttegneren -------------------------------------------

  lukket('GET', '/api/events/:kode/kartrapporter', ({ res, params }) => {
    send(res, 200, kartrapporter.liste(krevId(params.kode)))
  })

  /**
   * Lagrer en rapport, ny eller endret. `forrige` er `endret` på utgaven
   * enheten bygde på; har noen andre lagret siden, svarer serveren 409, og
   * appen henter rapporten på nytt.
   */
  lukket('PUT', '/api/events/:kode/kartrapporter/:id', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const kropp = await lesJson<{ rapport?: unknown; forrige?: unknown; av?: unknown }>(req)
    let rapport: Kartrapport
    try {
      rapport = lesKartrapport(kropp.rapport)
    } catch (err) {
      throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig rapport.')
    }
    if (rapport.id !== params.id) throw new HttpFeil(400, 'Id-en stemmer ikke med adressen.')
    const forrige = typeof kropp.forrige === 'string' ? kropp.forrige : undefined
    const hvem = adgang.hvem(req)
    const av =
      hvem?.slag === 'bruker'
        ? hvem.bruker.navn
        : typeof kropp.av === 'string' && kropp.av.trim()
          ? kropp.av.trim().slice(0, 200)
          : undefined
    const svar = kartrapporter.lagre(id, rapport, forrige, av)
    if (!svar.ok) {
      if (!svar.rapport && forrige === undefined) throw new HttpFeil(400, 'Ugyldig id.')
      throw new HttpFeil(409, 'Noen andre har lagret rapporten i mellomtiden.', 'endret-av-andre')
    }
    send(res, 200, svar.rapport)
  })

  lukket('DELETE', '/api/events/:kode/kartrapporter/:id', ({ res, params }) => {
    if (!kartrapporter.slett(krevId(params.kode), params.id)) {
      throw new HttpFeil(404, 'Ukjent rapport.')
    }
    send(res, 200, { ok: true })
  })
}
