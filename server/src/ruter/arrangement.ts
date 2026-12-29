import { erGyldigNøkkel } from '../../../src/lib/deling.ts'
import { lesKartinfo, type Kartinfo } from '../../../src/lib/kartinfo.ts'
import { lesFargejustering, type Fargejustering } from '../../../src/lib/fargejustering.ts'
import { lesModuler, type Modul } from '../../../src/lib/moduler.ts'
import { lesPostmarkering, type Postmarkering } from '../../../src/lib/postmarkering.ts'
import { lesSerie } from '../../../src/lib/serie.ts'
import { lesLøperlister, type Løperlister } from '../../../src/lib/loperliste.ts'
import { lesTrinnoppsett, type Trinnoppsett } from '../../../src/lib/trinnoppsett.ts'
import { lesDelteUtgaver, type DelteUtgaver } from '../../../src/lib/trykk/delteUtgaver.ts'
import { lesKartkropp, type Kartkropp } from '../../../src/lib/kartkropp.ts'
import { lesPostregister, type Postregister } from '../../../src/lib/postregister.ts'
import { lesPlan, type Klasseplan } from '../../../src/lib/utkast.ts'
import { harRett, type Rett } from '../../../src/lib/tilgang.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import type { DelingsArrangement } from '../store.ts'
import type { Rutekontekst } from '../api.ts'

/**
 * Løpsdatoen slik appen lagrer den, se `StoredEvent.eventDate`.
 *
 * Bare starten sjekkes: oppryddingen leser de ti første tegnene, og en avsender
 * som sender med et klokkeslett skal ikke avvises for det.
 */
const DATO = /^\d{4}-\d{2}-\d{2}/

/** Retten som kreves for å endre hvert felt på selve arrangementet. */
const FELTRETT = {
  title: 'løyper',
  eventDate: 'løyper',
  courseRevId: 'løyper',
  controlCount: 'løyper',
  plan: 'løyper',
  postregister: 'løyper',
  kartfarger: 'løyper',
  moduler: 'løyper',
  trinnoppsett: 'løyper',
  postmarkering: 'løyper',
  utskriftsutgaver: 'løyper',
  serie: 'løyper',
  løperlister: 'løyper',
  mapRevId: 'kart',
  kartinfo: 'kart',
  kartkropp: 'kart',
} as const satisfies Record<string, Rett>

/** Serien fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function serieFra(verdi: unknown): string | null {
  try {
    return lesSerie(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig serie.')
  }
}

/** Løperlistene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function løperlisterFra(verdi: unknown): Løperlister | null {
  try {
    return lesLøperlister(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig løperliste.')
  }
}

/** Planen fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function planFra(verdi: unknown): Klasseplan {
  try {
    return lesPlan(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig klasseplan.')
  }
}

/** Kartopplysningene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function kartinfoFra(verdi: unknown): Kartinfo | null {
  try {
    return lesKartinfo(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldige kartopplysninger.')
  }
}

/** Fargejusteringen fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function kartfargerFra(verdi: unknown): Fargejustering | null {
  try {
    return lesFargejustering(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig fargejustering.')
  }
}

/** Trinnoppsettet fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function trinnoppsettFra(verdi: unknown): Trinnoppsett | null {
  try {
    return lesTrinnoppsett(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig trinnoppsett.')
  }
}

/** Postmarkeringen fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function postmarkeringFra(verdi: unknown): Postmarkering | null {
  try {
    return lesPostmarkering(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig postmarkering.')
  }
}

/** Modulene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function modulerFra(verdi: unknown): Modul[] | null {
  try {
    return lesModuler(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldige moduler.')
  }
}

/** Utgavene og utskriftsinnstillingene fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function utgaverFra(verdi: unknown): DelteUtgaver | null {
  try {
    return lesDelteUtgaver(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldige utgaver.')
  }
}

/** Arbeidsområdet fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function kartkroppFra(verdi: unknown): Kartkropp | null {
  try {
    return lesKartkropp(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig arbeidsområde.')
  }
}

/** Postregisteret fra kroppen, eller 400 med en tekst som sier hva som var galt. */
function registerFra(verdi: unknown): Postregister {
  try {
    return lesPostregister(verdi)
  } catch (err) {
    throw new HttpFeil(400, err instanceof Error ? err.message : 'Ugyldig postregister.')
  }
}

/** Tjenesteoppsettet og selve arrangementet: opprette, hente og endre. */
export function arrangementsruter(k: Rutekontekst) {
  const {
    lukket,
    medArrangør,
    oppsett,
    spørrer,
    adgang,
    store,
    gjestI,
    forGjest,
    krev,
    krevId,
    sendMedMerke,
    utenArrangørsystem,
  } = k

  // --- Arrangement ---------------------------------------------------------

  /**
   * Adressen appen skal snakke med, slik verten har satt den opp.
   *
   * Uten dette måtte adressen skrives inn på hver enhet, og den er ikke til å
   * gjette. Verre: appen nås gjerne på flere adresser — `127.0.0.1:8297` fra
   * verten, en maskin-IP fra lokalnettet — og en delelenke laget der peker et
   * sted mottakeren ikke kommer til. `SERVER_URL` er svaret på «hvor bor dette
   * utenfra», og den settes i `.env` (`SERVER_URL`, eller `DOMENE` med Caddy).
   *
   * `eksternTjeneste` sier om en annen tjeneste har nøkkel hit; bare da tegner
   * appen arkivkartet (src/lib/arkivkart.ts).
   *
   * Kjøretid, ikke byggetid: adressen kunne vært bakt inn i appen under
   * `vite build`, men da måtte bildet bygges på nytt for å flytte tjenesten —
   * og en Raspberry Pi bruker lang tid på det.
   */
  lukket('GET', '/api/konfig', ({ res }) => {
    send(res, 200, { serverUrl: oppsett.serverUrl || null, arrangørsystem: medArrangør, eksternTjeneste: adgang.harTjeneste })
  })

  lukket('POST', '/api/events', async ({ req, res }) => {
    const kropp = await lesJson<{
      id?: string
      shareCode?: string
      title?: string
      eventDate?: string
      plan?: unknown
      postregister?: unknown
      privat?: unknown
    }>(req)

    if (!kropp.shareCode || !erGyldigNøkkel(kropp.shareCode)) {
      throw new HttpFeil(400, 'Ugyldig delingsnøkkel.')
    }
    if (
      typeof kropp.id !== 'string' ||
      typeof kropp.title !== 'string' ||
      typeof kropp.eventDate !== 'string' ||
      !kropp.id ||
      !kropp.title.trim() ||
      !kropp.eventDate
    ) {
      throw new HttpFeil(400, 'Mangler id, navn eller dato.')
    }
    if (!/^[\w-]{1,80}$/.test(kropp.id)) {
      throw new HttpFeil(400, 'Ugyldig arrangements-id.')
    }
    if (!DATO.test(kropp.eventDate)) {
      // Datoen avgjør når filene ryddes bort, se `ryddGamleFiler`. En verdi som
      // ikke er en dato ville aldri blitt gammel nok — eller vært det med en gang.
      throw new HttpFeil(400, 'Datoen må begynne med ÅÅÅÅ-MM-DD.')
    }
    if (store.iPapirkurven(kropp.id, kropp.shareCode)) {
      throw new HttpFeil(
        409,
        'Arrangementet er slettet og ligger i papirkurven på serveren. En administrator kan gjenopprette det.',
        'i-papirkurven',
      )
    }
    if (store.finnArrangement(kropp.shareCode)) {
      throw new HttpFeil(409, 'Delingsnøkkelen er i bruk. Prøv en ny.')
    }
    // Samme arrangement delt to ganger ville kollidert på primærnøkkelen og
    // kommet ut som en serverfeil. Appen skal i stedet få vite at det allerede
    // er delt, så den kan bruke nøkkelen den har framfor å lage en ny.
    if (store.finnArrangementPåId(kropp.id)) {
      throw new HttpFeil(
        409,
        'Arrangementet er allerede delt. Bruk nøkkelen det ble delt med.',
      )
    }

    const opprettet = store.opprettArrangement({
      id: kropp.id,
      shareCode: kropp.shareCode,
      title: kropp.title.trim(),
      eventDate: kropp.eventDate,
      // Klasseplanen og postregisteret kommer fra arrangørsystemet, og tas bare imot
      // når koblingen er på.
      plan: !medArrangør || kropp.plan == null ? null : planFra(kropp.plan),
      postregister:
        !medArrangør || kropp.postregister == null ? null : registerFra(kropp.postregister),
    })
    // Den som deler arrangementet, eier det. Uten en eier ville ingen andre enn
    // en administrator i superadmin-modus kunnet slippe noen inn.
    const { hvem } = spørrer(req)
    if (hvem.slag === 'bruker') {
      adgang.brukere.settNivå(opprettet.id, hvem.bruker.id, 'eier', 'opprettet')
      // Lagret på serveren for at eieren skal ha det på alle enhetene sine,
      // ikke delt: nøkkelen slipper ingen inn før eieren åpner den, eller gir
      // noen tilgang i tilgangslista.
      if (kropp.privat === true) adgang.brukere.settLenkenivå(opprettet.id, 'ingen')
    }
    send(res, 201, opprettet)
  })

  lukket('GET', '/api/events/:kode', ({ req, res, params }) => {
    const lenke = gjestI(req)
    if (lenke) {
      send(res, 200, forGjest(lenke, krev(params.kode)), undefined, req)
      return
    }
    const id = krevId(params.kode)
    sendMedMerke(req, res, store.merke(id, 'event'), () => krev(params.kode))
  })

  lukket('PUT', '/api/events/:kode', async ({ req, res, params }) => {
    const før = krev(params.kode)
    const sendt = await lesJson<Partial<DelingsArrangement>>(req)

    // En gjest endrer ingenting på arrangementet, men appen synker det som for
    // alle andre. Svaret er fasiten, slik det er for den som bare ser.
    const lenke = gjestI(req)
    if (lenke) {
      send(res, 200, forGjest(lenke, før))
      return
    }

    // Appen sender hele arrangementet ved hver synk, også fra en telefon som
    // bare fører poster. Feltene den som spør ikke har rett til å endre, blir
    // derfor stående som de er, framfor at hele synken avvises: svaret under
    // er fasiten, og den som bare ser, mister ingenting på det. Slik kan heller
    // ikke en telefon med et gammelt bilde av arrangementet flytte peket til
    // løypeversjonen tilbake.
    const { nivå } = spørrer(req)
    const kropp: Partial<DelingsArrangement> = { ...sendt }
    for (const [felt, rett] of Object.entries(FELTRETT)) {
      if (!harRett(nivå, rett)) delete kropp[felt as keyof typeof FELTRETT]
    }

    if (
      kropp.title !== undefined &&
      (typeof kropp.title !== 'string' || !kropp.title.trim())
    ) {
      throw new HttpFeil(400, 'Arrangementet må ha et navn.')
    }
    if (
      kropp.eventDate !== undefined &&
      (typeof kropp.eventDate !== 'string' || !DATO.test(kropp.eventDate))
    ) {
      throw new HttpFeil(400, 'Datoen må begynne med ÅÅÅÅ-MM-DD.')
    }
    if (
      kropp.controlCount !== undefined &&
      !(Number.isInteger(kropp.controlCount) && kropp.controlCount >= 0)
    ) {
      throw new HttpFeil(400, 'Antall poster må være et helt tall.')
    }
    // Peket skal stå på en versjon av riktig art i dette arrangementet. Uten
    // sjekken kunne det vise til en versjon som aldri kom fram — og den som ble
    // med på nøkkelen etterpå, fått «delingen er ufullstendig» uten å kunne
    // gjøre noe med det.
    for (const [felt, art] of [
      ['courseRevId', 'løype'],
      ['mapRevId', 'kart'],
    ] as const) {
      const id = kropp[felt]
      if (id === undefined || id === null) continue
      const revisjon = typeof id === 'string' ? store.finnRevisjon(id) : null
      if (!revisjon || revisjon.eventId !== før.id || revisjon.kind !== art) {
        throw new HttpFeil(400, 'Ukjent versjon.', 'ukjent-versjon')
      }
    }

    const oppdatering = {
      ...(kropp.title !== undefined ? { title: kropp.title.trim() } : {}),
      ...(kropp.eventDate !== undefined ? { eventDate: kropp.eventDate } : {}),
      ...(kropp.courseRevId !== undefined
        ? { courseRevId: kropp.courseRevId }
        : {}),
      ...(kropp.mapRevId !== undefined ? { mapRevId: kropp.mapRevId } : {}),
      ...(kropp.controlCount !== undefined
        ? { controlCount: kropp.controlCount }
        : {}),
      // Appen sender aldri planen, så den blir stående ved en vanlig synk.
      // `null` tar den bort: planen er slettet der den ble laget.
      // Begge bare når koblingen til arrangørsystemet er på; ellers blir det som
      // står, stående (og gis ikke ut, se `utenArrangørsystem`).
      ...(medArrangør && kropp.plan !== undefined
        ? { plan: kropp.plan === null ? null : planFra(kropp.plan) }
        : {}),
      // Det samme gjelder postregisteret: det kommer fra utstyrsregisteret i
      // Arrangørsystemet, og appen leser det bare.
      ...(medArrangør && kropp.postregister !== undefined
        ? {
            postregister:
              kropp.postregister === null ? null : registerFra(kropp.postregister),
          }
        : {}),
      // Kartopplysningene kommer fra appen, når noen har endret dem. `null`
      // tar dem bort; uten feltet blir det som står, stående.
      ...(kropp.kartinfo !== undefined ? { kartinfo: kartinfoFra(kropp.kartinfo) } : {}),
      // Fargene i kartet til utskrift går samme vei.
      ...(kropp.kartfarger !== undefined ? { kartfarger: kartfargerFra(kropp.kartfarger) } : {}),
      // Modulene også: `null` er at ingen har valgt, og da gjelder alle.
      ...(kropp.moduler !== undefined ? { moduler: modulerFra(kropp.moduler) } : {}),
      // Trinnoppsettet også: `null` er at ingen har sendt noe.
      ...(kropp.trinnoppsett !== undefined
        ? { trinnoppsett: trinnoppsettFra(kropp.trinnoppsett) }
        : {}),
      // Postmarkeringen også: `null` er at ingen har svart.
      ...(kropp.postmarkering !== undefined
        ? { postmarkering: postmarkeringFra(kropp.postmarkering) }
        : {}),
      // Utgavene og utskriftsinnstillingene også: `null` er at ingen har sendt noe.
      ...(kropp.utskriftsutgaver !== undefined
        ? { utskriftsutgaver: utgaverFra(kropp.utskriftsutgaver) }
        : {}),
      // Arbeidsområdet følger samme regel: `null` er hele kartet, utelatt rører ingenting.
      ...(kropp.kartkropp !== undefined ? { kartkropp: kartkroppFra(kropp.kartkropp) } : {}),
      // Serien også: `null` er ingen serie, se src/lib/serie.ts.
      ...(kropp.serie !== undefined ? { serie: serieFra(kropp.serie) } : {}),
      // Løperlistene også: `null` er ingen løpere.
      ...(kropp.løperlister !== undefined ? { løperlister: løperlisterFra(kropp.løperlister) } : {}),
    }
    const etter =
      Object.keys(oppdatering).length > 0
        ? store.oppdaterArrangement(params.kode, oppdatering)
        : før
    send(res, 200, utenArrangørsystem(etter))

    // Etter svaret, og bare når peket faktisk er flyttet: appen sender hele
    // arrangementet ved hver synk, og et ping per synk ville lært mottakeren å
    // overse dem.
    if (etter?.courseRevId && etter.courseRevId !== før.courseRevId) {
      oppsett.varsle?.({
        eventId: etter.id,
        revisjonId: etter.courseRevId,
        versjon: store.finnRevisjon(etter.courseRevId)?.n ?? null,
      })
    }
  })
}
