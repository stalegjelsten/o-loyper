import { randomBytes } from 'node:crypto'
import {
  DAGER_MAKS,
  erOffentlig,
  type Klokkeløp,
  grunnløype,
  grunnløyper,
  lesEventorId,
  lesLøpsendring,
  lesLøpsløype,
  lesTildeling,
  LØPSENDRINGER,
  type Løpsløype,
  navnenøkkel,
  medBrikketider,
  medFlyttedePoster,
  lesLøpsmelding,
  lesNyttløp,
  lesOpplasting,
  lesVisningFra,
  iSammeKlasse,
  plassering,
  resultatgrupper,
  stemplingsposter,
  visesFra,
} from '../../../src/lib/klokkelop.ts'
import { stempleGafling } from '../../../src/lib/stempling.ts'
import { erÅpent, iBiblioteket, lesBibliotekvalg } from '../../../src/lib/bibliotek.ts'
import { klokkestrekk } from '../../../src/lib/klokkestrekk.ts'
import { lesKlokkebit, MAKS_KLOKKEBIT, iTidsrekkefølge } from '../../../src/lib/lopsspor.ts'
import { lesResultatendring } from '../../../src/lib/resultatretting.ts'
import { lesPulsbytes, lesSporbytes, type Pulspunkt, type Sporpunkt } from '../../../src/lib/sporfil.ts'
import { avstandISammeLøp } from '../../../src/lib/sammelop.ts'
import { lesCookie } from '../auth.ts'
import { medSkriptNonce } from '../sikkerhet.ts'
import { gjestekapsel } from '../gjester.ts'
import { type Handler, HttpFeil, lesJson, lesKropp, send } from '../http.ts'
import { Klokkeløplager, klokkeløpsoversikt, klokkeløype, resultatId } from '../klokkelop.ts'
import { brikkeresultater, IkkeKoblet, lesResultatliste } from '../brikketider.ts'
import { EventorNede } from '../eventor.ts'
import { fremsteLøp, løpsarkiv, løpsdag, løpsside } from '../lopsside.ts'
import type { Rutekontekst } from '../api.ts'
import { MAKS_KLOKKER_PER_LØP, MAKS_INNLOGGING } from './felles.ts'

/** Et spor lastet opp på resultatsida, der hvem som helst med koden kan sende. */
const MAKS_FIL_PÅ_RESULTATSIDA = 10 * 1024 * 1024
/** Spor fra filer i ett klokkeløp. Bare et tak, mot den som fyller opp disken. */
const MAKS_FILER_PER_LØP = 300

/** Klokkeløpene: det verten styrer, det klokka henter og sender, og de åpne sidene under `/lop`. */
export function klokkelopruter(k: Rutekontekst) {
  const {
    lukket,
    klokkeløp,
    krevId,
    klokkekoder,
    løpsspor,
    gjester,
    oppsett,
    medArrangør,
    store,
    ruter,
    portvakt,
    instansnavn,
    klokkeflis,
    avsenderFor,
    OPPLASTER_COOKIE,
    eventoropplastere,
    adgang,
    erInnlogget,
    sikkerFor,
  } = k

  // Resultatene som ikke er holdt opp mot sporet, eller er lest på en eldre måte
  // (`LESEMÅTE`). Hvert sjekkes én gang; et uten spor venter til sporet kommer.
  for (const { løpId, id } of klokkeløp.ikkeSjekket()) {
    try {
      klokkeløp.lesSporetIgjen(løpId, id, () => løpsspor.forResultat(løpId, id))
    } catch (feil) {
      console.error(`[klokkeløp] Fikk ikke lett i sporet til ${id}:`, feil)
    }
  }

  // --- Klokkeløp ----------------------------------------------------------
  //
  // Å løpe en løype med klokka, som stempler postene selv. Se
  // `src/lib/klokkelop.ts` og `klokkelop.ts`.

  lukket('GET', '/api/events/:kode/klokkelop', ({ res, params }) => {
    send(res, 200, klokkeløp.liste(krevId(params.kode)))
  })

  lukket('POST', '/api/events/:kode/klokkelop', async ({ req, res, params }) => {
    const id = krevId(params.kode)
    const nytt = lesNyttløp(await lesJson<unknown>(req))
    if (!nytt) throw new HttpFeil(400, 'Ugyldig løp. Velg minst én løype med poster.')
    send(res, 201, klokkeløp.opprett(id, nytt, (k) => klokkekoder.har(k)))
  })

  lukket('DELETE', '/api/events/:kode/klokkelop/:id', ({ res, params }) => {
    if (!klokkeløp.slett(krevId(params.kode), params.id)) throw new HttpFeil(404, 'Ukjent løp.')
    løpsspor.slettForLøp(params.id)
    gjester.slettForLøp(params.id)
    send(res, 200, { ok: true })
  })

  /**
   * Endrer ett eller flere valg på løpet: `tittel`, `radius` (meter),
   * `utløper` (ms, når koden går ut) og `hjelp`, `visningFra` (ms eller `null`),
   * `opplasting`, `offentlig`, `tildeling` (gaflingen hver løper skal ha,
   * `[{ navn, løype }]`), `løyper` (postene der de står nå, når noen er flyttet
   * siden løpet ble laget; se `medFlyttedePoster`), og `bibliotek` (`{ beskrivelse }` legger det i
   * treningsbiblioteket, `null` tar det ut; se `src/lib/bibliotek.ts`).
   */
  lukket('PATCH', '/api/events/:kode/klokkelop/:id', async ({ req, res, params }) => {
    const kropp = await lesJson<{
      visningFra?: unknown
      opplasting?: unknown
      offentlig?: unknown
      bibliotek?: unknown
      tildeling?: unknown
      løyper?: unknown
      tittel?: unknown
      radius?: unknown
      utløper?: unknown
      hjelp?: unknown
    }>(req)
    const eventId = krevId(params.kode)
    if (!kropp || typeof kropp !== 'object') throw new HttpFeil(400, 'Ugyldig endring.')
    // Hvert felt for seg; et kall kan endre ett eller flere.
    const nøkler = [
      ...LØPSENDRINGER, 'visningFra', 'opplasting', 'offentlig', 'bibliotek', 'tildeling', 'løyper',
    ].filter((k) => k in kropp)
    if (nøkler.length === 0) throw new HttpFeil(400, 'Ugyldig endring.')
    // Valider alle feltene før noe skrives til basen.
    const felt = lesLøpsendring(kropp, Date.now())
    if (!felt) {
      throw new HttpFeil(
        400,
        `Ugyldig endring. Løpet må ha et navn, radiusen må være et tall, og koden kan virke i høyst ${DAGER_MAKS} dager fra i dag.`,
      )
    }
    let opplasting: ReturnType<typeof lesOpplasting>
    if ('opplasting' in kropp) {
      opplasting = lesOpplasting(kropp.opplasting)
      if (!opplasting) throw new HttpFeil(400, 'Ukjent valg for opplasting.')
    }
    let offentlig: boolean | undefined
    if ('offentlig' in kropp) {
      if (typeof kropp.offentlig !== 'boolean') throw new HttpFeil(400, 'Ugyldig valg for offentlig.')
      offentlig = kropp.offentlig
    }
    let visningFra: number | null | undefined
    if ('visningFra' in kropp) {
      visningFra = lesVisningFra(kropp.visningFra)
      if (visningFra === undefined) throw new HttpFeil(400, 'Ugyldig tidspunkt.')
    }
    let bibliotek: ReturnType<typeof lesBibliotekvalg>
    if ('bibliotek' in kropp) {
      bibliotek = lesBibliotekvalg(kropp.bibliotek)
      if (bibliotek === undefined) throw new HttpFeil(400, 'Ugyldig valg for biblioteket.')
    }
    let tildeling: ReturnType<typeof lesTildeling> | undefined
    if ('tildeling' in kropp) {
      const før = klokkeløp.finn(params.id)
      if (!før || før.eventId !== eventId) throw new HttpFeil(404, 'Ukjent løp.')
      tildeling = lesTildeling(kropp.tildeling, før.løyper)
      if (!tildeling) throw new HttpFeil(400, 'Ugyldig tildeling av gaflinger.')
    }
    let løyper: Løpsløype[] | null = null
    if ('løyper' in kropp) {
      const før = klokkeløp.finn(params.id)
      if (!før || før.eventId !== eventId) throw new HttpFeil(404, 'Ukjent løp.')
      const nye = Array.isArray(kropp.løyper) ? kropp.løyper.map(lesLøpsløype) : [null]
      if (nye.some((l) => l === null)) throw new HttpFeil(400, 'Ugyldige løyper.')
      løyper = medFlyttedePoster(før.løyper, nye as Løpsløype[]) ?? før.løyper
    }
    let løp: ReturnType<Klokkeløplager['settVisningFra']> = null
    const radiusFør = klokkeløp.finn(params.id)?.radius
    if (Object.keys(felt).length > 0) løp = klokkeløp.settFelt(eventId, params.id, felt)
    if (løyper) løp = klokkeløp.settLøyper(eventId, params.id, løyper)
    if (løp && (løyper || løp.radius !== radiusFør)) {
      klokkeløp.regnOm(params.id, (resultat) => løpsspor.forResultat(params.id, resultat))
    }
    if (tildeling) løp = klokkeløp.settTildeling(eventId, params.id, tildeling)
    if (opplasting) løp = klokkeløp.settOpplasting(eventId, params.id, opplasting)
    if (offentlig !== undefined) løp = klokkeløp.settOffentlig(eventId, params.id, offentlig)
    if ('visningFra' in kropp) løp = klokkeløp.settVisningFra(eventId, params.id, visningFra ?? null)
    // Sist, siden et løp som legges i biblioteket, blir bare for innloggede.
    if (bibliotek !== undefined) løp = klokkeløp.settBibliotek(eventId, params.id, bibliotek)
    if (!løp) throw new HttpFeil(404, 'Ukjent løp.')
    send(res, 200, løp)
  })

  /** Resultatet `:resultat` i løpet `:id`, når løpet hører til arrangementet. */
  const krevResultat = (params: Record<string, string>) => {
    const løp = klokkeløp.finn(params.id)
    if (!løp || løp.eventId !== krevId(params.kode)) throw new HttpFeil(404, 'Ukjent løp.')
    const resultat = klokkeløp.resultat(løp.id, params.resultat)
    if (!resultat) throw new HttpFeil(404, 'Resultatet finnes ikke lenger.', 'ukjent-resultat')
    return { løp, resultat }
  }
  const medResultater = (eventId: string, løpId: string) => klokkeløp.liste(eventId).find((l) => l.id === løpId)

  /**
   * Retter et resultat: navnet, løypa, klassen og postene, se
   * `src/lib/resultatretting.ts`. Svarer med løpet og resultatene.
   */
  lukket('PATCH', '/api/events/:kode/klokkelop/:id/resultater/:resultat', async ({ req, res, params }) => {
    const endring = lesResultatendring(await lesJson<unknown>(req, 16 * 1024))
    if (!endring) throw new HttpFeil(400, 'Ugyldig rettelse.')
    const { løp, resultat } = krevResultat(params)
    if (!klokkeløp.rett(løp.id, resultat.id, endring, () => løpsspor.forResultat(løp.id, resultat.id))) {
      throw new HttpFeil(400, 'Løpet har ikke den løypa eller klassen.')
    }
    // Navnet i avspillingen er sporets.
    if (endring.navn) løpsspor.giNavnForResultat(løp.id, resultat.id, endring.navn)
    send(res, 200, medResultater(løp.eventId, løp.id))
  })

  /** Sletter et resultat med sporet til det. */
  lukket('DELETE', '/api/events/:kode/klokkelop/:id/resultater/:resultat', ({ res, params }) => {
    const { løp, resultat } = krevResultat(params)
    klokkeløp.slettResultat(løp.id, resultat.id)
    løpsspor.slettForResultat(løp.id, resultat.id)
    send(res, 200, medResultater(løp.eventId, løp.id))
  })

  /**
   * Løpet i Eventor arrangørsystemet har for arrangementet: `{ eventorId, url,
   * løp, dato }`, `{ feil }` når det mangler noe der, eller `null` når
   * serveren ikke er koblet til arrangørsystemet. Til dialogen, før brikketidene
   * hentes.
   */
  lukket('GET', '/api/events/:kode/klokkelop/arrangor', async ({ res, params }) => {
    const eventId = krevId(params.kode)
    send(res, 200, oppsett.arrangørløp ? await oppsett.arrangørløp(eventId) : null)
  })

  /**
   * Henter brikketidene fra Eventor inn i løpet: `{ eventorId }` (lenka til
   * løpet i Eventor, eller `null` for det som er koblet i arrangørsystemet) setter
   * kilden først, når den er med. Svarer med løpet og resultatene.
   */
  lukket('POST', '/api/events/:kode/klokkelop/:id/brikketider', async ({ req, res, params }) => {
    const eventId = krevId(params.kode)
    const kropp = await lesJson<{ eventorId?: unknown } | null>(req, 4 * 1024)
    let løp = klokkeløp.finn(params.id)
    if (!løp || løp.eventId !== eventId) throw new HttpFeil(404, 'Ukjent løp.')
    if (kropp && typeof kropp === 'object' && 'eventorId' in kropp) {
      const tom = kropp.eventorId === null || (typeof kropp.eventorId === 'string' && !kropp.eventorId.trim())
      const ny = tom ? null : lesEventorId(kropp.eventorId)
      if (!tom && !ny) throw new HttpFeil(400, 'Fant ikke løpet i lenka. Lim inn lenka til løpet i Eventor.')
      klokkeløp.settEventorId(eventId, løp.id, ny)
      løp = klokkeløp.finn(løp.id)!
    }
    if (!oppsett.brikketider) {
      throw new HttpFeil(
        501,
        medArrangør
          ? 'Serveren er ikke koblet til Eventor eller arrangørsystemet (EVENTOR_API_KEY, eller VARSEL_URL med VARSEL_HEMMELIGHET).'
          : 'Serveren er ikke koblet til Eventor (EVENTOR_API_KEY).',
        'ingen-eventor',
      )
    }
    let liste: Awaited<ReturnType<NonNullable<typeof oppsett.brikketider>>>
    try {
      liste = await oppsett.brikketider(eventId, løp.eventorId ?? null)
    } catch (feil) {
      if (feil instanceof IkkeKoblet) throw new HttpFeil(400, feil.message, 'ikke-koblet')
      if (feil instanceof EventorNede) throw new HttpFeil(502, feil.message)
      throw feil
    }
    let løpere: ReturnType<typeof lesResultatliste>
    try {
      løpere = lesResultatliste(liste.xml)
    } catch {
      throw new HttpFeil(502, 'Eventor ga ingen resultatliste for løpet. Er resultatene lagt ut?')
    }
    const nå = Date.now()
    const dato = liste.dato ?? store.finnArrangementPåId(eventId)?.eventDate ?? null
    const { resultater, utenLøype } = brikkeresultater(løp.løyper, løpere, { dato, nå })
    if (!klokkeløp.finn(løp.id)) throw new HttpFeil(404, 'Ukjent løp.')
    klokkeløp.settBrikketider(løp.id, resultater, {
      hentet: nå,
      kilde: liste.kilde,
      eventorId: liste.eventorId,
      antall: resultater.length,
      utenLøype,
    })
    const oppdatert = klokkeløp.liste(eventId).find((l) => l.id === løp!.id)
    if (!oppdatert) throw new HttpFeil(404, 'Ukjent løp.')
    send(res, 200, oppdatert)
  })

  /** Legger en rute bare en klokke med nøkkel til et klokkeløp slipper til. */
  const forLøp = (
    metode: string,
    mønster: string,
    handler: (
      ctx: Parameters<Handler>[0],
      løp: NonNullable<ReturnType<Klokkeløplager['finn']>>,
      løper: { løper: string; navn: string },
    ) => Promise<void> | void,
  ) => {
    ruter.legg(metode, mønster, async (ctx) => {
      const sti = (ctx.req.url ?? '').split('?')[0]
      try {
        const nøkkel = portvakt.løpFor(ctx.req)
        const løp = nøkkel ? klokkeløp.finn(nøkkel.løpId) : null
        if (!nøkkel || !løp) {
          throw new HttpFeil(401, 'Løpet finnes ikke lenger.', 'ukjent-løp')
        }
        // Løypene i den rekkefølgen denne klokka fikk dem.
        await handler(ctx, klokkeløp.påKlokka(løp, nøkkel.løper), nøkkel)
      } catch (feil) {
        const kode = feil instanceof HttpFeil ? `${feil.status} ${feil.kode ?? ''}`.trim() : 'feil'
        console.log(`[klokkeløp] ${metode} ${sti} ${kode}`)
        throw feil
      }
    })
  }

  /** Løypene i løpet, uten postene: klokka viser dem som en liste. */
  forLøp('GET', '/api/klokke/lop', ({ res }, løp) => {
    send(res, 200, klokkeløpsoversikt(løp, instansnavn, store.hentKlokkekart(løp.eventId)))
  })

  /** Kartflisene til arrangementet løpet hører til, se `klokkeflis`. */
  forLøp('GET', '/api/klokke/lop/flis/:fv/:flis/:fra/:n', (ctx, løp) => {
    if (!løp.hjelp) throw new HttpFeil(403, 'Kart er ikke skrudd på for dette løpet.', 'ingen-hjelp')
    klokkeflis(ctx, løp.eventId)
  })

  /** Postene i én løype, etter plassen i lista. */
  forLøp('GET', '/api/klokke/lop/:n', ({ res, params }, løp) => {
    const løype = klokkeløype(løp, Number(params.n))
    if (!løype) throw new HttpFeil(404, 'Ukjent løype.', 'ukjent-løype')
    send(res, 200, løype)
  })

  /**
   * Løpet slik klokka har det: start og tidene så langt. Sendes ved start,
   * etter hver post og i mål, hver gang med alt, så det siste vinner. Svaret
   * har plassen i løypa når løperen er i mål: `pl`, `av` og `bak` (sekunder).
   */
  forLøp('POST', '/api/klokke/lop', async ({ req, res }, løp, { løper, navn }) => {
    const melding = lesLøpsmelding(await lesJson<unknown>(req, 16 * 1024), (n) => {
      const løype = løp.løyper[n]
      return løype ? stemplingsposter(løype).length : null
    })
    if (!melding) throw new HttpFeil(400, 'Ugyldig resultat.')
    // Verten har slettet det: klokka skal bli ferdig med å sende.
    if (klokkeløp.erSlettet(løp.id, resultatId(løper, melding.n))) {
      send(res, 200, { ok: 1 })
      return
    }
    if (
      !klokkeløp.resultat(løp.id, resultatId(løper, melding.n)) &&
      klokkeløp.antallFraKlokka(løp.id) >= MAKS_KLOKKER_PER_LØP
    ) {
      throw new HttpFeil(409, 'Løpet er fullt.', 'fullt')
    }
    // Løperen kan ha satt eller rettet navnet på klokka etter kobling.
    const effektivtNavn = melding.navn ?? navn
    const meldt = klokkeløp.meld(løp, løper, effektivtNavn, melding)
    if (!meldt) throw new HttpFeil(400, 'Ugyldig resultat.')
    klokkeløp.finnISporet(løp.id, meldt.id, () => løpsspor.forResultat(løp.id, meldt.id))
    // Med det som er funnet i sporet og rettet av verten, som i resultatlista.
    const resultater = klokkeløp.resultater(løp.id)
    const resultat = resultater.find((r) => r.id === meldt.id) ?? meldt
    const plass = plassering(
      iSammeKlasse(resultater, resultat),
      resultat.id,
      løp.løyper.find((l) => l.id === resultat.løype),
    )
    // I en poengløype også poengene (`pp`) og hvor mange bak vinneren (`pb`).
    send(
      res,
      200,
      plass
        ? {
            ok: 1,
            pl: plass.plass,
            av: plass.av,
            bak: plass.bak,
            ...(plass.poeng !== undefined ? { pp: plass.poeng, pb: plass.poengbak ?? 0 } : {}),
          }
        : { ok: 1 },
    )
  })

  /**
   * Strekktidene klokka viser etter løpet, for forsøket `n`: tidene flyttet
   * dit sporet var nærmest postene, hvor langt bak den beste og plassen på
   * hvert strekk, og plassen i klassen (`klokkestrekk`). Klokka spør når
   * tidene og sporet er sendt, og når strekktidene åpnes.
   */
  forLøp('GET', '/api/klokke/lop/strekk/:n', ({ res, params }, løp, { løper }) => {
    const n = Number(params.n)
    if (!Number.isInteger(n) || n < 0) throw new HttpFeil(400, 'Ugyldig forsøk.')
    const id = resultatId(løper, n)
    const resultater = klokkeløp.resultater(løp.id)
    const eget = resultater.find((r) => r.id === id)
    const løype = eget ? løp.løyper.find((l) => l.id === eget.løype) : undefined
    // Er resultatet ført i en annen løype eller gafling enn den som ble valgt på
    // klokka, har klokka andre poster enn tidene her: da viser den sine egne.
    if (!eget || !løype || eget.valgtGafling || eget.valgtLøype) throw new HttpFeil(404, 'Fant ikke resultatet.', 'ukjent-resultat')
    const strekk = klokkestrekk(
      resultater,
      id,
      løype,
      løpsspor.harSpor(løp.id, id),
      løp.løyper.filter((l) => grunnløype(l) === grunnløype(løype)),
    )
    if (!strekk) throw new HttpFeil(404, 'Fant ikke resultatet.', 'ukjent-resultat')
    send(res, 200, strekk)
  })

  /**
   * En bit av sporet klokka har tatt opp i løpet, se klokke/source/Lopsspor.mc.
   * Bitene kan komme lenge etter løpet, i hvilken som helst rekkefølge og
   * kanskje to ganger: de flettes inn på tid i sporet til resultatet.
   */
  forLøp('POST', '/api/klokke/lop/spor', async ({ req, res }, løp, { løper, navn }) => {
    const rå = await lesJson<Record<string, unknown>>(req, MAKS_KLOKKEBIT + 1024)
    const bit = lesKlokkebit(rå)
    if (!bit) throw new HttpFeil(400, 'Ugyldig spor.')
    const resultat = resultatId(løper, bit.n)
    if (klokkeløp.erSlettet(løp.id, resultat)) {
      send(res, 200, { ok: 1 })
      return
    }
    if (!løpsspor.harSpor(løp.id, resultat) && løpsspor.antallILøpet(løp.id) >= MAKS_KLOKKER_PER_LØP + MAKS_FILER_PER_LØP) {
      throw new HttpFeil(409, 'Løpet er fullt.', 'fullt')
    }
    const effektivtNavn =
      typeof rå.navn === 'string' && rå.navn.trim() ? rå.navn.trim().slice(0, 60) : navn
    løpsspor.leggTilFraKlokke({
      eventId: løp.eventId,
      løpId: løp.id,
      resultat,
      navn: effektivtNavn,
      punkter: bit.punkter,
      puls: bit.puls,
    })
    klokkeløp.finnISporet(løp.id, resultat, () => løpsspor.forResultat(løp.id, resultat))
    send(res, 200, { ok: 1 })
  })

  /**
   * Løpet med koden for en åpen rute på resultatsida, med bremsen fra
   * innloggingen foran, som ved koblingen: koden er adgangen.
   */
  const løpForResultatside = (req: import('node:http').IncomingMessage, kode: string) => {
    const avsender = avsenderFor(req)
    const venteMs = portvakt.sperretI(avsender)
    if (venteMs > 0) {
      throw new HttpFeil(429, `For mange forsøk. Prøv igjen om ${Math.ceil(venteMs / 60000)} minutter.`, 'for-mange-forsøk')
    }
    const løp = klokkeløp.medKode(kode)
    if (!løp) {
      portvakt.registrerFeil(avsender)
      throw new HttpFeil(404, 'Fant ikke løpet.', 'ukjent-løp')
    }
    return løp
  }

  // --- Hvem som kan laste opp spor på resultatsida ---
  //
  // Verten velger per løp (`Klokkeløp.opplasting`). De som er logget inn i
  // appen, slipper alltid til. Med `eventor` slipper også Eventor-brukere fra
  // andre klubber til: de logges ikke inn i appen, men får en kapsel som bare
  // gjelder opplastingen (`OPPLASTER_COOKIE`), holdt i minnet her.
  const OPPLASTER_LEVETID_MS = 12 * 60 * 60 * 1000
  const MAKS_OPPLASTERE = 2000
  const eventoropplaster = (req: import('node:http').IncomingMessage) => {
    const nøkkel = lesCookie(req.headers.cookie, OPPLASTER_COOKIE)
    const funnet = nøkkel ? eventoropplastere.get(nøkkel) : undefined
    return funnet && funnet.utløper > Date.now() ? funnet : null
  }
  const eventorForLøp = (løp: Klokkeløp) => løp.opplasting === 'eventor' && Boolean(oppsett.eventorperson)

  /** Den som kan laste opp i løpet, med navnet som føres på resultatet; `null`: ingen. */
  const opplasterI = (
    req: import('node:http').IncomingMessage,
    løp: Klokkeløp,
  ): { lastetOppAv?: string } | null => {
    const hvem = adgang.hvem(req)
    if (hvem?.slag === 'bruker') return { lastetOppAv: hvem.bruker.navn }
    if (hvem?.slag === 'felles') return {}
    if (løp.opplasting === 'alle') return {}
    if (eventorForLøp(løp)) {
      const person = eventoropplaster(req)
      if (person) return { lastetOppAv: `${person.navn} (Eventor)` }
    }
    return null
  }

  /**
   * Logger en Eventor-bruker fra hvilken som helst klubb inn til
   * opplastingen i et løp som slipper alle med Eventor til. Gir ingen tilgang
   * til appen: kapselen gjelder bare `/api/lop`, og bare så lenge løpet
   * slipper Eventor til.
   */
  ruter.legg('POST', '/api/lop/:kode/eventor', async ({ req, res, params }) => {
    const løp = løpForResultatside(req, params.kode)
    if (!erOffentlig(løp) && !erInnlogget(req)) {
      throw new HttpFeil(401, 'Logg inn for å se dette løpet.', 'ikke-innlogget')
    }
    if (!eventorForLøp(løp) || !oppsett.eventorperson) {
      throw new HttpFeil(403, 'Løpet tar ikke imot spor fra Eventor-brukere.', 'ikke-eventor')
    }
    const kropp = await lesJson<{ brukernavn?: unknown; passord?: unknown }>(req, MAKS_INNLOGGING)
    const brukernavn = typeof kropp?.brukernavn === 'string' ? kropp.brukernavn.trim() : ''
    const passord = typeof kropp?.passord === 'string' ? kropp.passord : ''
    if (!brukernavn || !passord) throw new HttpFeil(400, 'Skriv brukernavn og passord.')
    let person
    try {
      person = await oppsett.eventorperson(brukernavn, passord)
    } catch (feil) {
      if (feil instanceof EventorNede) throw new HttpFeil(502, feil.message, 'eventor-nede')
      throw feil
    }
    if (!person) {
      portvakt.registrerFeil(avsenderFor(req))
      throw new HttpFeil(401, 'Feil brukernavn eller passord.', 'feil-passord')
    }
    const nå = Date.now()
    for (const [n, o] of eventoropplastere) if (o.utløper <= nå) eventoropplastere.delete(n)
    while (eventoropplastere.size >= MAKS_OPPLASTERE) {
      const eldste = eventoropplastere.keys().next().value
      if (eldste === undefined) break
      eventoropplastere.delete(eldste)
    }
    const nøkkel = randomBytes(24).toString('base64url')
    eventoropplastere.set(nøkkel, { navn: person.navn, utløper: nå + OPPLASTER_LEVETID_MS })
    res.setHeader(
      'set-cookie',
      [
        `${OPPLASTER_COOKIE}=${nøkkel}`,
        'Path=/',
        `Max-Age=${OPPLASTER_LEVETID_MS / 1000}`,
        'HttpOnly',
        'SameSite=Lax',
        ...(sikkerFor(req) ? ['Secure'] : []),
      ].join('; '),
    )
    send(res, 200, { navn: person.navn })
  })

  /**
   * Løpet klokkeappen alt har sendt, som fila er en kopi av, når fila har puls
   * fra det: sporene følger hverandre (`avstandISammeLøp`). Løp flere sammen, går
   * det med navnet som er skrevet, foran, og så det nærmeste.
   */
  const løpetFraKlokka = (løp: Klokkeløp, navn: string, punkter: Sporpunkt[], puls: Pulspunkt[]) => {
    if (puls.length === 0) return null
    const resultater = klokkeløp.resultater(løp.id)
    const funnet = løpsspor
      .fraKlokka(løp.id, punkter[0][2], punkter[punkter.length - 1][2])
      .flatMap((s) => {
        const r = resultater.find((x) => x.id === s.resultat)
        const avstand = r ? avstandISammeLøp(s.punkter, punkter) : null
        const [fra, til] = [s.punkter[0][2], s.punkter[s.punkter.length - 1][2]]
        if (!r || avstand === null || !puls.some(([t]) => t >= fra && t <= til)) return []
        // Med brikketider står løperen med navnet fra Eventor i lista.
        const iLista = (!r.navnSatt && klokkeløp.passeringer(løp.id, r.id)?.navn) || r.navn
        const samme = [iLista, r.navn].some((n) => navnenøkkel(n) === navnenøkkel(navn))
        const løype = løp.løyper.find((l) => l.id === r.løype)
        return [{ id: r.id, navn: iLista, løype: løype?.navn ?? '', start: fra, samme, avstand }]
      })
      .sort((a, b) => Number(b.samme) - Number(a.samme) || a.avstand - b.avstand)
    if (funnet.length === 0) return null
    const { id, navn: løper, løype, start } = funnet[0]
    return { id, navn: løper, løype, start }
  }

  /**
   * Et spor lastet opp på resultatsida, av en som løp uten klokkeappen (eller
   * når klokka ikke fikk sendt): `?l=<løype>&k=<klasse>&navn=<navn>&filnavn=<fil>`, med
   * fila rå i kroppen. Tidene regnes av sporet (`lib/stempling.ts`) og står i
   * resultatlista med et merke. Sporet kortes til løpet; fila tas vare på.
   *
   * Har klokkeappen alt sendt det samme løpet, og fila har pulsen, svarer ruta
   * 409 `samme-løp` med løpet den fant (`samme`), og ingenting lagres. Sida spør
   * da løperen, og sender fila igjen med `&puls=<resultat>`, som legger bare pulsen til
   * det resultatet, eller med `&ny=1`, som gir en egen rad likevel.
   */
  ruter.legg('POST', '/api/lop/:kode/spor', async ({ req, res, params }) => {
    // Den som slipper til (`opplasterI`), kan laste opp for andre løpere
    // også, og når som helst, så lenge løpet finnes.
    const løp = løpForResultatside(req, params.kode)
    if (!erOffentlig(løp) && !erInnlogget(req)) {
      throw new HttpFeil(401, 'Logg inn for å laste opp et spor.', 'ikke-innlogget')
    }
    const opplaster = opplasterI(req, løp)
    if (!opplaster) {
      throw new HttpFeil(
        401,
        eventorForLøp(løp)
          ? 'Logg inn med Eventor for å laste opp et spor.'
          : 'Logg inn for å laste opp et spor.',
        'ikke-innlogget',
      )
    }
    const url = new URL(req.url ?? '/', 'http://x')
    // Pulsen til et løp som alt ligger her, er ikke et spor til.
    const pulsTil = url.searchParams.get('puls')
    if (pulsTil === null && klokkeløp.antallFraFil(løp.id) >= MAKS_FILER_PER_LØP) {
      throw new HttpFeil(429, 'Løpet har fått så mange spor det kan ta imot.', 'fullt')
    }
    const filnavn = (url.searchParams.get('filnavn') ?? '').trim().slice(0, 200)
    if (!/\.(gpx|fit)$/i.test(filnavn)) {
      throw new HttpFeil(415, 'Bare GPX- og FIT-filer kan lastes opp.')
    }
    const navn = (url.searchParams.get('navn') ?? '').trim().slice(0, 60)
    if (!navn) throw new HttpFeil(400, 'Skriv navnet ditt.')
    const indeks = Number(url.searchParams.get('l'))
    const løype = Number.isInteger(indeks) ? løp.løyper[indeks] : undefined
    if (!løype) throw new HttpFeil(400, 'Velg løypa du løp.')
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_FIL_PÅ_RESULTATSIDA) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const data = new Uint8Array(await lesKropp(req, MAKS_FIL_PÅ_RESULTATSIDA))
    if (data.length === 0) throw new HttpFeil(400, 'Tom fil.')
    let punkter
    try {
      punkter = iTidsrekkefølge(lesSporbytes(filnavn, data))
    } catch (feil) {
      throw new HttpFeil(422, feil instanceof Error ? feil.message : 'Fikk ikke lest fila.')
    }
    const puls = lesPulsbytes(filnavn, data)
    if (pulsTil !== null) {
      const spor = løpsspor
        .fraKlokka(løp.id, punkter[0][2], punkter[punkter.length - 1][2])
        .find((s) => s.resultat === pulsTil)
      if (!spor || avstandISammeLøp(spor.punkter, punkter) === null) {
        throw new HttpFeil(422, 'Fila er ikke fra det samme løpet som sporet fra klokka.', 'ikke-samme-løp')
      }
      const antall = løpsspor.leggTilPulsFraFil(løp.id, pulsTil, puls)
      if (antall === 0) throw new HttpFeil(422, 'Fila har ingen puls fra løpet.', 'ingen-puls')
      send(res, 200, { ok: true, puls: antall })
      return
    }
    const samme = url.searchParams.get('ny') === '1' ? null : løpetFraKlokka(løp, navn, punkter, puls)
    if (samme) {
      send(res, 409, {
        error: `Løpet til ${samme.navn} ligger her alt, fra klokka. Last sida på nytt for å legge pulsen til det.`,
        code: 'samme-løp',
        samme,
      })
      return
    }
    // Er løypa gaflet, avgjør sporet hvilken gafling det var.
    const varianter = løp.løyper.filter((l) => grunnløype(l) === grunnløype(løype))
    const funnet = stempleGafling(varianter, løp.radius, punkter)
    if (!funnet) {
      const navnet = løype.gafling?.navn ?? løype.navn
      throw new HttpFeil(422, `Sporet går ikke gjennom starten i ${navnet}. Er det riktig løype?`, 'ingen-start')
    }
    const { stempling } = funnet
    // Løpet, med et minutt før og etter.
    const løpet = punkter.filter((p) => p[2] >= stempling.fra - 60_000 && p[2] <= stempling.til + 60_000)
    const resultat = klokkeløp.meldFraFil(
      løp,
      funnet.løype,
      navn,
      stempling,
      opplaster.lastetOppAv,
      url.searchParams.get('k') ?? undefined,
    )
    const info = løpsspor.lagre({
      eventId: løp.eventId,
      navn,
      kilde: 'fil',
      filnavn,
      punkter: løpet.length > 0 ? løpet : punkter,
      original: data,
    })
    løpsspor.knytt(info.id, løp.id, resultat.id)
    send(res, 200, { ok: true, resultat })
  })

  /**
   * «Se sporene» på resultatsida: fra `visesFra(løpet)` gir koden innsyn i
   * løypene og sporene i løpet, gjennom en gjestelenke laget for løpet
   * (`Gjestelager.forLøp`). Svaret setter gjestekapselen og gir nøkkelen,
   * så sida kan åpne appen med den. Også den som har tilgang til
   * arrangementet selv, får publikumsavspillingen herfra, ikke løpet.
   */
  ruter.legg('POST', '/api/lop/:kode/visning', ({ req, res, params }) => {
    const løp = løpForResultatside(req, params.kode)
    if (!klokkeløp.kanSes(løp)) {
      throw new HttpFeil(403, 'Kartet og sporene er ikke åpne ennå.', 'ikke-ennå')
    }
    if (!erOffentlig(løp) && !erInnlogget(req)) {
      throw new HttpFeil(403, 'Sporene i løpet er bare for innloggede.', 'ikke-offentlig')
    }
    const lenke = gjester.forLøp(løp.eventId, løp.id, {
      navn: `Sporene fra ${løp.tittel}`.slice(0, 80),
      løyper: grunnløyper(løp.løyper).map((l) => ({ id: l.id, navn: l.navn })),
    })
    res.setHeader('set-cookie', gjestekapsel(lenke.nøkkel, sikkerFor(req)))
    send(res, 200, { nøkkel: lenke.nøkkel })
  })

  /**
   * Resultatsida, `/lop/<kode>`: åpen, for løperne har ingen bruker. Koden er
   * adgangen, så bremsen fra innloggingen står foran, som ved koblingen.
   */
  const resultatside = ({ req, res, params }: Parameters<Handler>[0]) => {
    const kode = params.kode ?? null
    // `?publikum`: sida slik den som ikke er logget inn, ser den — til «Som
    // publikum» i Spor i appen. Den viser bare mindre, så den er åpen.
    const somPublikum = new URL(req.url ?? '/', 'http://x').searchParams.has('publikum')
    const innlogget = !somPublikum && erInnlogget(req)
    let side: string
    if (kode === null) {
      // Arkivet: alle løpene i klubben for den som er logget inn, ellers de åpne.
      const nå = Date.now()
      const løpene = klokkeløp
        .alle()
        // Et løp som ikke er offentlig, står bare i arkivet for innloggede.
        // Et offentlig løp står der først når kartet og sporene er åpne:
        // koden i lenka gir postene til hvem som helst med en klokke.
        .filter((l) => innlogget || (erOffentlig(l) && klokkeløp.kanSes(l)))
        .map((l) => ({
          id: l.id,
          kode: l.kode,
          tittel: l.tittel,
          dato: løpsdag(l, l.første === null ? [] : [l.første]),
          løyper: l.løyper,
          antall: l.antall,
          åpentTil: !erÅpent(l, nå) ? null : iBiblioteket(l.bibliotek, nå) ? (l.bibliotek?.til ?? ('alltid' as const)) : l.utløper,
          // Postene, og da løypa på sida, er for alle først når kartet er det.
          kartFra: klokkeløp.kanSes(l) ? null : visesFra(l),
        }))
      const siste = fremsteLøp(løpene)
      side = løpsarkiv(
        løpene,
        innlogget,
        siste ? resultatgrupper(siste.løyper, medBrikketider(klokkeløp.resultater(siste.id))) : [],
      )
    } else {
      const avsender = avsenderFor(req)
      const sperret = portvakt.sperretI(avsender) > 0
      const løp = sperret ? null : klokkeløp.medKode(kode)
      if (!sperret && !løp) portvakt.registrerFeil(avsender)
      side = løpsside(kode, løp, løp ? klokkeløp.resultater(løp.id) : [], {
        kanSes: løp ? klokkeløp.kanSes(løp) : false,
        innlogget,
        kanLasteOpp: løp
          ? somPublikum
            ? løp.opplasting === 'alle'
            : opplasterI(req, løp) !== null
          : false,
        eventor: løp ? eventorForLøp(løp) : false,
        åpent: løp ? erÅpent(løp, Date.now()) : false,
      })
    }
    const { html, csp } = medSkriptNonce(side)
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(html),
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'content-security-policy': csp,
    })
    res.end(req.method === 'HEAD' ? undefined : html)
  }
  ruter.legg('GET', '/lop', resultatside)
  ruter.legg('GET', '/lop/:kode', resultatside)

  /**
   * Egen adresse for avspillingen av sporene i et klokkeløp (`/lop/<kode>/kart`),
   * så nettleser-oppfrisk, deling og bokmerker holder seg i selve avspillingen
   * i stedet for å falle tilbake på hovedsida til instansen.
   */
  ruter.legg('GET', '/lop/:kode/kart', ({ req, res, params }) => {
    const avsender = avsenderFor(req)
    const kode = params.kode
    const sperret = portvakt.sperretI(avsender) > 0
    const løp = sperret ? null : klokkeløp.medKode(kode)
    if (!løp) {
      if (!sperret) portvakt.registrerFeil(avsender)
      res.writeHead(302, { location: `/lop/${encodeURIComponent(kode)}` }).end()
      return
    }
    if (!erOffentlig(løp) && !erInnlogget(req)) {
      const til = req.url ?? `/lop/${encodeURIComponent(kode)}/kart`
      res.writeHead(302, { location: `/?til=${encodeURIComponent(til)}` }).end()
      return
    }
    if (!klokkeløp.kanSes(løp)) {
      res.writeHead(302, { location: `/lop/${encodeURIComponent(kode)}` }).end()
      return
    }
    const lenke = gjester.forLøp(løp.eventId, løp.id, {
      navn: `Sporene fra ${løp.tittel}`.slice(0, 80),
      løyper: grunnløyper(løp.løyper).map((l) => ({ id: l.id, navn: l.navn })),
    })
    res.setHeader('set-cookie', gjestekapsel(lenke.nøkkel, sikkerFor(req)))
    if (oppsett.serverApp) {
      oppsett.serverApp(req, res)
      return
    }
    // Uten app-skall (f.eks. i enhetstester uten dist/): svar med nøkkelen.
    send(res, 200, { nøkkel: lenke.nøkkel })
  })
}
