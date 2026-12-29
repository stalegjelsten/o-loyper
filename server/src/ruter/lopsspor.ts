import type { IncomingMessage } from 'node:http'
import {
  MAKS_SPORFIL,
  navnFraFil,
  pakk,
  pakkPuls,
  pakkUt,
  sporSomGpx,
  tilBase64,
} from '../../../src/lib/lopsspor.ts'
import { navnenøkkel } from '../../../src/lib/klokkelop.ts'
import { lesSporbytes } from '../../../src/lib/sporfil.ts'
import { HttpFeil, lesJson, lesKropp, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'

/** Løpssporene til avspilling, se `lopsspor.ts`. */
export function lopssporruter(k: Rutekontekst) {
  const { lukket, gjestI, løpsspor, krevId, klokkeløp, adgang } = k

  // --- Løpssporene -----------------------------------------------------------
  //
  // Spor i full oppløsning til avspilling etter løpet: fila går inn rå, med
  // navnet i adressen, og serveren leser den selv med de samme leserne som
  // appen, så ingenting tynnes på veien. Se src/lib/lopsspor.ts.

  const krevSporId = (id: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpFeil(400, 'Ugyldig spor-id.')
    return id
  }

  /**
   * Om den som spør, skal ha pulsen i sporet. Det er en helseopplysning, så den
   * følger ikke med ut til publikum: bare til dem som er sluppet inn i
   * arrangementet, og i publikumsavspillingen til løperen selv, når hen er
   * logget inn med det navnet sporet har.
   */
  const fårPuls = (req: IncomingMessage, eventId: string, id: string): boolean => {
    if (!gjestI(req)) return true
    const hvem = adgang.hvem(req)
    if (hvem?.slag !== 'bruker') return false
    const mitt = navnenøkkel(hvem.bruker.navn)
    return mitt !== '' && mitt === navnenøkkel(løpsspor.info(eventId, id)?.navn ?? '')
  }

  lukket('GET', '/api/events/:kode/lopsspor', ({ req, res, params }) => {
    const lenke = gjestI(req)
    const liste = løpsspor
      .liste(krevId(params.kode))
      // En gjest får ikke sporene som er skjult for alle.
      .filter((s) => !lenke || (lenke.løpId !== null && s.løp === lenke.løpId && !s.skjult))
      .map((s) => {
        if (!s.løp || !s.resultat) return s
        const passeringer = klokkeløp.passeringer(s.løp, s.resultat)
        // Med brikketider gjelder navnet fra Eventor: klokka heter ofte bare
        // «Løper». Et navn gitt i appen går foran begge.
        const navn = !s.navnSatt && passeringer?.navn ? { navn: passeringer.navn } : {}
        return { ...s, ...navn, passeringer }
      })
    send(res, 200, liste, undefined, req)
  })

  lukket('POST', '/api/events/:kode/lopsspor', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const url = new URL(req.url ?? '/', 'http://x')
    const filnavn = (url.searchParams.get('filnavn') ?? '').trim().slice(0, 200)
    if (!/\.(gpx|fit)$/i.test(filnavn)) {
      throw new HttpFeil(415, 'Bare GPX- og FIT-filer kan lastes opp.')
    }
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_SPORFIL) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const data = new Uint8Array(await lesKropp(req, MAKS_SPORFIL))
    if (data.length === 0) throw new HttpFeil(400, 'Tom fil.')
    let punkter
    try {
      punkter = lesSporbytes(filnavn, data)
    } catch (feil) {
      throw new HttpFeil(422, feil instanceof Error ? feil.message : 'Fikk ikke lest fila.')
    }
    const navn = (url.searchParams.get('navn') ?? '').trim().slice(0, 80) || navnFraFil(filnavn)
    const info = løpsspor.lagre({ eventId, navn, kilde: 'fil', filnavn, punkter, original: data })
    send(res, 200, info)
  })

  lukket('GET', '/api/events/:kode/lopsspor/:id', ({ req, res, params, url }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const lenke = gjestI(req)
    if (lenke) {
      const info = løpsspor.info(eventId, id)
      if (lenke.løpId === null || info?.løp !== lenke.løpId || info.skjult) {
        throw new HttpFeil(404, 'Fant ikke sporet.')
      }
    }
    const data = løpsspor.punkter(eventId, id)
    if (!data) throw new HttpFeil(404, 'Fant ikke sporet.')
    const puls = fårPuls(req, eventId, id) ? løpsspor.pulsen(eventId, id) : []
    // Valgfri `etter` (ms): returner bare punktene som er kommet til etter
    // dette tidspunktet, så live-oppdatering slipper å hente hele sporet på nytt.
    const etterRå = url.searchParams.get('etter')
    if (etterRå !== null) {
      const etter = Number(etterRå)
      if (Number.isFinite(etter)) {
        const nye = pakkUt(data).filter((p) => p[2] > etter)
        const nyPuls = puls.filter(([t]) => t > etter)
        send(
          res,
          200,
          { punkter: tilBase64(pakk(nye)), ...(nyPuls.length > 0 ? { puls: tilBase64(pakkPuls(nyPuls)) } : {}) },
          undefined,
          req,
        )
        return
      }
    }
    send(
      res,
      200,
      { punkter: tilBase64(data), ...(puls.length > 0 ? { puls: tilBase64(pakkPuls(puls)) } : {}) },
      undefined,
      req,
    )
  })

  /** Fila slik den ble lastet opp, eller en GPX av punktene, til Livelox. */
  lukket('GET', '/api/events/:kode/lopsspor/:id/fil', ({ res, params }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const funnet = løpsspor.original(eventId, id)
    const pakket = løpsspor.punkter(eventId, id)
    if (!funnet || !pakket) throw new HttpFeil(404, 'Fant ikke sporet.')
    let data: Uint8Array
    let filnavn: string
    if (funnet.data && funnet.filnavn) {
      data = funnet.data
      filnavn = funnet.filnavn
    } else {
      data = new TextEncoder().encode(sporSomGpx(funnet.navn, pakkUt(pakket)))
      filnavn = `${funnet.navn}.gpx`
    }
    const gpx = /\.gpx$/i.test(filnavn)
    res.writeHead(200, {
      'content-type': gpx ? 'application/gpx+xml' : 'application/octet-stream',
      'content-length': data.length,
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(filnavn)}`,
      'x-content-type-options': 'nosniff',
    })
    res.end(data)
  })

  lukket('DELETE', '/api/events/:kode/lopsspor/:id', ({ res, params }) => {
    const eventId = krevId(params.kode)
    if (!løpsspor.slett(eventId, krevSporId(params.id))) throw new HttpFeil(404, 'Fant ikke sporet.')
    send(res, 200, { ok: true })
  })

  /**
   * Nytt navn på løperen bak et spor, gitt i avspillingen. Hører sporet til
   * et resultat i et klokkeløp, får resultatet det samme navnet.
   */
  lukket('PUT', '/api/events/:kode/lopsspor/:id/navn', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const kropp = await lesJson<{ navn?: unknown }>(req, 1024)
    const navn = typeof kropp.navn === 'string' ? kropp.navn.trim().slice(0, 60) : ''
    if (!navn) throw new HttpFeil(400, 'Navnet mangler.')
    const info = løpsspor.giNavn(eventId, id, navn)
    if (!info) throw new HttpFeil(404, 'Fant ikke sporet.')
    if (info.løp && info.resultat) klokkeløp.giNavn(info.løp, info.resultat, navn)
    send(res, 200, info)
  })

  /** Skjuler et spor for alle, eller tar det fram igjen (`{ skjult: boolean }`). */
  lukket('PUT', '/api/events/:kode/lopsspor/:id/skjult', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const id = krevSporId(params.id)
    const kropp = await lesJson<{ skjult?: unknown }>(req, 1024)
    if (typeof kropp.skjult !== 'boolean') throw new HttpFeil(400, 'Mangler skjult.')
    const info = løpsspor.skjul(eventId, id, kropp.skjult)
    if (!info) throw new HttpFeil(404, 'Fant ikke sporet.')
    send(res, 200, info)
  })
}
