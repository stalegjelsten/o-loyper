/**
 * Ny versjon av appen: når den hentes, og når den tas i bruk.
 *
 * En service worker serverer det bygget den har lagret, til den selv oppdager
 * noe nytt. På mobil er det svært tungvint å tømme det lageret for hånd — og
 * det ville dessuten slettet arrangementene, som ligger i samme lagring.
 * Derfor styrer appen dette selv.
 *
 * Å ta i bruk en ny versjon er å laste sida på nytt: de gamle skriptene
 * forsvinner fra lageret når den nye service workeren tar over. Skjer det mens
 * appen er i gang, leses kartet en gang til, og en iPhone spør igjen om
 * posisjonen kan deles, siden den spør for hver sidelasting. Derfor:
 *
 * - **Ved oppstart** ser appen etter ny versjon før den åpner noe
 *   (`klarTilStart`, i main.tsx). Finnes det en, hentes den og sida lastes på
 *   nytt mens det ennå ikke er noe å laste om igjen.
 * - **Tilbake etter en pause** (`BORTE_MS`) gjelder det samme, se UpdatePrompt.
 * - **Mens appen er i bruk** hentes en ny versjon i bakgrunnen, og venter til
 *   en av de to. Den avbryter aldri.
 *
 * Service workeren tar derfor ikke over av seg selv (`skipWaiting: false` i
 * vite.config.ts), men når appen ber om det med `SKIP_WAITING`. Den tomme
 * service workeren til en enhet som er logget ut (server/src/utlogget.ts), tar
 * over uten å bli bedt, og sida lastes da på nytt av den samme lytteren.
 */

/** Så lenge får oppslaget holde oppstarten igjen. I skogen er det ofte ikke noe svar. */
export const SJEKK_MS = 1500
/** Så lenge får nedlastingen av en ny versjon holde oppstarten igjen. */
export const HENT_MS = 8_000
/** Så lenge ventes det på at en ferdig hentet versjon tar over. */
const OVERTA_MS = 5_000
/** Så lenge må appen ha ligget i bakgrunnen for at en ny versjon tas i bruk når den hentes fram. */
export const BORTE_MS = 10 * 60_000

/** Det som brukes av `navigator.serviceWorker`. */
export type Tjener = Pick<
  ServiceWorkerContainer,
  'controller' | 'getRegistration' | 'register' | 'addEventListener' | 'removeEventListener'
>

/** Nettleserens service workere, eller `null` der de ikke finnes (http, utvikling). */
export function tjenerINettleseren(): Tjener | null {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return null
  return navigator.serviceWorker
}

/** Venter på `arbeid`, men høyst så lenge. En feil og en frist som gikk ut, er det samme her: intet svar. */
async function innen<T>(arbeid: Promise<T>, ms: number): Promise<T | undefined> {
  let ur: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      arbeid.catch(() => undefined),
      new Promise<undefined>((ferdig) => {
        ur = setTimeout(() => ferdig(undefined), ms)
      }),
    ])
  } finally {
    clearTimeout(ur)
  }
}

/**
 * Laster sida på nytt når en ny service worker tar over, uansett hvem som ba om
 * det: også en annen fane, siden skriptene denne sida ennå ikke har hentet, da er
 * borte. Den aller første service workeren tar over en side som kom rett fra
 * serveren, og da er det ingenting å laste om igjen.
 */
export function lastPåNyttVedBytte(tjener: Tjener, lastPåNytt: () => void): void {
  let hadde = Boolean(tjener.controller)
  let laster = false
  tjener.addEventListener('controllerchange', () => {
    if (!hadde) {
      hadde = true
      return
    }
    if (laster) return
    laster = true
    lastPåNytt()
  })
}

/**
 * Venter til `ny` er hentet, og ber den ta over. `true` når den har gjort det
 * (sida lastes da på nytt av `lastPåNyttVedBytte`), `false` når den ikke ble
 * ferdig i tide eller ikke lot seg installere. En som ikke ble ferdig, hentes
 * videre i bakgrunnen og tas i bruk ved neste oppstart.
 */
function taOver(tjener: Tjener, ny: ServiceWorker, hentMs: number): Promise<boolean> {
  return new Promise((svar) => {
    const ferdig = (tok: boolean) => {
      clearTimeout(ur)
      ny.removeEventListener('statechange', se)
      tjener.removeEventListener('controllerchange', byttet)
      svar(tok)
    }
    const byttet = () => ferdig(true)
    const se = () => {
      if (ny.state === 'installing') return
      if (ny.state === 'redundant') return ferdig(false)
      if (ny.state === 'installed') ny.postMessage({ type: 'SKIP_WAITING' })
      clearTimeout(ur)
      ur = setTimeout(() => ferdig(false), OVERTA_MS)
    }
    let ur = setTimeout(() => ferdig(false), hentMs)
    tjener.addEventListener('controllerchange', byttet)
    ny.addEventListener('statechange', se)
    se()
  })
}

/**
 * Ser etter en ny versjon og tar den i bruk. `true` når sida er i ferd med å
 * lastes på nytt. `henter` kalles når det finnes en, så brukeren får vite hva
 * det ventes på.
 */
export async function taIBrukNyVersjon(
  tjener: Tjener,
  { henter, påNett = navigator.onLine }: { henter?: () => void; påNett?: boolean } = {},
): Promise<boolean> {
  const registrering = await innen(tjener.getRegistration(), SJEKK_MS)
  if (!registrering) return false
  if (påNett) await innen(registrering.update(), SJEKK_MS)
  // Den som er på vei inn, er nyere enn en som er hentet før og venter.
  const ny = registrering.installing ?? registrering.waiting
  if (!ny) return false
  henter?.()
  return taOver(tjener, ny, HENT_MS)
}

/**
 * Kan appen starte? `false` når en ny versjon har tatt over og sida lastes på
 * nytt. En enhet uten service worker, eller som åpner appen for første gang,
 * har alt det nyeste og venter ikke.
 */
export async function klarTilStart(
  tjener: Tjener | null,
  henter: () => void,
  påNett = navigator.onLine,
): Promise<boolean> {
  if (!tjener?.controller) return true
  try {
    return !(await taIBrukNyVersjon(tjener, { henter, påNett }))
  } catch (feil) {
    // Appen skal starte uansett hva nettleseren sier om service workeren.
    console.warn('[pwa] fikk ikke sett etter ny versjon', feil)
    return true
  }
}

/**
 * «Se etter ny versjon» på startsida. `uten` når enheten ikke har noen service
 * worker, `ingen` når den har det nyeste, og `ny` når sida lastes på nytt.
 * Kaster når serveren ikke svarte eller versjonen ikke lot seg hente.
 */
export async function seEtterOppdatering(
  henter: () => void,
  tjener: Tjener | null = tjenerINettleseren(),
): Promise<'uten' | 'ingen' | 'ny'> {
  const registrering = await tjener?.getRegistration()
  if (!tjener || !registrering) return 'uten'
  await registrering.update()
  const ny = registrering.installing ?? registrering.waiting
  if (!ny) return 'ingen'
  henter()
  // Brukeren har bedt om den, så den får god tid også på et tregt nett.
  if (!(await taOver(tjener, ny, 120_000))) throw new Error('Den nye versjonen ble ikke hentet.')
  return 'ny'
}
