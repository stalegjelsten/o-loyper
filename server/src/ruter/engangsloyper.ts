import {
  ENGANGSBILDE_MAKS_PIKSLER,
  ENGANGSBILDE_MAKS_SIDE,
  engangssti,
  erLøypeId,
  harKartfil,
  lesEgetKart,
  lesEngangsløyper,
  lesEngangsspor,
  lesKlokkeavvik,
  lesStemplinger,
  lesTilbake,
  MAKS_BESTILLING_BYTE,
  MAKS_EGET_KART_BYTE,
  MAKS_ENGANGSBILDE_BYTE,
  MAKS_ENGANGSLØYPER,
  MAKS_LØYPENAVN,
  MAKS_TITTEL,
  type EgetKart,
} from '../../../src/lib/engangsloype.ts'
import { erJpeg, jpegMål } from '../../../src/lib/arkivkart.ts'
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
 * En engangsløype på eget kart (`egetKart` i bestillingen) har kartfila fra
 * kartarkivet (`PUT /api/tjeneste/engangsloyper/:id/kart`), og kan ha sporet
 * og stemplingene til løperen. Personen henter dem med bestillingen og fila
 * med `GET /api/engangsloyper/:id/kart`, og sender klokkeavviket med løypene.
 *
 * Ingen rute har `:kode` i mønsteret, så sjekken av nivået i et arrangement
 * i `lukket` ikke slår inn. Det personen ikke skal se, finnes ikke (404), så
 * svaret ikke røper hvem som har bestilt hva.
 */
export function engangsruter(k: Rutekontekst) {
  const { lukket, krevTjenesten, kartarkivFor, erBrukerIKlubben, eventorpersonen, kartarkiv, engangsløyper } = k

  const ukjent = () => new HttpFeil(404, 'Fant ikke engangsløypa.', 'ukjent-engangsloype')
  const ukjentBilde = () => new HttpFeil(404, 'Fant ikke bildet.', 'ukjent-bilde')
  const ukjentKart = () => new HttpFeil(404, 'Fant ikke kartet.', 'ukjent-kart')

  /** Om fila er det kartet sier: et PNG eller JPEG, eller en OCAD-fil (binær eller XML). */
  const passer = (kart: EgetKart, fil: Buffer): boolean => {
    if (kart.format === 'bilde') {
      const png = fil.length > 8 && fil[0] === 0x89 && fil.subarray(1, 4).toString('latin1') === 'PNG'
      return png || erJpeg(fil)
    }
    if (fil.length > 2 && fil[0] === 0xad && fil[1] === 0x0c) return true
    return /^\uFEFF?\s*<\?xml/.test(fil.subarray(0, 64).toString('utf8'))
  }

  // --- For kartarkivet utenfor appen (tjenestenøkkelen) -----------------------

  /**
   * Bestiller en engangsløype for et medlem: `{ kart, tittel, tilbake }`, der
   * `kart` er et kart medlemmet får fra `/api/tjeneste/eventor/:personId/kartarkiv`
   * og `tilbake` adressen appen sender personen til når løypene er sendt.
   * `loypenavn` (valgfri) er navnet løypa appen lager, får: løypa eller
   * klassen fra Eventor. Svarer med id-en og stien personen skal åpne her.
   *
   * På eget kart står `egetKart` (`EgetKart`) i stedet for `kart`, og kartfila
   * lastes opp etterpå. Begge kan ha `spor` og `stemplinger` (og `auto`): sporet
   * ligger under løypa, og stemplingene foreslår postene. Personen må være
   * medlem og ha vært innom som bruker.
   */
  lukket('POST', '/api/tjeneste/eventor/:personId/engangsloyper', async ({ req, res, params }) => {
    krevTjenesten(req)
    const kropp = (await lesJson<Record<string, unknown>>(req, MAKS_BESTILLING_BYTE)) ?? {}
    const tilbake = lesTilbake(kropp.tilbake)
    if (!tilbake) {
      throw new HttpFeil(400, 'Tilbakeadressen må være en hel http(s)-adresse.', 'ugyldig-tilbake')
    }
    if (kropp.tittel !== undefined && typeof kropp.tittel !== 'string') {
      throw new HttpFeil(400, 'Ugyldig tittel.', 'ugyldig-tittel')
    }
    const tittelRå = (kropp.tittel ?? '').trim()
    if (tittelRå.length > MAKS_TITTEL) throw new HttpFeil(400, 'Tittelen er for lang.', 'ugyldig-tittel')
    if (kropp.loypenavn !== undefined && typeof kropp.loypenavn !== 'string') {
      throw new HttpFeil(400, 'Ugyldig løypenavn.', 'ugyldig-loypenavn')
    }
    const løypenavn = (kropp.loypenavn ?? '').trim() || null
    if (løypenavn && løypenavn.length > MAKS_LØYPENAVN) {
      throw new HttpFeil(400, 'Løypenavnet er for langt.', 'ugyldig-loypenavn')
    }
    const personId = params.personId ?? ''
    const spor = kropp.spor === undefined ? null : lesEngangsspor(kropp.spor)
    if (kropp.spor !== undefined && !spor) throw new HttpFeil(400, 'Sporet kan ikke leses.', 'ugyldig-spor')
    const stemplinger = kropp.stemplinger === undefined ? null : lesStemplinger(kropp.stemplinger)
    if (kropp.stemplinger !== undefined && (!stemplinger || !spor)) {
      throw new HttpFeil(400, 'Stemplingene kan ikke leses.', 'ugyldige-stemplinger')
    }
    if (kropp.auto !== undefined && typeof kropp.auto !== 'boolean') {
      throw new HttpFeil(400, 'Ugyldig auto.', 'ugyldig-auto')
    }
    // Auto legger postene på merkene, og det trenger stemplingene.
    const auto = kropp.auto === true && stemplinger !== null
    if (kropp.egetKart !== undefined) {
      const egetKart = lesEgetKart(kropp.egetKart)
      if (!egetKart) throw new HttpFeil(400, 'Kartet kan ikke brukes.', 'ugyldig-kart')
      if (egetKart.format === 'mapant' && !spor) {
        throw new HttpFeil(400, 'MapAnt-bakgrunnen lages rundt sporet, så sporet må være med.', 'mangler-spor')
      }
      if (!(await erBrukerIKlubben(personId))) throw new HttpFeil(404, 'Fant ikke personen.', 'ukjent-person')
      const id = engangsløyper.opprettEget({
        personId,
        tittel: tittelRå || 'Engangsløype',
        tilbake,
        egetKart,
        spor,
        stemplinger,
        løypenavn,
        auto,
      })
      console.info('[server] kartarkivet bestilte en engangsløype på eget kart')
      send(res, 201, { id, sti: engangssti(id) }, { 'cache-control': 'no-store' })
      return
    }
    const kart = typeof kropp.kart === 'string' ? kartarkiv.finn(kropp.kart) : null
    if (!kart?.klar || !(await kartarkivFor(personId))(kart)) {
      throw new HttpFeil(404, 'Fant ikke kartet.', 'ukjent-kart')
    }
    const id = engangsløyper.opprett({
      personId,
      kartId: kart.id,
      tittel: tittelRå || kart.navn,
      tilbake,
      løypenavn,
      spor,
      stemplinger,
      auto,
    })
    console.info(`[server] kartarkivet bestilte en engangsløype på «${kart.navn}»${spor ? ' med spor' : ''}`)
    send(res, 201, { id, sti: engangssti(id) }, { 'cache-control': 'no-store' })
  })

  /**
   * Kartfila til en engangsløype på eget kart, rå i kroppen: et PNG eller
   * JPEG for et bilde, ellers en OCAD-fil. Erstatter den som var.
   */
  lukket('PUT', '/api/tjeneste/engangsloyper/:id/kart', async ({ req, res, params }) => {
    krevTjenesten(req)
    const e = engangsløyper.finn(params.id)
    if (!e?.egetKart || !harKartfil(e.egetKart)) throw ukjent()
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_EGET_KART_BYTE) {
      throw new HttpFeil(413, 'Kartfila er for stor.', 'for-stort')
    }
    const fil = await lesKropp(req, MAKS_EGET_KART_BYTE)
    if (!passer(e.egetKart, fil)) {
      throw new HttpFeil(
        415,
        e.egetKart.format === 'bilde' ? 'Kartbildet må være et PNG eller JPEG.' : 'Kartet må være en OCAD-fil.',
        'feil-kartfil',
      )
    }
    engangsløyper.skrivKart(e.id, fil)
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
  })

  /**
   * Bestillingen, med løypene når personen har sendt dem (ellers en tom
   * liste). Hver løype har `bilde: { bredde, hoyde, hjorner }`, og bildet
   * hentes fra `…/bilder/<løype>.jpg`. På eget kart står også
   * `klokkeavvik`: det personen sendte med løypene, eller `null`.
   */
  lukket('GET', '/api/tjeneste/engangsloyper/:id', ({ req, res, params }) => {
    krevTjenesten(req)
    const e = engangsløyper.finn(params.id)
    if (!e) throw ukjent()
    send(
      res,
      200,
      {
        id: e.id,
        kart: e.kartId,
        tittel: e.tittel,
        sendt: e.sendt !== null,
        loyper: e.løyper ?? [],
        ...(e.egetKart || e.stemplinger ? { klokkeavvik: e.klokkeavvik } : {}),
      },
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

  /**
   * Bestillingen. På eget kart står kartet (`egetKart`), om fila er lastet
   * opp (`harKart`), og sporet og stemplingene når de finnes.
   */
  lukket('GET', '/api/engangsloyper/:id', ({ req, res, params }) => {
    const e = egen(req, params.id)
    send(
      res,
      200,
      {
        id: e.id,
        kart: e.kartId,
        tittel: e.tittel,
        tilbake: e.tilbake,
        sendt: e.sendt !== null,
        ...(e.løypenavn ? { loypenavn: e.løypenavn } : {}),
        ...(e.egetKart
          ? {
              egetKart: e.egetKart,
              harKart: !harKartfil(e.egetKart) || engangsløyper.harKart(e.id),
            }
          : {}),
        ...(e.egetKart || e.spor ? { spor: e.spor, stemplinger: e.stemplinger, ...(e.auto ? { auto: true } : {}) } : {}),
      },
      { 'cache-control': 'no-store' },
    )
  })

  /** Kartfila til en engangsløype på eget kart. Den ligger bare i minnet hos personen, som et låst kart. */
  lukket('GET', '/api/engangsloyper/:id/kart', ({ req, res, params }) => {
    const e = egen(req, params.id)
    const fil = e.egetKart ? engangsløyper.kart(e.id) : null
    if (!fil) throw ukjentKart()
    res.writeHead(200, {
      'content-type': e.egetKart?.format === 'bilde' && erJpeg(fil) ? 'image/jpeg' : e.egetKart?.format === 'bilde' ? 'image/png' : 'application/octet-stream',
      'content-length': fil.length,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    })
    res.end(fil)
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
   * som var sendt; bildene av løyper som ikke er med lenger, slettes. På eget
   * kart kan `klokkeavvik` (sekunder) stå med.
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
    const medAvvik = e.egetKart !== null || e.stemplinger !== null
    const avvik = medAvvik && kropp?.klokkeavvik !== undefined ? lesKlokkeavvik(kropp.klokkeavvik) : null
    if (medAvvik && kropp?.klokkeavvik !== undefined && kropp.klokkeavvik !== null && avvik === null) {
      throw new HttpFeil(400, 'Ugyldig klokkeavvik.', 'ugyldig-klokkeavvik')
    }
    engangsløyper.settLøyper(e.id, løyper, avvik)
    res.writeHead(204, { 'cache-control': 'no-store' }).end()
  })
}
