import { useCallback, useEffect, useRef, useState } from 'react'
import { Users } from 'lucide-react'
import { sendTilstede, type ServerConfig } from '../lib/server'
import { tegnerfarge } from '../lib/tegnerfarger'
import {
  harUtestående,
  livstegnMs,
  tilstedelinjer,
  type DeltTilstede,
  type Tilstedemelding,
  type Tilstedeområde,
} from '../lib/tilstede'

/** Det App vet om utkastene og køen, lest når livstegnet skal sendes. */
export type Tilstandsleser = () => Promise<
  Pick<Tilstedemelding, 'ulagretKart' | 'ulagretLøyper' | 'usendt' | 'endret' | 'post'>
>

/** Så lenge etter at en post er valgt, sendes det, så en rask blaing blir én sending. */
const POST_MS = 400

/** Om de andre er de samme, uten klokkeslettet, som er nytt hver gang for dem som er inne. */
const uendret = (a: DeltTilstede[], b: DeltTilstede[]) => {
  const form = (l: DeltTilstede[]) => JSON.stringify(l.map((t) => (t.inne ? { ...t, tid: '' } : t)))
  return form(a) === form(b)
}

/**
 * Sender livstegn om denne enheten mens et delt arrangement er åpent, og gir
 * de andre tilbake. Se lib/tilstede.ts.
 *
 * Sender hvert `LIVSTEGN_MS` mens appen er framme, med en gang den kommer fram
 * igjen, og «ikke inne» (med det som er ulagret) når den skjules eller
 * arrangementet lukkes. `puls` ber om et livstegn snart, etter et grep i et
 * utkast, så de andre ser det uten å vente på neste runde. `postValgt` sier at en
 * annen post er valgt, og sender med en gang når noen er der til å se det.
 */
export function useTilstede(
  server: ServerConfig | null,
  kode: string | null,
  enhet: string | undefined,
  navn: string,
  område: Tilstedeområde,
  les: Tilstandsleser,
): { andre: DeltTilstede[]; puls: () => void; postValgt: () => void } {
  const [andre, setAndre] = useState<DeltTilstede[]>([])
  const lesRef = useRef(les)
  lesRef.current = les
  const grunnlag = useRef({ navn, område })
  grunnlag.current = { navn, område }
  /** Den siste meldingen som ble sendt, til «ikke inne» når siden lukkes. */
  const sist = useRef<Tilstedemelding | null>(null)
  const pulsTimer = useRef<number | null>(null)
  const postTimer = useRef<number | null>(null)
  const andreRef = useRef(andre)
  andreRef.current = andre
  const sendRef = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    setAndre([])
    if (!server || !kode || !enhet) return
    let aktiv = true

    const send = async () => {
      if (document.visibilityState === 'hidden') return
      try {
        const tilstand = await lesRef.current()
        const melding: Tilstedemelding = {
          ...grunnlag.current,
          inne: true,
          ...tilstand,
        }
        sist.current = melding
        const svar = await sendTilstede(server, kode, enhet, melding)
        if (aktiv) setAndre((før) => (uendret(før, svar) ? før : svar))
      } catch {
        // Uten dekning: de andre står som de sto til neste runde.
      }
    }
    sendRef.current = send
    const gå = () => {
      const forrige = sist.current
      if (!forrige) return
      const { endret: _endret, område: _område, post: _post, ...resten } = forrige
      void sendTilstede(server, kode, enhet, { ...resten, inne: false }, true).catch(() => {})
    }

    void send()
    const vedSynlig = () => {
      if (document.visibilityState === 'visible') void send()
      else gå()
    }
    document.addEventListener('visibilitychange', vedSynlig)
    window.addEventListener('pagehide', gå)
    return () => {
      aktiv = false
      for (const t of [pulsTimer, postTimer]) {
        if (t.current !== null) clearTimeout(t.current)
        t.current = null
      }
      sendRef.current = null
      document.removeEventListener('visibilitychange', vedSynlig)
      window.removeEventListener('pagehide', gå)
      gå()
      sist.current = null
    }
  }, [server, kode, enhet])

  const takt = livstegnMs(område, andre)
  useEffect(() => {
    if (!server || !kode || !enhet) return
    const timer = window.setInterval(() => void sendRef.current?.(), takt)
    return () => clearInterval(timer)
  }, [server, kode, enhet, takt])

  // Et nytt område sies fra om med en gang.
  const forrigeOmråde = useRef(område)
  useEffect(() => {
    if (forrigeOmråde.current === område) return
    forrigeOmråde.current = område
    void sendRef.current?.()
  }, [område])

  const puls = useCallback(() => {
    if (pulsTimer.current !== null) return
    pulsTimer.current = window.setTimeout(() => {
      pulsTimer.current = null
      void sendRef.current?.()
    }, 3_000)
  }, [])

  const postValgt = useCallback(() => {
    if (!andreRef.current.some((t) => t.inne)) return
    if (postTimer.current !== null) clearTimeout(postTimer.current)
    postTimer.current = window.setTimeout(() => {
      postTimer.current = null
      void sendRef.current?.()
    }, POST_MS)
  }, [])

  return { andre, puls, postValgt }
}

/**
 * Knappen i toppbaren med de andre som er inne i arrangementet, og en liste
 * med hva hver holder på med. Gul når noen har noe som ikke er lagret eller
 * sendt. Står bare når det er noen andre.
 */
export function TilstedeKnapp({ andre }: { andre: DeltTilstede[] }) {
  const [åpen, setÅpen] = useState(false)
  const ramme = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (andre.length === 0 && åpen) setÅpen(false)
  }, [andre.length, åpen])

  useEffect(() => {
    if (!åpen || andre.length === 0) return
    const utenfor = (e: PointerEvent) => {
      if (!ramme.current?.contains(e.target as Node)) setÅpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setÅpen(false)
    }
    document.addEventListener('pointerdown', utenfor)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', utenfor)
      document.removeEventListener('keydown', esc)
    }
  }, [åpen, andre.length])

  if (andre.length === 0) return null
  const inne = andre.filter((t) => t.inne)
  const varsel = andre.some(harUtestående)
  const merke =
    inne.length === 0
      ? 'Ingen andre inne nå, men noen har noe som ikke er lagret eller sendt'
      : `${inne.length} ${inne.length === 1 ? 'annen' : 'andre'} inne nå${varsel ? ' — noen har noe som ikke er lagret eller sendt' : ''}`

  return (
    <div className="tilstede" ref={ramme}>
      <button
        className={`tilstedeknapp${varsel ? ' har-venting' : ''}`}
        data-omvisning="tilstede"
        onClick={() => setÅpen((å) => !å)}
        aria-expanded={åpen}
        aria-label={merke}
        title={merke}
      >
        <Users aria-hidden="true" />
        <span aria-hidden="true">{inne.length}</span>
      </button>
      {åpen && (
        <div className="tilstede-liste" role="dialog" aria-label="Andre i arrangementet">
          <h3>Andre i arrangementet</h3>
          <ul>
            {andre.map((t) => (
              <li key={t.enhet} className={t.inne ? 'inne' : 'borte'}>
                <span className="tilstede-navn">
                  <span
                    className={`tilstede-prikk${t.inne ? ' inne' : ''}`}
                    // Den samme fargen som hånda hens har i kartet.
                    style={t.inne ? { background: tegnerfarge(t.navn) } : undefined}
                    aria-hidden="true"
                  />
                  {t.navn}
                </span>
                {tilstedelinjer(t).map((linje, i) => (
                  <span
                    key={linje}
                    className={i > 0 ? 'tilstede-utestående' : 'tilstede-hva'}
                  >
                    {linje}
                  </span>
                ))}
              </li>
            ))}
          </ul>
          <p className="tilstede-forklaring">
            Ulagrede endringer er et utkast i Løyper som ikke er lagret som versjon.
            Endringer som ikke er sendt eller ikke er kommet fram, kommer når enheten
            får dekning.
          </p>
        </div>
      )}
    </div>
  )
}
