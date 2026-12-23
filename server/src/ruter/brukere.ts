import type { Brukerliste } from '../../../src/lib/tilgang.ts'
import { Lokalfeil, superadminFeil } from '../lokale.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'
import { MAKS_INNLOGGING } from './felles.ts'

/**
 * Brukerne på tjenesten, for en administrator: rollene og kartarkivet for alle
 * (`brukere.ts`), og de lokale brukerne og invitasjonene (`lokale.ts`).
 */
export function brukerruter(k: Rutekontekst) {
  const {
    ruter,
    lokale,
    avsenderFor,
    adgang,
    sikkerFor,
    portvakt,
    lukket,
    oppsett,
    administrator,
    medLokale,
    kartarkiv,
  } = k

  // --- Lokale brukere og invitasjoner --------------------------------------
  //
  // Se `lokale.ts`. Den første er åpen, for den som bruker lenka, har ingen
  // bruker ennå; resten er for en administrator, og passordbyttet for en selv.
  //
  // Lista, rollene og kartarkivet gjelder alle brukerne, uansett innlogging.
  // Invitasjonene, passordene og det å fjerne en bruker gjelder bare de lokale:
  // en bruker fra Eventor kommer tilbake ved neste innlogging.

  const brukerliste = (): Brukerliste => {
    const brukernavn = oppsett.lokale?.brukernavn() ?? new Map<string, string>()
    return {
      brukere: adgang.brukere
        .alleBrukere()
        .map((bruker) => ({ ...bruker, brukernavn: brukernavn.get(bruker.id) ?? null })),
      invitasjoner: oppsett.lokale?.invitasjoner() ?? [],
      lokale: oppsett.lokale !== undefined,
      medlemsliste: oppsett.medlemmer !== undefined && oppsett.medlemmer.kilde !== 'lokal',
    }
  }

  /**
   * Bruker en invitasjonslenke: lager brukeren, eller setter et nytt passord,
   * og logger inn. Kroppen er `{ navn, brukernavn, passord }`, eller bare
   * `{ passord }` for en passordlenke.
   */
  ruter.legg('POST', '/api/invitasjon/:invitasjon', async ({ req, res, params }) => {
    const brukere = lokale()
    // Bremsen fra innloggingen: koden er lang, men ruta er åpen.
    const avsender = avsenderFor(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(
        429,
        `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`,
        'for-mange-forsøk',
      )
    }
    const kropp = await lesJson<Record<string, unknown>>(req, MAKS_INNLOGGING)
    let bruker
    try {
      bruker = await brukere.taImot(params.invitasjon, kropp ?? {})
    } catch (feil) {
      if (!(feil instanceof Lokalfeil)) throw feil
      if (feil.status === 401) portvakt.registrerFeil(avsender)
      throw new HttpFeil(feil.status, feil.message, feil.kode)
    }
    res.setHeader('set-cookie', adgang.øktFor(bruker, sikkerFor(req)))
    send(res, 200, { ok: true, bruker })
  })

  lukket('GET', '/api/brukere', ({ req, res }) => {
    administrator(req)
    send(res, 200, brukerliste())
  })

  /**
   * Legger inn et medlem fra klubbens medlemsliste som ikke har logget inn
   * ennå: `{ eksternId }`. Da kan rollen og kartarkivet settes på forhånd, og
   * står klart ved første innlogging (`ventPå`).
   */
  lukket('POST', '/api/brukere', async ({ req, res }) => {
    administrator(req)
    const kropp = await lesJson<{ eksternId?: unknown }>(req, MAKS_INNLOGGING)
    const medlemmer = oppsett.medlemmer
    const medlem =
      medlemmer && typeof kropp?.eksternId === 'string'
        ? await medlemmer.finn(kropp.eksternId).catch(() => {
            throw new HttpFeil(502, 'Fikk ikke sjekket medlemslista. Prøv igjen.')
          })
        : null
    if (!medlem || !medlemmer) {
      throw new HttpFeil(400, 'Fant ikke personen i medlemslista til klubben.', 'ukjent-medlem')
    }
    adgang.brukere.ventPå(medlemmer.kilde, medlem.eksternId, medlem.navn)
    send(res, 201, brukerliste())
  })

  /**
   * Lager en invitasjonslenke: `{ rolle }` for en ny bruker, `{ brukerId }` for
   * et nytt passord. Svaret har koden, som appen gjør til en lenke — det er
   * eneste gang den vises.
   */
  lukket('POST', '/api/brukere/invitasjoner', async ({ req, res }) => {
    const brukere = lokale()
    const admin = administrator(req)
    const kropp = await lesJson<{ rolle?: unknown; brukerId?: unknown }>(req, MAKS_INNLOGGING)
    const laget = await medLokale(() =>
      brukere.lagInvitasjon({
        // Aldri «superadmin»: den rollen kommer bare fra oppsettet på serveren.
        rolle: kropp?.rolle === 'admin' ? 'admin' : 'medlem',
        brukerId: typeof kropp?.brukerId === 'string' ? kropp.brukerId : undefined,
        lagetAv: admin.id,
      }),
    )
    send(res, 201, laget)
  })

  lukket('DELETE', '/api/brukere/invitasjoner/:id', ({ req, res, params }) => {
    const brukere = lokale()
    administrator(req)
    if (!brukere.trekkInvitasjon(params.id)) {
      throw new HttpFeil(404, 'Fant ikke invitasjonen.', 'ukjent-invitasjon')
    }
    send(res, 200, brukerliste())
  })

  /**
   * Endrer en bruker: `{ rolle?: 'admin' | 'medlem', kartarkiv?: boolean }`.
   *
   * En administrator kan gjøre andre til administratorer og ta rollen fra dem
   * igjen, og gi og ta tilgangen til kartarkivet (`kartarkiv`) og retten
   * til å laste ned kartfilene der (`kartfiler`). To ting står fast:
   * - En superadministrator kan ikke endres. Rollen kommer fra oppsettet på
   *   serveren, og ingen kan gjøres til en herfra.
   * - Rollen innloggingen gir (administrator i klubben i Eventor), kan ikke
   *   tas bort her: den ville bare kommet tilbake ved neste innlogging.
   */
  lukket('PUT', '/api/brukere/:id', async ({ req, res, params }) => {
    const admin = administrator(req)
    const kropp = await lesJson<{ rolle?: unknown; kartarkiv?: unknown; kartfiler?: unknown }>(
      req,
      MAKS_INNLOGGING,
    )
    const rolle = kropp?.rolle
    const kartarkiv = kropp?.kartarkiv
    const kartfiler = kropp?.kartfiler
    if (rolle !== undefined && rolle !== 'admin' && rolle !== 'medlem') {
      throw new HttpFeil(400, 'Rollen må være «admin» eller «medlem».', 'ugyldig-rolle')
    }
    if (kartarkiv !== undefined && typeof kartarkiv !== 'boolean') {
      throw new HttpFeil(400, 'Kartarkivet må være av eller på.', 'ugyldig-kartarkiv')
    }
    if (kartfiler !== undefined && typeof kartfiler !== 'boolean') {
      throw new HttpFeil(400, 'Kartfilene må være av eller på.', 'ugyldig-kartfiler')
    }
    const brukere = adgang.brukere
    const bruker = brukere.alleBrukere().find((b) => b.id === params.id)
    if (!bruker) throw new HttpFeil(404, 'Fant ikke brukeren.', 'ukjent-bruker')
    await medLokale(() => {
      if (bruker.rolle === 'superadmin') throw superadminFeil()
    })

    if (rolle !== undefined && rolle !== bruker.rolle) {
      if (oppsett.lokale?.erLokal(bruker.id)) {
        // Rollen til en lokal bruker har ingen annen kilde enn denne serveren.
        const lokalt = oppsett.lokale
        await medLokale(() => lokalt.settRolle(bruker.id, rolle))
        brukere.settAdminGitt(bruker.id, false)
      } else if (rolle === 'admin') {
        brukere.settAdminGitt(bruker.id, true)
      } else {
        if (bruker.fraKilde !== 'medlem') {
          throw new HttpFeil(
            409,
            `${bruker.navn} er administrator gjennom rollen sin i klubben, og den kan ikke tas bort her.`,
            'rolle-fra-kilde',
          )
        }
        if (brukere.antallAdminer() <= 1) {
          throw new HttpFeil(
            409,
            'Dette er den eneste administratoren. Gjør en annen til administrator først.',
            'siste-admin',
          )
        }
        brukere.settAdminGitt(bruker.id, false)
      }
      console.info(
        `[server] ${admin.navn} satte rollen til ${bruker.navn} (${bruker.id}) til ${rolle}`,
      )
    }
    if (kartarkiv !== undefined && kartarkiv !== bruker.kartarkiv) {
      brukere.settKartarkiv(bruker.id, kartarkiv)
      console.info(
        `[server] ${admin.navn} ${kartarkiv ? 'ga' : 'tok'} ${bruker.navn} (${bruker.id}) kartarkivet`,
      )
    }
    if (kartfiler !== undefined && kartfiler !== bruker.kartfiler) {
      brukere.settKartfiler(bruker.id, kartfiler)
      console.info(
        `[server] ${admin.navn} ${kartfiler ? 'ga' : 'tok'} ${bruker.navn} (${bruker.id}) nedlastingen av kartfilene`,
      )
    }
    send(res, 200, brukerliste())
  })

  lukket('DELETE', '/api/brukere/:id', async ({ req, res, params }) => {
    const brukere = lokale()
    administrator(req)
    await medLokale(() => brukere.fjern(params.id))
    kartarkiv.taAlleFra(params.id)
    send(res, 200, brukerliste())
  })
}
