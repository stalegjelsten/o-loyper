import {
  ENGANGSBILDE_MAKS_PIKSLER,
  ENGANGSBILDE_MAKS_SIDE,
  engangssti,
  erLøypeId,
  lesEngangsløyper,
  lesTilbake,
  MAKS_ENGANGSBILDE_BYTE,
  MAKS_ENGANGSLØYPER,
  MAKS_TITTEL,
} from '../../../src/lib/engangsloype.ts'
import { jpegMål } from '../../../src/lib/arkivkart.ts'
import { HttpFeil, lesJson, lesKropp, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'

/**
 * Engangsløypene, se `src/lib/engangsloype.ts`: et kartarkiv utenfor appen
 * bestiller, henter og sletter dem med tjenestenøkkelen; personen det gjelder,
 * leser bestillingen og sender løypene sine som innlogget bruker.
 *
 * Personen laster opp et bilde av hver løype, tegnet av appen slik
 * utskriften gjør det (`PUT /api/engangsloyper/:id/bilder/:loype`, rå JPEG),
 * og så løypene, som viser til bildene. Kartarkivet henter dem med
 * `/api/tjeneste/engangsloyper/:id/bilder/:loype.jpg`.
 *
 * Ingen rute har `:kode` i mønsteret, så sjekken av nivået i et arrangement
 * i `lukket` ikke slår inn. Det personen ikke skal se, finnes ikke (404), så
 * svaret ikke røper hvem som har bestilt hva.
 */
export function engangsruter(k: Rutekontekst) {
  const { lukket, krevTjenesten, kartarkivFor, eventorpersonen, kartarkiv, engangsløyper } = k

  const ukjent = () => new HttpFeil(404, 'Fant ikke engangsløypa.', 'ukjent-engangsloype')
  const ukjentBilde = () => new HttpFeil(404, 'Fant ikke bildet.', 'ukjent-bilde')

  // --- For kartarkivet utenfor appen (tjenestenøkkelen) -----------------------

  /**
   * Bestiller en engangsløype for et medlem: `{ kart, tittel, tilbake }`, der
   * `kart` er et kart medlemmet får fra `/api/tjeneste/eventor/:personId/kartarkiv`
   * og `tilbake` adressen appen sender personen til når løypene er sendt.
   * Svarer med id-en og stien personen skal åpne her.
   */
  lukket('POST', '/api/tjeneste/eventor/:personId/engangsloyper', async ({ req, res, params }) => {
    krevTjenesten(req)
    const kropp = (await lesJson<Record<string, unknown>>(req, 16 * 1024)) ?? {}
    const tilbake = lesTilbake(kropp.tilbake)
    if (!tilbake) {
      throw new HttpFeil(400, 'Tilbakeadressen må være en hel http(s)-adresse.', 'ugyldig-tilbake')
    }
    if (kropp.tittel !== undefined && typeof kropp.tittel !== 'string') {
      throw new HttpFeil(400, 'Ugyldig tittel.', 'ugyldig-tittel')
    }
    const tittelRå = (kropp.tittel ?? '').trim()
    if (tittelRå.length > MAKS_TITTEL) throw new HttpFeil(400, 'Tittelen er for lang.', 'ugyldig-tittel')
    const personId = params.personId ?? ''
    const kart = typeof kropp.kart === 'string' ? kartarkiv.finn(kropp.kart) : null
    if (!kart?.klar || !(await kartarkivFor(personId))(kart)) {
      throw new HttpFeil(404, 'Fant ikke kartet.', 'ukjent-kart')
    }
    const id = engangsløyper.opprett({ personId, kartId: kart.id, tittel: tittelRå || kart.navn, tilbake })
    console.info(`[server] kartarkivet bestilte en engangsløype på «${kart.navn}»`)
    send(res, 201, { id, sti: engangssti(id) }, { 'cache-control': 'no-store' })
  })

  /**
   * Bestillingen, med løypene når personen har sendt dem (ellers en tom
   * liste). Hver løype har `bilde: { bredde, hoyde, hjorner }`, og bildet
   * hentes fra `…/bilder/<løype>.jpg`.
   */
  lukket('GET', '/api/tjeneste/engangsloyper/:id', ({ req, res, params }) => {
    krevTjenesten(req)
    const e = engangsløyper.finn(params.id)
    if (!e) throw ukjent()
    send(
      res,
      200,
      { id: e.id, kart: e.kartId, tittel: e.tittel, sendt: e.sendt !== null, loyper: e.løyper ?? [] },
      { 'cache-control': 'no-store' },
      req,
    )
  })

  /** Bildet av en løype, som JPEG. */
  lukket('GET', '/api/tjeneste/engangsloyper/:id/bilder/:fil', ({ req, res, params }) => {
    krevTjenesten(req)
    const e = engangsløyper.finn(params.id)
    const loype = /^(.+)\.jpg$/.exec(params.fil ?? '')?.[1]
    const jpeg = e && erLøypeId(loype) ? engangsløyper.bilde(e.id, loype) : null
    if (!jpeg) throw ukjentBilde()
    res.writeHead(200, {
      'content-type': 'image/jpeg',
      'content-length': jpeg.length,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    res.end(req.method === 'HEAD' ? undefined : jpeg)
  })

  /** Sletter bestillingen og bildene. Også en som ikke finnes: kartarkivet skal kunne prøve igjen. */
  lukket('DELETE', '/api/tjeneste/engangsloyper/:id', ({ req, res, params }) => {
    krevTjenesten(req)
    const e = engangsløyper.finn(params.id)
    if (e) engangsløyper.slett(e.id)
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
  })

  // --- For personen selv (innlogget med Eventor) ------------------------------

  /** Engangsløypa når den er personens egen; ellers 404. */
  const egen = (req: Parameters<typeof eventorpersonen>[0], id: string | undefined) => {
    const e = engangsløyper.finn(id)
    const personId = eventorpersonen(req)
    if (!e || personId === null || e.personId !== personId) throw ukjent()
    return e
  }

  lukket('GET', '/api/engangsloyper/:id', ({ req, res, params }) => {
    const e = egen(req, params.id)
    send(
      res,
      200,
      { id: e.id, kart: e.kartId, tittel: e.tittel, tilbake: e.tilbake, sendt: e.sendt !== null },
      { 'cache-control': 'no-store' },
    )
  })

  /**
   * Bildet av én løype (eller `kart` for hele kartet, uten løyper): JPEG rett
   * i kroppen. Størrelsen leses av fila. Erstatter et bilde av samme løype.
   */
  lukket('PUT', '/api/engangsloyper/:id/bilder/:loype', async ({ req, res, params }) => {
    const e = egen(req, params.id)
    if (!erLøypeId(params.loype)) throw new HttpFeil(400, 'Ugyldig løype.', 'ugyldig-loype')
    const type = String(req.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase()
    if (type !== 'image/jpeg') throw new HttpFeil(415, 'Bildet må være et JPEG.', 'ikke-jpeg')
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_ENGANGSBILDE_BYTE) {
      throw new HttpFeil(413, 'Bildet er for stort.', 'for-stort')
    }
    const jpeg = await lesKropp(req, MAKS_ENGANGSBILDE_BYTE)
    const mål = jpegMål(jpeg)
    if (!mål) throw new HttpFeil(400, 'Bildet er ikke et JPEG som kan leses.', 'ikke-jpeg')
    if (
      mål.bredde > ENGANGSBILDE_MAKS_SIDE ||
      mål.høyde > ENGANGSBILDE_MAKS_SIDE ||
      mål.bredde * mål.høyde > ENGANGSBILDE_MAKS_PIKSLER
    ) {
      throw new HttpFeil(400, 'Bildet har for mange piksler.', 'for-stort')
    }
    if (!engangsløyper.skrivBilde(e.id, params.loype, mål, jpeg)) {
      throw new HttpFeil(400, `Det kan høyst være ${MAKS_ENGANGSLØYPER} bilder.`, 'for-mange-bilder')
    }
    send(res, 200, { bredde: mål.bredde, hoyde: mål.høyde }, { 'cache-control': 'no-store' })
  })

  /**
   * Løypene, `{ loyper: [...] }` i samme form som kartarkivet henter dem.
   * Hver må ha et bilde lastet opp, med størrelsen bildet har. Erstatter det
   * som var sendt; bildene av løyper som ikke er med lenger, slettes.
   */
  lukket('PUT', '/api/engangsloyper/:id/loyper', async ({ req, res, params }) => {
    const e = egen(req, params.id)
    const kropp = await lesJson<Record<string, unknown>>(req, 1024 * 1024)
    const løyper = lesEngangsløyper(kropp?.loyper)
    if (!løyper) throw new HttpFeil(400, 'Løypene kan ikke leses.', 'ugyldige-loyper')
    for (const l of løyper) {
      const mål = engangsløyper.bildemål(e.id, l.id)
      if (!mål) throw new HttpFeil(400, `Bildet av «${l.navn || l.id}» er ikke lastet opp.`, 'mangler-bilde')
      if (mål.bredde !== l.bilde.bredde || mål.høyde !== l.bilde.hoyde) {
        throw new HttpFeil(400, `Bildet av «${l.navn || l.id}» har en annen størrelse.`, 'feil-bildestorrelse')
      }
    }
    engangsløyper.settLøyper(e.id, løyper)
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
  })
}
