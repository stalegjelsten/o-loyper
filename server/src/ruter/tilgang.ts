import { lesLenkemodus } from '../../../src/lib/gjestelenke.ts'
import { aktiveSteg, normaliserState } from '../../../src/lib/status.ts'
import { løpsstatus, type Løpsstatus } from '../../../src/lib/lopsstatus.ts'
import {
  lesLenkenivå,
  lesNivå,
  lesTilgangsnivå,
  type MinTilgang,
  type Tilgangsliste,
  type Tilgangsnivå,
} from '../../../src/lib/tilgang.ts'
import { lesLenkeløype } from '../gjester.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { Rutekontekst } from '../api.ts'

/** Hvem som slipper inn i et arrangement: tilgangene, medlemslista og gjestelenkene. */
export function tilgangsruter(k: Rutekontekst) {
  const { store, lukket, spørrer, adgang, oppsett, gjester, krevId, manglerRett, administrator } = k

  // --- Tilgang -------------------------------------------------------------

  /**
   * Hvor langt utsettingen er kommet i et arrangement, av statusene på
   * serveren, eller `undefined` når løpet ikke har poster eller ikke bruker
   * Postutsetting. Uten trinnoppsett på serveren gjelder alle trinnene.
   */
  const statusFor = (shareCode: string): Løpsstatus | undefined => {
    const a = store.finnArrangement(shareCode)
    if (!a) return undefined
    if (a.moduler && !a.moduler.includes('poster')) return undefined
    const statuser = store
      .hentStatuser(a.id)
      .map((s) => ({ ...s, state: normaliserState(s.state) }))
    // Statuser for poster som ikke er i løypefila lenger, skal ikke telles.
    const poster = (a.courseRevId && store.postIder(a.courseRevId)) || a.controlCount
    return løpsstatus(statuser, poster, aktiveSteg(a.trinnoppsett?.steg)) ?? undefined
  }

  /**
   * Arrangementene den som spør, har tilgang til. Det er det som lar en bruker
   * finne arrangementene sine igjen på en ny enhet.
   *
   * Med det felles passordet er lista tom og `styrt` usann: serveren vet ikke
   * hvem som holder enheten, og arrangementene følger da bare nøkkelen.
   */
  lukket('GET', '/api/mine-arrangementer', ({ req, res }) => {
    const { hvem } = spørrer(req)
    const arrangementer =
      hvem.slag !== 'bruker'
        ? []
        : hvem.superadmin
          ? // Eier overalt, og ser derfor også det ingen står i lista til.
            adgang.brukere.alleArrangementer(hvem.bruker.id)
          : adgang.brukere.mineArrangementer(hvem.bruker.id)
    send(res, 200, {
      styrt: hvem.slag === 'bruker',
      // Statuslinja på kortene under «På serveren», se lib/lopsstatus.ts.
      arrangementer: arrangementer.map((a) => {
        const status = statusFor(a.shareCode)
        return status ? { ...a, status } : a
      }),
    })
  })

  /**
   * Søker i medlemslista til klubben (`?q=navn`), for å gi noen tilgang.
   *
   * Bare for innloggede brukere: lista er klubbens, og med det felles passordet
   * er det ingen tilgangsliste å føre noen inn i. Gir bare navn og id.
   */
  lukket('GET', '/api/medlemmer', async ({ req, res, url }) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || !oppsett.medlemmer) {
      send(res, 200, { tilgjengelig: false, medlemmer: [] })
      return
    }
    const q = (url.searchParams.get('q') ?? '').slice(0, 80)
    try {
      send(res, 200, { tilgjengelig: true, medlemmer: await oppsett.medlemmer.søk(q) })
    } catch (feil) {
      throw new HttpFeil(
        502,
        feil instanceof Error ? feil.message : 'Fikk ikke hentet medlemslista.',
        'medlemsliste-nede',
      )
    }
  })

  /** Nivået den som spør, har her. Appen viser og skjuler verktøy etter det. */
  lukket('GET', '/api/events/:kode/tilgang', ({ req, res, params }) => {
    const { hvem, nivå } = spørrer(req)
    const min = adgang.minTilgang(hvem, nivå!)
    send(res, 200, erPrivat(krevId(params.kode), min) ? { ...min, privat: true } : min)
  })

  const tilgangsliste = (eventId: string): Tilgangsliste => ({
    lenkenivå: adgang.brukere.lenkenivå(eventId),
    folk: adgang.brukere.tilganger(eventId),
  })

  /** Er eieren den eneste som kommer inn? Bare eieren får vite det. */
  const erPrivat = (eventId: string, min: MinTilgang): boolean => {
    if (!min.styrt || min.nivå !== 'eier' || !min.bruker) return false
    const { lenkenivå, folk } = tilgangsliste(eventId)
    return (
      lenkenivå === 'ingen' &&
      folk.every((f) => f.brukerId === min.bruker!.id) &&
      gjester.liste(eventId).length === 0
    )
  }

  // --- Gjestelenker --------------------------------------------------------
  //
  // Lenker til enkelte løyper, se `src/lib/gjestelenke.ts` og `gjester.ts`.

  /** Leser `{ navn, modus, løyper }`, eller avviser. */
  const lesGjestelenke = async (req: import('node:http').IncomingMessage) => {
    const kropp = await lesJson<{ navn?: unknown; modus?: unknown; løyper?: unknown }>(req, 64 * 1024)
    const navn = typeof kropp?.navn === 'string' ? kropp.navn.trim().slice(0, 100) : ''
    if (!navn) throw new HttpFeil(400, 'Lenka må ha et navn.')
    const modus = lesLenkemodus(kropp?.modus)
    if (!modus) throw new HttpFeil(400, 'Ukjent modus for lenka.')
    const løyper = Array.isArray(kropp?.løyper)
      ? kropp.løyper.slice(0, 500).flatMap((l) => lesLenkeløype(l) ?? [])
      : []
    if (løyper.length === 0) throw new HttpFeil(400, 'Velg minst én løype.')
    return { navn, modus, løyper }
  }

  lukket('GET', '/api/events/:kode/gjestelenker', ({ res, params }) => {
    send(res, 200, gjester.liste(krevId(params.kode)))
  })

  lukket('POST', '/api/events/:kode/gjestelenker', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    send(res, 201, gjester.opprett(id, await lesGjestelenke(req)))
  })

  lukket('PUT', '/api/events/:kode/gjestelenker/:id', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const lenke = gjester.oppdater(id, params.id, await lesGjestelenke(req))
    if (!lenke) throw new HttpFeil(404, 'Ukjent lenke.')
    send(res, 200, lenke)
  })

  lukket('DELETE', '/api/events/:kode/gjestelenker/:id', ({ res, params }) => {
    if (!gjester.slett(krevId(params.kode), params.id)) throw new HttpFeil(404, 'Ukjent lenke.')
    send(res, 200, { ok: true })
  })

  lukket('GET', '/api/events/:kode/tilganger', ({ res, params }) => {
    send(res, 200, tilgangsliste(krevId(params.kode)))
  })

  /**
   * Endrer hvem som har tilgang, og hva delelenka gir.
   *
   * Kroppen er `{ lenkenivå?, folk?: [{ brukerId, nivå }] }`. Bare de som er
   * nevnt, endres. Å fjerne noen er å sette nivået «ingen»: raden blir stående,
   * for ellers ville delelenka sluppet dem inn igjen ved neste besøk.
   */
  lukket('PUT', '/api/events/:kode/tilganger', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const kropp = await lesJson<{ lenkenivå?: unknown; folk?: unknown }>(req, 256 * 1024)
    const { hvem } = spørrer(req)

    const lenkenivå = kropp.lenkenivå === undefined ? undefined : lesLenkenivå(kropp.lenkenivå)
    if (lenkenivå === null) throw new HttpFeil(400, 'Ukjent nivå for delelenka.')

    const folk = Array.isArray(kropp.folk) ? (kropp.folk as unknown[]) : []
    type PlanlagtTilgang =
      | { slag: 'eksisterende'; brukerId: string; nivå: Tilgangsnivå }
      | { slag: 'ekstern'; kilde: string; eksternId: string; navn: string; nivå: Tilgangsnivå }
    const endringer: PlanlagtTilgang[] = []
    for (const rad of folk) {
      const { brukerId, eksternId, nivå } = (rad ?? {}) as {
        brukerId?: unknown
        eksternId?: unknown
        nivå?: unknown
      }
      const lest = lesTilgangsnivå(nivå)
      if (!lest) throw new HttpFeil(400, 'Ukjent bruker eller nivå.')
      if (typeof eksternId === 'string') {
        // Et medlem fra klubbens medlemsliste, som kanskje ikke har vært innom.
        // Navnet tas fra lista, ikke fra appen: tilgangslista skal vise den
        // personen som faktisk får tilgangen.
        const medlem = oppsett.medlemmer
          ? await oppsett.medlemmer.finn(eksternId).catch(() => {
              throw new HttpFeil(502, 'Fikk ikke sjekket medlemslista. Prøv igjen.')
            })
          : null
        if (!medlem || !oppsett.medlemmer) {
          throw new HttpFeil(400, 'Fant ikke personen i medlemslista til klubben.')
        }
        endringer.push({
          slag: 'ekstern',
          kilde: oppsett.medlemmer.kilde,
          eksternId: medlem.eksternId,
          navn: medlem.navn,
          nivå: lest,
        })
        continue
      }
      if (typeof brukerId !== 'string' || !adgang.brukere.finnBruker(brukerId)) {
        throw new HttpFeil(400, 'Ukjent bruker eller nivå.')
      }
      endringer.push({ slag: 'eksisterende', brukerId, nivå: lest })
    }

    const gittAv = hvem.slag === 'bruker' ? hvem.bruker.id : hvem.slag
    adgang.brukere.samlet(() => {
      if (lenkenivå) adgang.brukere.settLenkenivå(eventId, lenkenivå)
      const hadde = adgang.brukere.antallEiere(eventId)
      for (const endring of endringer) {
        const brukerId =
          endring.slag === 'ekstern'
            ? adgang.brukere.ventPå(endring.kilde, endring.eksternId, endring.navn).id
            : endring.brukerId
        adgang.brukere.settNivå(eventId, brukerId, endring.nivå, gittAv)
      }
      // Et arrangement som har en eier, skal ikke kunne miste den siste: da
      // er det bare en administrator i superadmin-modus som kan slippe noen
      // inn igjen.
      if (hadde > 0 && adgang.brukere.antallEiere(eventId) === 0) {
        throw new HttpFeil(409, 'Arrangementet må ha minst én eier.', 'siste-eier')
      }
    })
    send(res, 200, tilgangsliste(eventId))
  })

  // --- Administratorenes oversikt -------------------------------------------
  //
  // En administrator styrer tjenesten, men skal ikke av den grunn se løypene:
  // hen kan selv skulle løpe. Oversikten viser derfor bare at arrangementene
  // finnes og hvem som har tilgang — aldri innholdet, og aldri
  // delingsnøkkelen. Vil hen inn, ber hen eierne om det, og de får spørsmålet
  // neste gang de er inne. Hen kan også slette et arrangement, til å rydde: det
  // legges i papirkurven, og kan gjenopprettes derfra i 30 dager.
  // Bare en superadministrator i superadmin-modus kommer inn uten å spørre.

  /** Oversikten og papirkurven, slik administratoren ser dem. */
  const oversikt = (brukerId: string) => ({
    arrangementer: adgang.brukere.arrangementsoversikt(brukerId),
    papirkurv: store.papirkurv(),
    // Om et arrangørsystem får beskjed når noe slettes.
    arrangørsystem: oppsett.varsleArrangement !== undefined,
  })

  lukket('GET', '/api/arrangementer', ({ req, res }) => {
    const admin = administrator(req)
    send(res, 200, oversikt(admin.id))
  })

  /** Ber eierne om tilgang: `{ melding? }`. En ny forespørsel erstatter den forrige. */
  lukket('POST', '/api/arrangementer/:id/foresporsel', async ({ req, res, params }) => {
    const admin = administrator(req)
    if (adgang.brukere.arrangementstittel(params.id) === null) {
      throw new HttpFeil(404, 'Fant ikke arrangementet.', 'ukjent-arrangement')
    }
    const nivå = adgang.brukere.nivå(params.id, admin.id)
    if (nivå !== null && nivå !== 'ingen') {
      throw new HttpFeil(409, 'Du har alt tilgang til arrangementet.', 'har-tilgang')
    }
    const kropp = await lesJson<{ melding?: unknown }>(req, 16 * 1024)
    const melding = typeof kropp?.melding === 'string' ? kropp.melding.trim().slice(0, 500) : ''
    adgang.brukere.beOmTilgang(params.id, admin.id, melding)
    send(res, 201, oversikt(admin.id))
  })

  /** Trekker forespørselen tilbake. */
  lukket('DELETE', '/api/arrangementer/:id/foresporsel', ({ req, res, params }) => {
    const admin = administrator(req)
    adgang.brukere.fjernForespørsel(params.id, admin.id)
    send(res, 200, oversikt(admin.id))
  })

  /**
   * Sletter arrangementet: det legges i papirkurven, og finnes ikke for noen
   * før en administrator gjenoppretter det. Etter `PAPIRKURV_DAGER` slettes
   * det for godt (`Store.tømPapirkurven`). Arrangørsystemet får beskjed, så
   * koblingen der ryddes bort.
   */
  lukket('DELETE', '/api/arrangementer/:id', ({ req, res, params }) => {
    const admin = administrator(req)
    const tittel = adgang.brukere.arrangementstittel(params.id)
    if (tittel === null || !store.leggIPapirkurven(params.id, admin.navn)) {
      throw new HttpFeil(404, 'Fant ikke arrangementet.', 'ukjent-arrangement')
    }
    console.info(
      `[server] ${admin.navn} (${admin.id}) la arrangementet «${tittel}» (${params.id}) i papirkurven`,
    )
    oppsett.varsleArrangement?.('slettet', params.id)
    send(res, 200, oversikt(admin.id))
  })

  /**
   * Eieren sletter arrangementet fra serveren: som når en administrator gjør
   * det, legges det i papirkurven, der en administrator kan gjenopprette det
   * i `PAPIRKURV_DAGER`. Bare for en bruker: med det felles passordet er alle
   * eiere, og ingen administrator kan hente det tilbake.
   */
  lukket('DELETE', '/api/events/:kode', ({ req, res, params }) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker') {
      throw new HttpFeil(
        403,
        'Med det felles passordet kan et arrangement ikke slettes fra serveren.',
        'ikke-bruker',
      )
    }
    const id = krevId(params.kode)
    const tittel = adgang.brukere.arrangementstittel(id)
    if (tittel === null || !store.leggIPapirkurven(id, hvem.bruker.navn)) {
      throw new HttpFeil(404, 'Fant ikke arrangementet.', 'ukjent-arrangement')
    }
    console.info(
      `[server] ${hvem.bruker.navn} (${hvem.bruker.id}) slettet arrangementet «${tittel}» (${id}) fra serveren`,
    )
    oppsett.varsleArrangement?.('slettet', id)
    send(res, 200, { slettet: true })
  })

  /** Tar arrangementet ut av papirkurven, slik det var. */
  lukket('POST', '/api/arrangementer/:id/gjenopprett', ({ req, res, params }) => {
    const admin = administrator(req)
    if (!store.gjenopprett(params.id)) {
      throw new HttpFeil(404, 'Arrangementet ligger ikke i papirkurven.', 'ukjent-arrangement')
    }
    console.info(
      `[server] ${admin.navn} (${admin.id}) gjenopprettet arrangementet ${params.id} fra papirkurven`,
    )
    oppsett.varsleArrangement?.('gjenopprettet', params.id)
    send(res, 200, oversikt(admin.id))
  })

  /** Forespørslene den som spør, skal svare på: i arrangementene hen eier. */
  lukket('GET', '/api/tilgangsforesporsler', ({ req, res }) => {
    const { hvem } = spørrer(req)
    send(res, 200, {
      forespørsler: hvem.slag === 'bruker' ? adgang.brukere.forespørslerTil(hvem.bruker.id) : [],
    })
  })

  /**
   * Eieren svarer på en forespørsel: `{ nivå }` gir tilgangen, uten nivå
   * avslås den. Forespørselen er borte etterpå uansett.
   */
  lukket('POST', '/api/events/:kode/tilgangsforesporsler/:brukerId', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const { hvem } = spørrer(req)
    const kropp = await lesJson<{ nivå?: unknown }>(req, 16 * 1024)
    const nivå = kropp?.nivå === undefined || kropp.nivå === null ? null : lesNivå(kropp.nivå)
    if (kropp?.nivå !== undefined && kropp.nivå !== null && !nivå) {
      throw new HttpFeil(400, 'Ukjent nivå.')
    }
    const brukere = adgang.brukere
    brukere.samlet(() => {
      if (!brukere.fjernForespørsel(eventId, params.brukerId)) {
        throw new HttpFeil(404, 'Forespørselen er alt besvart.', 'ukjent-forespørsel')
      }
      if (nivå) {
        brukere.settNivå(
          eventId,
          params.brukerId,
          nivå,
          hvem.slag === 'bruker' ? hvem.bruker.id : hvem.slag,
        )
      }
    })
    send(res, 200, {
      forespørsler: hvem.slag === 'bruker' ? brukere.forespørslerTil(hvem.bruker.id) : [],
    })
  })

  /**
   * Tilgangene slik en annen tjeneste har dem, typisk arrangørsystemet: de som har
   * med løypene å gjøre der, skal slippe inn her uten at noen fører en liste
   * til.
   *
   * Kroppen er `{ kilde, folk: [{ eksternId, navn, nivå }] }`, og er hele lista
   * fra tjenesten: de som stod der sist og ikke gjør det nå, mister tilgangen.
   * `kilde` og `eksternId` er det innloggingen kjenner personen på (`eventor`
   * og person-id-en der), så tilgangen står klar før personen har logget inn.
   *
   * To ting tjenesten ikke rører:
   * - Nivået eieren har satt for hånd. En løypelegger eieren har løftet opp,
   *   skal ikke falle ned igjen ved neste sending.
   * - Hva delelenka gir, når noen har valgt det. Første sending stenger den
   *   (løypene er hemmelige, og tjenesten vet hvem som skal se dem), men eieren
   *   kan åpne den igjen.
   */
  lukket('PUT', '/api/events/:kode/tilganger/tjeneste', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    if (spørrer(req).hvem.slag !== 'tjeneste') throw manglerRett()

    const kropp = await lesJson<{ kilde?: unknown; folk?: unknown }>(req, 1024 * 1024)
    const kilde = typeof kropp.kilde === 'string' ? kropp.kilde : ''
    if (!/^[a-zæøå]{1,20}$/.test(kilde) || !Array.isArray(kropp.folk)) {
      throw new HttpFeil(400, 'Mangler kilde eller folk.')
    }
    const folk = (kropp.folk as unknown[]).map((rad) => {
      const { eksternId, navn, nivå } = (rad ?? {}) as Record<string, unknown>
      const lest = lesNivå(nivå)
      if (
        typeof eksternId !== 'string' ||
        !/^[\w-]{1,64}$/.test(eksternId) ||
        typeof navn !== 'string' ||
        !navn.trim() ||
        !lest
      ) {
        throw new HttpFeil(400, 'Ugyldig person i lista.')
      }
      return { eksternId, navn: navn.trim().slice(0, 120), nivå: lest }
    })

    const brukere = adgang.brukere
    brukere.samlet(() => {
      if (!brukere.lenkenivåErValgt(eventId)) brukere.settLenkenivå(eventId, 'ingen')

      const med = new Set<string>()
      for (const person of folk) {
        const bruker = brukere.ventPå(kilde, person.eksternId, person.navn)
        med.add(bruker.id)
        const giver = brukere.gittAv(eventId, bruker.id)
        // Fra lenka eller fra forrige sending: da gjelder det tjenesten sier nå.
        if (giver === null || giver === 'tjeneste' || giver === 'lenke') {
          brukere.settNivå(eventId, bruker.id, person.nivå, 'tjeneste')
        }
      }
      for (const brukerId of brukere.gittAvKilde(eventId, 'tjeneste')) {
        if (!med.has(brukerId)) brukere.fjernTilgang(eventId, brukerId)
      }
    })
    send(res, 200, { folk: folk.length })
  })
}
