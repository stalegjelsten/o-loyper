import { createHmac } from 'node:crypto'

/**
 * Pinget som sier fra at et arrangement har fått en ny løypeversjon, eller at
 * laget har ført noe på postene (`lagStatusvarsler` nederst).
 *
 * Arrangørsystemet kan spørre etter løypene når som helst, se `/iof.xml` i
 * `ruter/eksport.ts`, men da må den spørre ofte for å være fersk. Pinget snur det: vi
 * sier fra i det øyeblikket peket flyttes, og mottakeren henter fila når den
 * selv vil.
 *
 * Pinget bærer ikke løypene, og ikke delingsnøkkelen. Det er en beskjed om at
 * noe er nytt, ikke en leveranse: mottakeren kjenner arrangementet på id-en og
 * har nøkkelen fra før, og løyper før et løp skal ikke ligge i en forespørsel
 * som går ut av huset uten at noen har bedt om dem.
 *
 * Ett forsøk, uten kø. Et ping som ikke kom fram, er ikke tapt arbeid — fila
 * ligger der, og `ETag` forteller den som spør senere at den er ny.
 */

export interface Versjonsvarsel {
  /** Arrangementets id, den arrangørsystemet kjenner det på. */
  eventId: string
  /** Revisjonen som nå er i bruk. */
  revisjonId: string
  /** Versjonsnummeret laget ser i appen, når revisjonen er kjent. */
  versjon: number | null
}

export interface VarselOppsett {
  /** Adressen pinget sendes til. */
  url: string
  /**
   * Delt hemmelighet pinget signeres med. Uten den sendes det usignert, og
   * mottakeren kan ikke skille vårt ping fra et hvem som helst har sendt.
   */
  hemmelighet?: string
  /** Byttes ut i tester. */
  fetch?: typeof fetch
  nå?: () => Date
}

/** Hvor lenge mottakeren får på seg til å svare. */
const TIDSAVBRUDD_MS = 10_000

/** Navnet på hendelsen, i kroppen og i hodet. Uten «ø», se `/api/okt`. */
export const HENDELSE = 'ny-loypeversjon'

/** Hendelsen som sier at laget har ført noe på postene. Se `lagStatusvarsler`. */
export const STATUS_HENDELSE = 'poststatus'

/**
 * Hvor lenge det ventes før pinget om poststatus går, regnet fra den første
 * endringen. Det som føres i mellomtiden, går i samme ping.
 */
const STATUS_VENT_MS = 5_000

/** Hodet signaturen står i, som `sha256=<hex>` over kroppen slik den ble sendt. */
export const SIGNATUR_HODE = 'x-loypelegging-signatur'

/**
 * Vasker adressen verten har satt i `VARSEL_URL`, eller sier fra med `undefined`.
 */
export function normaliserVarselUrl(rå: string | undefined): string | undefined {
  const tekst = rå?.trim()
  if (!tekst) return undefined
  try {
    const adresse = new URL(tekst)
    if (adresse.protocol !== 'https:' && adresse.protocol !== 'http:') {
      return undefined
    }
    return adresse.href
  } catch {
    return undefined
  }
}

export function signer(kropp: string, hemmelighet: string): string {
  return `sha256=${createHmac('sha256', hemmelighet).update(kropp).digest('hex')}`
}

/**
 * Sender ett ping. Kaster aldri: det som går galt, står i loggen.
 */
async function sendPing(
  oppsett: VarselOppsett,
  hendelse: string,
  felter: object,
): Promise<void> {
  const send = oppsett.fetch ?? fetch
  const nå = oppsett.nå ?? (() => new Date())
  const kropp = JSON.stringify({
    hendelse,
    ...felter,
    tidspunkt: nå().toISOString(),
  })
  try {
    const svar = await send(oppsett.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'x-loypelegging-hendelse': hendelse,
        ...(oppsett.hemmelighet
          ? { [SIGNATUR_HODE]: signer(kropp, oppsett.hemmelighet) }
          : {}),
      },
      body: kropp,
      signal: AbortSignal.timeout(TIDSAVBRUDD_MS),
    })
    if (!svar.ok) {
      console.error(`[varsel] mottakeren svarte ${svar.status}`)
    }
  } catch (feil) {
    console.error('[varsel] kom ikke fram:', feil instanceof Error ? feil.message : feil)
  }
}

/**
 * Lager funksjonen som sender pinget.
 *
 * Den kaster aldri: den som flyttet peket skal ha svaret sitt uansett hvordan
 * det står til hos mottakeren. Det som går galt, står i loggen.
 */
export function lagVarsler(
  oppsett: VarselOppsett,
): (varsel: Versjonsvarsel) => Promise<void> {
  return (varsel) => sendPing(oppsett, HENDELSE, varsel)
}

/** Arrangementet er slettet (lagt i papirkurven), og finnes ikke for noen. */
export const SLETTET_HENDELSE = 'arrangement-slettet'
/** Arrangementet er tatt ut av papirkurven igjen. */
export const GJENOPPRETTET_HENDELSE = 'arrangement-gjenopprettet'

/**
 * Lager funksjonen som sier fra at et arrangement er slettet eller
 * gjenopprettet.
 *
 * Et arrangørsystem som har koblet et løp til arrangementet, ville ellers
 * stått med en kobling som peker på ingenting, og spurt etter løypene til
 * evig tid. Pinget bærer bare id-en, som de andre; mottakeren rydder bort
 * koblingen sin. Blir arrangementet gjenopprettet, sies det også fra, men å
 * koble løpet på nytt er mottakerens sak.
 */
export function lagArrangementsvarsler(
  oppsett: VarselOppsett,
): (hendelse: 'slettet' | 'gjenopprettet', eventId: string) => Promise<void> {
  return (hendelse, eventId) =>
    sendPing(oppsett, hendelse === 'slettet' ? SLETTET_HENDELSE : GJENOPPRETTET_HENDELSE, {
      eventId,
    })
}

/**
 * Lager funksjonen som sier fra at poststatusen er endret.
 *
 * I arrangørsystemet står arbeidet i skogen som oppgaver — «Sett ut postenheter»,
 * «Ta inn poster» — og de følger postene her: påbegynt når den første er satt
 * ut, ferdig når alle er det. Da må mottakeren få vite at noe er ført, ellers
 * står oppgavelista hos løpslederen et kvarter etter skogen.
 *
 * Som pinget om ny versjon bærer det bare arrangementets id. Hva som er ført,
 * henter mottakeren selv fra `/status`, bak passordet og nøkkelen.
 *
 * **Samlet, ikke per post.** En som setter ut poster, fører en post i
 * minuttet, og en telefon som kommer i dekning sender en hel runde på en
 * gang. Det første som føres, starter en kort ventetid, og alt som kommer
 * innenfor den går i samme ping. Mottakeren henter uansett hele statusen, så
 * ett ping sier like mye som ti.
 */
export function lagStatusvarsler(
  oppsett: VarselOppsett & { ventMs?: number },
): (eventId: string) => void {
  const venter = new Set<string>()
  return (eventId) => {
    if (venter.has(eventId)) return
    venter.add(eventId)
    const klokke = setTimeout(() => {
      venter.delete(eventId)
      void sendPing(oppsett, STATUS_HENDELSE, { eventId })
    }, oppsett.ventMs ?? STATUS_VENT_MS)
    // Et ping som venter, skal ikke holde prosessen oppe når den skal ned.
    klokke.unref()
  }
}
