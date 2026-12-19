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
import type { Rutekontekst } from '../api.ts'
import { MAKS_KROPP_KARTINFO } from './felles.ts'

/** Det klubben har felles på tjenesten: fargeoppsettene, klubbprofilen, logoene og sponsorene. */
export function klubbruter(k: Rutekontekst) {
  const { spørrer, klubbfarger, erAdministrator, lukket, oppsett, klubblogoer, krevId } = k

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

  /**
   * Klubbprofilen: kortnavnet, fargene og bildene arkmalene og logobanken
   * bygges av, eller `null`. Lest fra mappa ved hver henting.
   */
  lukket('GET', '/api/klubbprofil', ({ res }) => {
    send(res, 200, { profil: oppsett.klubbprofil ? lesProfilmappe(oppsett.klubbprofil).profil : null })
  })

  // --- Klubbens logoer -------------------------------------------------------
  //
  // Sponsorene og de andre bildene klubben har lagt i logobanken, se
  // `src/lib/klubblogoer.ts`. Alle innloggede ser dem; en administrator
  // (rollen), eller hvem som helst med det felles passordet, der alle er
  // eiere, legger inn, endrer og tar bort. Gjester slipper ikke til.

  const kanStyreLogoer = (req: import('node:http').IncomingMessage) =>
    spørrer(req).hvem.slag === 'felles' || erAdministrator(req)

  const logoadministrator = (req: import('node:http').IncomingMessage) => {
    if (!kanStyreLogoer(req)) {
      throw new HttpFeil(403, 'Bare en administrator kan endre klubbens logoer.', 'ikke-admin')
    }
    const { hvem } = spørrer(req)
    return hvem.slag === 'bruker' ? hvem.bruker.navn : 'en med det felles passordet'
  }

  const logoliste = (req: import('node:http').IncomingMessage): Klubblogoliste => ({
    logoer: klubblogoer.liste(),
    kanStyre: kanStyreLogoer(req),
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
    const hvem = logoadministrator(req)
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
    logoadministrator(req)
    const felt = logofelt(await lesJson<unknown>(req, MAKS_LOGODATA + 16 * 1024))
    if (!klubblogoer.endre(params.id, felt)) throw new HttpFeil(404, 'Fant ikke logoen.', 'ukjent-logo')
    send(res, 200, logoliste(req))
  })

  lukket('DELETE', '/api/klubblogoer/:id', ({ req, res, params }) => {
    const hvem = logoadministrator(req)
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
