import { lesSponsorer, type Sponsorlogo } from '../../src/lib/klubblogoer.ts'
import { arrangørResultatUrl, resultatsignatur, TID_HODE } from './brikketider.ts'
import { SIGNATUR_HODE } from './varsel.ts'

/** Det som signeres i stedet for arrangementet når sponsorene hentes uten løp. */
export const KLUBBNIVÅ = 'sponsorer'

/**
 * Sponsorene fra arrangørsystemet, til logobanken i appen (se
 * `src/lib/klubblogoer.ts`). Arrangørsystemet har sponsorene til
 * arrangørklubbene, med logoene og avtalene, og gir dem for arrangementet
 * (`/api/loypelegging/sponsorer/:eventId` der, ved siden av `VARSEL_URL`),
 * signert som brikketidene (`resultatsignatur`).
 *
 * Med `null` i stedet for arrangementet gis sponsorene til alle klubbene i
 * arrangørsystemet (`/api/loypelegging/sponsorer`), til et løp som ikke er
 * koblet der.
 *
 * `undefined` uten arrangørsystemet i oppsettet.
 */
export function lagSponsorhenter(oppsett: {
  arrangør?: { varselUrl: string; hemmelighet: string }
  fetch?: typeof fetch
  nå?: () => number
}): ((eventId: string | null) => Promise<{ sponsorer: Sponsorlogo[] } | { feil: string }>) | undefined {
  const { arrangør } = oppsett
  if (!arrangør) return undefined
  const hent = oppsett.fetch ?? fetch
  const nå = oppsett.nå ?? Date.now
  return async (eventId) => {
    const tid = nå()
    let svar: Response
    try {
      const url = eventId
        ? arrangørResultatUrl(arrangør.varselUrl, eventId, 'sponsorer')
        : new URL('sponsorer', arrangør.varselUrl).href
      svar = await hent(url, {
        headers: {
          // Uten løp signeres den faste teksten i stedet for arrangementet.
          [SIGNATUR_HODE]: resultatsignatur(arrangør.hemmelighet, eventId ?? KLUBBNIVÅ, tid),
          [TID_HODE]: String(tid),
          accept: 'application/json',
        },
        signal: AbortSignal.timeout(20_000),
      })
    } catch {
      return { feil: 'Fikk ikke kontakt med arrangørsystemet.' }
    }
    const kropp = (await svar.json().catch(() => null)) as Record<string, unknown> | null
    if (!svar.ok || !kropp || !Array.isArray(kropp.sponsorer)) {
      return {
        feil:
          typeof kropp?.feil === 'string' ? kropp.feil : `Arrangørsystemet svarte med en feil (${svar.status}).`,
      }
    }
    return { sponsorer: lesSponsorer(kropp) }
  }
}
