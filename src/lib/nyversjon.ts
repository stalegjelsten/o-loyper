/**
 * Kodefiler som er borte etter en utrulling.
 *
 * Filene får nytt navn ved hver bygging, og det meste av appen hentes først når
 * det trengs. En ny versjon venter til vanlig til appen ber om den, og sida
 * lastes på nytt når den tar over (`oppdatering.ts`). Men en telefon som sov mens
 * den nye service workeren tok over, får aldri vite om den, og ber om filer som
 * ikke finnes lenger. Da lastes appen på nytt her, i det fila mangler.
 */

/** I sessionStorage: startskriptet til versjonen vi sist lastet på nytt for. */
const PRØVD = 'nyversjon.prøvd'

const MAKS_VENT_MS = 8000

/** Skriptet appen starter med. Navnet er nytt i hver bygging, så det kjenner versjonen. */
function startskript(dok: Document): string | null {
  return dok.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null
}

/**
 * Startskriptet til versjonen en ny innlasting ville gitt, når den er en annen
 * enn den som kjører. Uten dekning, uten innlogging og med samme versjon er det
 * ingenting å hente, og da er svaret `null`.
 */
async function finnNyVersjon(): Promise<string | null> {
  const min = startskript(document)
  if (!min) return null
  const svar = await fetch(location.pathname + location.search, {
    headers: { accept: 'text/html' },
    cache: 'no-store',
    signal: AbortSignal.timeout(MAKS_VENT_MS),
  })
  if (!svar.ok) return null
  const ny = startskript(new DOMParser().parseFromString(await svar.text(), 'text/html'))
  return ny && ny !== min ? ny : null
}

let pågår: Promise<boolean> | null = null

/**
 * Laster appen på nytt hvis det er kommet en ny versjon, og sier om den gjør det.
 *
 * Bare én gang per versjon: gir innlastingen den gamle igjen, skal brukeren få
 * se feilen, ikke en app som laster i ring.
 */
export function lastNyVersjon(): Promise<boolean> {
  pågår ??= (async () => {
    try {
      const ny = await finnNyVersjon()
      if (ny && sessionStorage.getItem(PRØVD) !== ny) {
        sessionStorage.setItem(PRØVD, ny)
        location.reload()
        return true
      }
    } catch {
      // Uten dekning, eller uten lagring å huske forsøket i: la feilen stå.
    }
    pågår = null
    return false
  })()
  return pågår
}

/**
 * Henter en del av appen (`() => import('…')`). Er den borte fordi det er kommet
 * en ny versjon, lastes appen på nytt, og kallet svarer aldri: da står
 * «Laster …» til sida er byttet, i stedet for at feilen blinker forbi.
 */
export async function medNyVersjon<T>(last: () => Promise<T>): Promise<T> {
  try {
    return await last()
  } catch (feil) {
    if (await lastNyVersjon()) return new Promise<T>(() => {})
    throw feil
  }
}

/**
 * Kalles fra `onerror` på en arbeider. En feil i koden har en melding; en
 * arbeider som ikke lot seg hente, har ingen.
 */
export function vedArbeiderfeil(ev: { message?: string }): void {
  if (!ev.message) void lastNyVersjon()
}

/** Fanger også det som hentes utenom `medNyVersjon`, som ved et trykk på en knapp. */
export function fangManglendeKodefiler(): void {
  window.addEventListener('vite:preloadError', () => void lastNyVersjon())
}
