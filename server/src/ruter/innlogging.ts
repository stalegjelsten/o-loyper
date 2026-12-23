import { kanLasteNedKartfiler } from '../adgang.ts'
import { lesCookie, Portvakt } from '../auth.ts'
import { GJEST_COOKIE, gjestekapsel } from '../gjester.ts'
import { somValg } from '../innloggingsmater.ts'
import { Lokalfeil } from '../lokale.ts'
import { PasskeyFeil } from '../passkey.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'
import { MAKS_INNLOGGING } from './felles.ts'
import { MCP_STI } from '../../../src/lib/mcp.ts'

/** Svaret fra en passnøkkel: signaturen og det enheten sier om seg selv, noen kB. */
const MAKS_PASSKEY = 64 * 1024

/** Innloggingen: økta, det felles passordet, gjestekapselen, superadmin, passordbyttet og passnøklene. */
export function innloggingsruter(k: Rutekontekst) {
  const {
    ruter,
    adgang,
    oppsett,
    avsenderFor,
    sikkerFor,
    portvakt,
    OPPLASTER_COOKIE,
    eventoropplastere,
    gjester,
    store,
    lukket,
    spørrer,
    lokale,
  } = k

  // --- Innlogging ----------------------------------------------------------
  //
  // De åpne endepunktene: disse fire, og innloggingen med passnøkkel under. Helsesjekken må være åpen for at appen
  // skal kunne si fra om at adressen ikke peker på en løypeleggingsserver, og
  // den røper ingenting utover at det står en her.

  ruter.legg('GET', '/api/helse', ({ res }) => {
    send(res, 200, { ok: true })
  })

  /**
   * Er denne enheten godkjent? Appen spør for å vite om den skal be om passord.
   *
   * Uten «ø» i adressen med vilje: ruteren sammenlikner stier tegn for tegn, og
   * en nettleser sender «ø» prosentkodet — da ville ruta aldri truffet.
   */
  ruter.legg('GET', '/api/okt', ({ req, res }) => {
    const hvem = adgang.hvem(req)
    send(res, 200, {
      innlogget: hvem !== null,
      // Hvem serveren mener du er. `null` med det felles passordet: da er det
      // enheten som er godkjent, og navnet er det du selv har skrevet i appen.
      bruker: hvem?.slag === 'bruker' ? hvem.bruker : null,
      // Måtene verten har valgt, så appen kan vise riktig skjema.
      måter: adgang.måter.map(somValg),
      // Kan enheten logge inn med en passnøkkel her?
      passkey: oppsett.passkey !== undefined,
      // Superadmin-modus: om den som spør, kan slå den på (en superadministrator),
      // og når den går ut om den står på. Se `POST /api/superadmin`.
      superadmin: {
        kan: hvem?.slag === 'bruker' && hvem.bruker.rolle === 'superadmin',
        til: hvem?.slag === 'bruker' && hvem.superadmin ? adgang.superadminTil(req) : null,
      },
      // Har serveren egne brukere, og er den som spør, en av dem? Avgjør om
      // appen tilbyr å styre brukerne og å bytte passord.
      lokale: oppsett.lokale !== undefined,
      egetPassord:
        hvem?.slag === 'bruker' && oppsett.lokale?.erLokal(hvem.bruker.id) === true,
      // Om kartfilene til kart fra kartarkivet kan lastes ned og lagres på
      // enheten, se `Bruker.kartfiler`.
      kartfiler: kanLasteNedKartfiler(hvem),
      // Adressen KI-assistenter kobles til, når verten har slått på MCP.
      mcp: oppsett.mcp && oppsett.serverUrl ? { adresse: `${oppsett.serverUrl}${MCP_STI}` } : null,
    })
  })

  /**
   * Logger inn med en av måtene verten har valgt, se `innloggingsmater.ts`.
   *
   * Kroppen er `{ måte, …feltene måten ber om }`. Uten `måte` gjelder den
   * første — det er slik arrangørsystemet og eldre utgaver av appen sender det
   * felles passordet.
   */
  ruter.legg('POST', '/api/logg-inn', async ({ req, res }) => {
    const avsender = avsenderFor(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }

    // Det eneste endepunktet som leser en kropp fra en enhet som ikke er
    // godkjent, og et passord trenger ikke plassen en løypefil gjør.
    const kropp = await lesJson<Record<string, unknown>>(req, MAKS_INNLOGGING)
    const svar: Record<string, string> = {}
    for (const [navn, verdi] of Object.entries(kropp ?? {})) {
      if (typeof verdi === 'string') svar[navn] = verdi
    }
    const måte = typeof kropp?.['måte'] === 'string' ? kropp['måte'] : undefined

    const resultat = await adgang.loggInn(måte, svar, sikkerFor(req))
    if (!resultat.ok) {
      // Bare et feil passord teller som et gjett. At Eventor er nede, eller at
      // personen ikke er medlem, sier ingenting om noen prøver seg.
      if (resultat.status === 401) portvakt.registrerFeil(avsender)
      throw new HttpFeil(resultat.status, resultat.melding, resultat.kode)
    }

    portvakt.glemFeil(avsender)
    res.setHeader('set-cookie', resultat.kapsel)
    send(res, 200, { ok: true, bruker: resultat.bruker })
  })

  /** Tar godkjenningen fra enheten igjen — for en telefon som skal gis bort. */
  ruter.legg('POST', '/api/logg-ut', ({ req, res }) => {
    adgang.loggUt(req)
    const opplasterNøkkel = lesCookie(req.headers.cookie, OPPLASTER_COOKIE)
    if (opplasterNøkkel) eventoropplastere.delete(opplasterNøkkel)
    const sikker = sikkerFor(req)
    const glem = (navn: string) =>
      [
        `${navn}=`,
        'Path=/',
        'Max-Age=0',
        'HttpOnly',
        'SameSite=Lax',
        ...(sikker ? ['Secure'] : []),
      ].join('; ')
    res.setHeader('set-cookie', [
      Portvakt.glemCookie(sikker),
      glem(GJEST_COOKIE),
      glem(OPPLASTER_COOKIE),
    ])
    send(res, 200, { ok: true })
  })

  /**
   * Slipper en gjestelenke forbi innloggingssida.
   *
   * Nøkkelen står i fragmentet til lenka (`#/del/…`), som aldri når serveren.
   * Innloggingssida sender den hit når den ser en, og får en kapsel som lar
   * enheten laste appen — se `gjestekapsel` og porten i `index.ts`. Et feil
   * forsøk teller som et feil passord.
   */
  ruter.legg('POST', '/api/gjest', async ({ req, res }) => {
    const avsender = avsenderFor(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }
    const kropp = await lesJson<{ nøkkel?: unknown }>(req, MAKS_INNLOGGING)
    const nøkkel = typeof kropp?.nøkkel === 'string' ? kropp.nøkkel : ''
    const lenke = gjester.finn(nøkkel)
    if (!lenke) {
      // En vanlig delelenke kommer også hit fra innloggingssida. Den er ikke et
      // gjett, og skal ikke telle mot den som etterpå skriver passordet.
      if (!store.finnArrangementId(nøkkel)) portvakt.registrerFeil(avsender)
      throw new HttpFeil(404, 'Lenka gjelder ikke lenger.', 'ukjent-nøkkel')
    }
    res.setHeader('set-cookie', gjestekapsel(lenke.nøkkel, sikkerFor(req)))
    send(res, 200, { ok: true })
  })

  /**
   * Slår superadmin-modus på eller av for den som spør: `{ på }`.
   *
   * En superadministrator er til vanlig som alle andre, og ser og endrer bare
   * det hen har fått tilgang til. I superadmin-modus er hen eier i alle
   * arrangementer — til å rydde og redde. Modusen ligger på økta, gjelder
   * derfor bare nettleseren den ble slått på i, og slår seg av selv (se
   * `SUPERADMIN_LEVETID_MS`). Appen viser en ramme rundt skjermen så lenge.
   */
  lukket('POST', '/api/superadmin', async ({ req, res }) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || hvem.bruker.rolle !== 'superadmin') {
      throw new HttpFeil(
        403,
        'Bare en superadministrator kan bruke superadmin-modus.',
        'ikke-superadmin',
      )
    }
    const kropp = await lesJson<{ på?: unknown }>(req, MAKS_INNLOGGING)
    const til = adgang.settSuperadmin(req, kropp?.på === true)
    console.info(
      `[server] superadmin-modus ${til ? 'på' : 'av'} for ${hvem.bruker.navn} (${hvem.bruker.id})`,
    )
    send(res, 200, { til })
  })

  /** Bytter passordet til den som spør: `{ gammelt, nytt }`. */
  lukket('POST', '/api/passord', async ({ req, res }) => {
    const brukere = lokale()
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker') {
      throw new HttpFeil(403, 'Passordet er for den som er logget inn som seg selv.', 'ingen-bruker')
    }
    const avsender = avsenderFor(req)
    if (portvakt.sperretI(avsender) > 0) {
      throw new HttpFeil(429, 'For mange forsøk. Prøv igjen senere.', 'for-mange-forsøk')
    }
    const kropp = await lesJson<{ gammelt?: unknown; nytt?: unknown }>(req, MAKS_INNLOGGING)
    try {
      await brukere.byttPassord(
        hvem.bruker.id,
        kropp?.gammelt,
        kropp?.nytt,
        adgang.øktkode(req),
      )
    } catch (feil) {
      if (!(feil instanceof Lokalfeil)) throw feil
      // Et feil gammelt passord er et gjett, også fra en som er inne: en
      // ulåst telefon skal ikke være nok til å prøve seg fram.
      if (feil.status === 401) portvakt.registrerFeil(avsender)
      // 400 framfor 401: appen skal ikke tro at økta er borte.
      throw new HttpFeil(feil.status === 401 ? 400 : feil.status, feil.message, feil.kode)
    }
    // Som de andre øktene: et nytt passord kobler fra assistentene også.
    oppsett.mcp?.koblFraAlle(hvem.bruker.id)
    send(res, 200, { ok: true })
  })

  // --- Passnøkler ---------------------------------------------------------
  //
  // Se `passkey.ts`. De to første er åpne, for det er innloggingen; resten
  // gjelder nøklene til den som er inne.

  const passkey = () => {
    if (!oppsett.passkey) {
      throw new HttpFeil(404, 'Passnøkler er ikke slått på her.', 'passkey-av')
    }
    return oppsett.passkey
  }

  /** Gjør en avvisning fra `passkey.ts` om til et svar, og slipper resten videre. */
  const medPasskey = async <T>(arbeid: () => Promise<T>): Promise<T> => {
    try {
      return await arbeid()
    } catch (feil) {
      if (feil instanceof PasskeyFeil) throw new HttpFeil(feil.status, feil.message, feil.kode)
      throw feil
    }
  }

  /** Brukeren som spør. En enhet med det felles passordet har ingen å feste en nøkkel til. */
  const innloggetBruker = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker') {
      throw new HttpFeil(403, 'Passnøkler er for den som er logget inn som seg selv.', 'ingen-bruker')
    }
    return hvem.bruker
  }

  ruter.legg('POST', '/api/passkey/logg-inn/valg', async ({ res }) => {
    send(res, 200, await passkey().innloggingsvalg())
  })

  ruter.legg('POST', '/api/passkey/logg-inn', async ({ req, res }) => {
    const nøkler = passkey()
    // Samme brems som passordet: en signatur lar seg ikke gjette, men ruta er
    // åpen, og skal ikke være stedet noen kan hamre på i fred.
    const avsender = avsenderFor(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }
    const kropp = await lesJson<{ flyt?: unknown; svar?: unknown }>(req, MAKS_PASSKEY)
    let bruker
    try {
      bruker = await nøkler.loggInn(kropp?.flyt, kropp?.svar)
    } catch (feil) {
      if (!(feil instanceof PasskeyFeil)) throw feil
      if (feil.status === 401) portvakt.registrerFeil(avsender)
      throw new HttpFeil(feil.status, feil.message, feil.kode)
    }
    portvakt.glemFeil(avsender)
    res.setHeader('set-cookie', adgang.øktFor(bruker, sikkerFor(req)))
    send(res, 200, { ok: true, bruker })
  })

  lukket('GET', '/api/passkey', ({ req, res }) => {
    send(res, 200, { nøkler: passkey().liste(innloggetBruker(req)) })
  })

  lukket('POST', '/api/passkey/registrer/valg', async ({ req, res }) => {
    const nøkler = passkey()
    const bruker = innloggetBruker(req)
    send(res, 200, await medPasskey(() => nøkler.registreringsvalg(bruker)))
  })

  lukket('POST', '/api/passkey/registrer', async ({ req, res }) => {
    const nøkler = passkey()
    const bruker = innloggetBruker(req)
    const kropp = await lesJson<{ flyt?: unknown; svar?: unknown; navn?: unknown }>(
      req,
      MAKS_PASSKEY,
    )
    const nøkkel = await medPasskey(() =>
      nøkler.registrer(bruker, kropp?.flyt, kropp?.svar, kropp?.navn),
    )
    send(res, 200, { nøkkel })
  })

  lukket('DELETE', '/api/passkey/:id', ({ req, res, params }) => {
    if (!passkey().fjern(innloggetBruker(req), params.id)) {
      throw new HttpFeil(404, 'Fant ikke passnøkkelen.', 'ukjent-passnøkkel')
    }
    send(res, 200, { ok: true })
  })

  // --- KI-assistenter (MCP) ------------------------------------------------
  //
  // Koblingene brukeren har gitt, se `mcp/server.ts`. Bare brukerens egne.

  const mcp = () => {
    if (!oppsett.mcp) throw new HttpFeil(404, 'MCP er ikke slått på her.', 'mcp-av')
    return oppsett.mcp
  }

  lukket('GET', '/api/mcp/koblinger', ({ req, res }) => {
    const lager = mcp()
    const { hvem } = spørrer(req)
    send(res, 200, { koblinger: hvem.slag === 'bruker' ? lager.koblinger(hvem.bruker.id) : [] })
  })

  lukket('DELETE', '/api/mcp/koblinger/:id', ({ req, res, params }) => {
    const lager = mcp()
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || !lager.koblFra(hvem.bruker.id, params.id)) {
      throw new HttpFeil(404, 'Fant ikke koblingen.', 'ukjent-kobling')
    }
    send(res, 200, { ok: true })
  })
}
