import { erAdmin } from '../../../src/lib/tilgang.ts'
import { HttpFeil, lesJson, send } from '../http.ts'
import { lesProfilmappe } from '../klubbprofil.ts'
import {
  lesKlubblogofelt,
  MAKS_KLUBBLOGOER,
  MAKS_LOGODATA,
  type Klubblogoliste,
} from '../../../src/lib/klubblogoer.ts'
import { lesKlubbfargefelt, type Klubbfargeliste } from '../../../src/lib/klubbfarger.ts'
import { lesNyKlubbprofil, MAKS_PROFILDATA, type Klubbprofilsvar } from '../../../src/lib/klubbprofilformat.ts'
import type { Rutekontekst } from '../api.ts'
import { MAKS_KROPP_KARTINFO } from './felles.ts'

/** Det klubben har felles på tjenesten: fargeoppsettene, klubbprofilen, logoene og sponsorene. */
export function klubbruter(k: Rutekontekst) {
  const { spørrer, klubbfarger, erAdministrator, lukket, oppsett, klubblogoer, klubbprofiler, krevId } = k

  /** Logoene og klubbprofilen styres av en administrator, eller alle med det felles passordet. */
  const kanStyreKlubben = (req: import('node:http').IncomingMessage) =>
    spørrer(req).hvem.slag === 'felles' || erAdministrator(req)

  const klubbadministrator = (req: import('node:http').IncomingMessage, avslag: string) => {
    if (!kanStyreKlubben(req)) throw new HttpFeil(403, avslag, 'ikke-admin')
    const { hvem } = spørrer(req)
    return hvem.slag === 'bruker' ? hvem.bruker.navn : 'en med det felles passordet'
  }

  // --- Klubbens fargeoppsett --------------------------------------------------
  //
  // Kartfarger klubben har lagret, se `src/lib/klubbfarger.ts`. Alle
  // innloggede ser dem; en administrator (rollen, som kartarkivet) lagrer,
  // endrer og tar bort. Gjester slipper ikke til.

  const fargeadministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || !erAdmin(hvem.bruker)) {
      throw new HttpFeil(403, 'Bare en administrator kan lagre klubbens fargeoppsett.', 'ikke-admin')
    }
    return hvem.bruker
  }

  const fargeliste = (req: import('node:http').IncomingMessage): Klubbfargeliste => ({
    oppsett: klubbfarger.liste(),
    kanStyre: erAdministrator(req),
  })

  const fargefelt = (kropp: unknown) => {
    try {
      return lesKlubbfargefelt(kropp ?? {})
    } catch (feil) {
      throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
    }
  }

  lukket('GET', '/api/klubbfarger', ({ req, res }) => {
    send(res, 200, fargeliste(req))
  })

  /** Lagrer et nytt oppsett: `navn` og `justering` må med. */
  lukket('POST', '/api/klubbfarger', async ({ req, res }) => {
    const admin = fargeadministrator(req)
    const felt = fargefelt(await lesJson<unknown>(req, 4 * MAKS_KROPP_KARTINFO))
    if (!felt.navn) throw new HttpFeil(400, 'Fargeoppsettet må ha et navn.', 'mangler-navn')
    if (!felt.justering) throw new HttpFeil(400, 'Fargeoppsettet endrer ingen farger.')
    const o = klubbfarger.opprett({
      navn: felt.navn,
      beskrivelse: felt.beskrivelse ?? '',
      justering: felt.justering,
      fargenavn: felt.fargenavn ?? {},
      kart: felt.kart ?? [],
    })
    console.info(`[server] ${admin.navn} lagret fargeoppsettet «${o.navn}» for klubben`)
    send(res, 201, { ...fargeliste(req), id: o.id })
  })

  /** Endrer det som står i kroppen: `navn`, `beskrivelse`, `justering`, `fargenavn`, `kart`. */
  lukket('PUT', '/api/klubbfarger/:id', async ({ req, res, params }) => {
    fargeadministrator(req)
    const felt = fargefelt(await lesJson<unknown>(req, 4 * MAKS_KROPP_KARTINFO))
    if (!klubbfarger.endre(params.id, felt)) {
      throw new HttpFeil(404, 'Fant ikke fargeoppsettet.', 'ukjent-fargeoppsett')
    }
    send(res, 200, fargeliste(req))
  })

  lukket('DELETE', '/api/klubbfarger/:id', ({ req, res, params }) => {
    const admin = fargeadministrator(req)
    const før = klubbfarger.finn(params.id)
    if (!før) throw new HttpFeil(404, 'Fant ikke fargeoppsettet.', 'ukjent-fargeoppsett')
    klubbfarger.slett(params.id)
    console.info(`[server] ${admin.navn} tok fargeoppsettet «${før.navn}» bort`)
    send(res, 200, fargeliste(req))
  })

  // --- Klubbprofilen ----------------------------------------------------------
  //
  // Kortnavnet, fargene og bildene arkmalene og logobanken bygges av, og
  // klubbens utskriftsinnstillinger. Den som er lagret i appen, går foran
  // mappa verten har lagt inn (lest ved hver henting). Endres av de samme som
  // klubbens logoer.

  const profilsvar = (req: import('node:http').IncomingMessage): Klubbprofilsvar => {
    const lagret = klubbprofiler.hent()
    const mappe = oppsett.klubbprofil ? lesProfilmappe(oppsett.klubbprofil).profil : null
    return {
      profil: lagret ?? mappe,
      kilde: lagret ? 'app' : mappe ? 'mappe' : null,
      harMappe: mappe !== null,
      kanStyre: kanStyreKlubben(req),
    }
  }

  lukket('GET', '/api/klubbprofil', ({ req, res }) => {
    send(res, 200, profilsvar(req))
  })

  /** Lagrer hele profilen, med bildene i. */
  lukket('PUT', '/api/klubbprofil', async ({ req, res }) => {
    const hvem = klubbadministrator(req, 'Bare en administrator kan endre klubbprofilen.')
    const kropp = await lesJson<unknown>(req, MAKS_PROFILDATA + 256 * 1024)
    let profil
    try {
      profil = lesNyKlubbprofil(kropp)
    } catch (feil) {
      throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
    }
    klubbprofiler.lagre(profil)
    console.info(`[server] ${hvem} lagret klubbprofilen «${profil.kortnavn}»`)
    send(res, 200, profilsvar(req))
  })

  /** Tar bort den lagrede profilen; mappa gjelder igjen. */
  lukket('DELETE', '/api/klubbprofil', ({ req, res }) => {
    const hvem = klubbadministrator(req, 'Bare en administrator kan endre klubbprofilen.')
    klubbprofiler.slett()
    console.info(`[server] ${hvem} tok bort klubbprofilen lagret i appen`)
    send(res, 200, profilsvar(req))
  })

  // --- Klubbens logoer -------------------------------------------------------
  //
  // Sponsorene og de andre bildene klubben har lagt i logobanken, se
  // `src/lib/klubblogoer.ts`. Alle innloggede ser dem; en administrator
  // (rollen), eller hvem som helst med det felles passordet, der alle er
  // eiere, legger inn, endrer og tar bort. Gjester slipper ikke til.

  const logoliste = (req: import('node:http').IncomingMessage): Klubblogoliste => ({
    logoer: klubblogoer.liste(),
    kanStyre: kanStyreKlubben(req),
  })

  const logofelt = (kropp: unknown) => {
    try {
      return lesKlubblogofelt(kropp ?? {})
    } catch (feil) {
      throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
    }
  }

  lukket('GET', '/api/klubblogoer', ({ req, res }) => {
    send(res, 200, logoliste(req))
  })

  /** Legger inn en logo: `navn`, `format`, `data` og `forhold` må med, `slag` kan. */
  lukket('POST', '/api/klubblogoer', async ({ req, res }) => {
    const hvem = klubbadministrator(req, 'Bare en administrator kan endre klubbens logoer.')
    const felt = logofelt(await lesJson<unknown>(req, MAKS_LOGODATA + 16 * 1024))
    if (!felt.navn) throw new HttpFeil(400, 'Logoen må ha et navn.', 'mangler-navn')
    if (!felt.format || !felt.data || !felt.forhold) throw new HttpFeil(400, 'Bildet mangler.')
    if (klubblogoer.antall() >= MAKS_KLUBBLOGOER) {
      throw new HttpFeil(409, `Klubben har alt ${MAKS_KLUBBLOGOER} logoer. Ta bort noen først.`, 'fullt')
    }
    const logo = klubblogoer.opprett({
      navn: felt.navn,
      slag: felt.slag ?? 'annet',
      format: felt.format,
      data: felt.data,
      forhold: felt.forhold,
    })
    console.info(`[server] ${hvem} la logoen «${logo.navn}» i klubbens logoer`)
    send(res, 201, { ...logoliste(req), id: logo.id })
  })

  /** Endrer det som står i kroppen: `navn`, `slag`, eller bildet (`format`, `data`, `forhold`). */
  lukket('PUT', '/api/klubblogoer/:id', async ({ req, res, params }) => {
    klubbadministrator(req, 'Bare en administrator kan endre klubbens logoer.')
    const felt = logofelt(await lesJson<unknown>(req, MAKS_LOGODATA + 16 * 1024))
    if (!klubblogoer.endre(params.id, felt)) throw new HttpFeil(404, 'Fant ikke logoen.', 'ukjent-logo')
    send(res, 200, logoliste(req))
  })

  lukket('DELETE', '/api/klubblogoer/:id', ({ req, res, params }) => {
    const hvem = klubbadministrator(req, 'Bare en administrator kan endre klubbens logoer.')
    const før = klubblogoer.finn(params.id)
    if (!før) throw new HttpFeil(404, 'Fant ikke logoen.', 'ukjent-logo')
    klubblogoer.slett(params.id)
    console.info(`[server] ${hvem} tok logoen «${før.navn}» ut av klubbens logoer`)
    send(res, 200, logoliste(req))
  })

  /**
   * Sponsorene til arrangementet fra arrangørsystemet, med logoene: `{ sponsorer }`,
   * `{ feil }` når arrangørsystemet sier hva som mangler, eller `null` uten
   * koblingen (`ARRANGORSYSTEM`).
   */
  lukket('GET', '/api/events/:kode/sponsorer', async ({ res, params }) => {
    const eventId = krevId(params.kode)
    send(res, 200, oppsett.arrangørsystem && oppsett.sponsorer ? await oppsett.sponsorer(eventId) : null)
  })

  /** Sponsorene til alle klubbene i arrangørsystemet, uten løp. Som over. */
  lukket('GET', '/api/sponsorer', async ({ res }) => {
    send(res, 200, oppsett.arrangørsystem && oppsett.sponsorer ? await oppsett.sponsorer(null) : null)
  })
}
