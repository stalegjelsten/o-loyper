import { useCallback, useEffect, useRef, useState } from 'react'
import { erAvbrutt, støtterPasskey } from '../lib/passkey'
import {
  hentØkt,
  loggInn,
  loggInnMedPassnøkkel,
  nårIkkeInnlogget,
  type ServerConfig,
} from '../lib/server'
import type { Innloggingsvalg } from '../lib/tilgang'

export interface PassordDialogProps {
  /**
   * Får det som ble skrevet, med måten: `{ måte, passord }` eller
   * `{ måte, brukernavn, passord }`. Kaster med en melding å vise når det ikke
   * ble godtatt.
   */
  onLoggInn: (svar: Record<string, string>) => Promise<void>
  onClose: () => void
  /** Måtene verten har valgt, se `server/src/innloggingsmater.ts`. Uten: passordet. */
  måter?: Innloggingsvalg[]
  /**
   * Logger inn med en passnøkkel. Gis bare når verten har slått det på; knappen
   * vises da om nettleseren kan det.
   */
  onPasskey?: () => Promise<void>
}

/**
 * Logger inn på tjenesten igjen, med måten verten har valgt.
 *
 * Vanligvis møter man aldri denne: serveren serverer ikke appen i det hele tatt
 * til en enhet som ikke er godkjent, og da er det innloggingssida derfra man
 * skriver passordet på (`server/src/innlogging.ts`). Dialogen her er for det
 * ene tilfellet der appen alt er lastet, men godkjenningen er borte — en
 * installert app som har ligget ubrukt til kapselen gikk ut, eller `npm run dev`,
 * der Vite serverer appen selv.
 *
 * «Ikke nå» finnes med vilje. Alt arbeid i appen ligger lokalt og virker uten
 * server, og en som står ute i skogen med kartet oppe skal ikke få det låst av
 * en synkronisering som ble avvist.
 */
export function PassordDialog({
  onLoggInn,
  onClose,
  måter = [PASSORD],
  onPasskey,
}: PassordDialogProps) {
  const [valgt, setValgt] = useState(måter[0]?.id ?? PASSORD.id)
  const måte = måter.find((m) => m.id === valgt) ?? måter[0] ?? PASSORD
  const [svar, setSvar] = useState<Record<string, string>>({})
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const første = useRef<HTMLInputElement>(null)

  useEffect(() => første.current?.focus(), [måte.id])

  const utfylt = måte.felt.every((felt) => (svar[felt.navn] ?? '') !== '')

  const send = async () => {
    if (!utfylt || jobber) return
    setJobber(true)
    setFeil(null)
    try {
      await onLoggInn({
        måte: måte.id,
        ...Object.fromEntries(måte.felt.map((felt) => [felt.navn, svar[felt.navn] ?? ''])),
      })
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      // Passordet tømmes, så neste forsøk ikke blir en rettelse av det forrige
      // på måfå. Brukernavnet står: det var neppe det som var feil.
      setSvar((før) =>
        Object.fromEntries(
          måte.felt.map((felt) => [felt.navn, felt.type === 'password' ? '' : før[felt.navn] ?? '']),
        ),
      )
      første.current?.focus()
    } finally {
      setJobber(false)
    }
  }

  const medPasskey = async () => {
    if (!onPasskey || jobber) return
    setJobber(true)
    setFeil(null)
    try {
      await onPasskey()
    } catch (err) {
      // Den som lukker ruta fra enheten, har ombestemt seg.
      if (!erAvbrutt(err)) setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(false)
    }
  }

  return (
    <div className="overlegg">
      <div className="dialog" role="dialog" aria-label="Logg inn">
        <h2>Logg inn</h2>
        <p className="hjelp">Denne enheten er ikke innlogget lenger. {måte.hjelp}</p>

        {måter.length > 1 && (
          <div className="knapperad" role="tablist" style={{ marginBottom: 'var(--rom-2)' }}>
            {måter.map((m) => (
              <button
                key={m.id}
                role="tab"
                aria-selected={m.id === måte.id}
                className={m.id === måte.id ? 'primar' : undefined}
                onClick={() => {
                  setValgt(m.id)
                  setFeil(null)
                }}
              >
                {m.navn}
              </button>
            ))}
          </div>
        )}

        {måte.felt.map((felt, i) => (
          <div className="felt" key={`${måte.id}-${felt.navn}`}>
            <label htmlFor={`innlogging-${felt.navn}`}>{felt.etikett}</label>
            <input
              id={`innlogging-${felt.navn}`}
              ref={i === 0 ? første : undefined}
              type={felt.type}
              autoComplete={felt.autocomplete}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={svar[felt.navn] ?? ''}
              onChange={(e) => setSvar((før) => ({ ...før, [felt.navn]: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void send()
              }}
            />
          </div>
        ))}

        {feil && <p className="feil">{feil}</p>}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button
            className="primar"
            disabled={!utfylt || jobber}
            onClick={() => void send()}
          >
            Logg inn
          </button>
          <button onClick={onClose}>Ikke nå</button>
        </div>
        {onPasskey && støtterPasskey() && (
          <div className="knapperad fyll" style={{ marginTop: 'var(--rom-1)' }}>
            <button disabled={jobber} onClick={() => void medPasskey()}>
              Logg inn med passnøkkel
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Det felles passordet, som gjelder når serveren ikke sier noe annet. */
const PASSORD: Innloggingsvalg = {
  id: 'passord',
  navn: 'Passord',
  hjelp: 'Skriv passordet én gang, så blir den husket igjen.',
  felt: [
    { navn: 'passord', etikett: 'Passord', type: 'password', autocomplete: 'current-password' },
  ],
}

/** Hvor ofte det spørres igjen når serveren ikke svarte. */
export const NYTT_FORSØK_MS = 5000

/**
 * Holder øye med om serveren avviser enheten, og spør om innloggingen når den
 * gjør det.
 *
 * Ligger utenfor App med vilje: avvisningen kan komme fra hvilken som helst
 * synkronisering, og svaret er alltid det samme. Da hører den hjemme ved siden
 * av appen framfor inni den, som `UpdatePrompt`.
 */
export function PassordPort() {
  const [config, setConfig] = useState<ServerConfig | null>(null)
  const [måter, setMåter] = useState<Innloggingsvalg[] | undefined>(undefined)
  const [passkey, setPasskey] = useState(false)
  // Serveren avviste enheten, men svarte ikke på hvilke måter som gjelder.
  // Da vet ingen om det er passordet eller Eventor, og å gjette på passordet
  // ga en dialog som ikke kunne brukes på en vert med Eventor.
  const [utenKontakt, setUtenKontakt] = useState(false)
  // Ble dialogen avvist, skal den ikke sprette opp igjen ved neste
  // synkronisering. En oppfriskning av sida gir en ny sjanse.
  const avvist = useRef(false)

  const spør = useCallback(async (fra: ServerConfig) => {
    const økt = await hentØkt(fra)
    if (avvist.current) return
    if (!økt) {
      setUtenKontakt(true)
      setConfig(fra)
      return
    }
    setUtenKontakt(false)
    if (økt.innlogget) {
      setConfig(null)
      return
    }
    // En server fra før måtene fantes, sier ingen: den har bare passordet.
    setMåter(økt.måter.length > 0 ? økt.måter : undefined)
    setPasskey(økt.passkey)
    setConfig(fra)
  }, [])

  useEffect(
    () =>
      nårIkkeInnlogget((fra) => {
        if (!avvist.current) void spør(fra)
      }),
    [spør],
  )

  // Prøver igjen av seg selv til serveren svarer.
  useEffect(() => {
    if (!config || !utenKontakt) return
    const id = setInterval(() => void spør(config), NYTT_FORSØK_MS)
    return () => clearInterval(id)
  }, [config, utenKontakt, spør])

  const send = useCallback(
    async (svar: Record<string, string>) => {
      if (!config) return
      await loggInn(config, svar)
      setConfig(null)
    },
    [config],
  )

  const medPasskey = useCallback(async () => {
    if (!config) return
    await loggInnMedPassnøkkel(config)
    setConfig(null)
  }, [config])

  if (!config) return null

  const lukk = () => {
    avvist.current = true
    setConfig(null)
  }

  if (utenKontakt) {
    return <IngenKontakt onPrøvIgjen={() => spør(config)} onClose={lukk} />
  }

  return (
    <PassordDialog
      måter={måter}
      onLoggInn={send}
      onPasskey={passkey ? medPasskey : undefined}
      onClose={lukk}
    />
  )
}

/**
 * Enheten må logge inn, men serveren svarer ikke på hvordan. Innloggingen
 * kommer fram av seg selv når den svarer igjen.
 */
function IngenKontakt({
  onPrøvIgjen,
  onClose,
}: {
  onPrøvIgjen: () => Promise<void>
  onClose: () => void
}) {
  const [jobber, setJobber] = useState(false)
  const prøv = async () => {
    setJobber(true)
    try {
      await onPrøvIgjen()
    } finally {
      setJobber(false)
    }
  }
  return (
    <div className="overlegg">
      <div className="dialog" role="dialog" aria-label="Logg inn">
        <h2>Logg inn</h2>
        <p className="hjelp">
          Denne enheten er ikke innlogget lenger, men serveren svarer ikke akkurat nå. Innloggingen
          kommer fram her så snart den svarer igjen. Arbeidet i appen er lagret på enheten.
        </p>
        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button className="primar" disabled={jobber} onClick={() => void prøv()}>
            {jobber ? 'Prøver …' : 'Prøv igjen'}
          </button>
          <button onClick={onClose}>Ikke nå</button>
        </div>
      </div>
    </div>
  )
}
