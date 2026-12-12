import { useEffect, useState } from 'react'
import {
  type Brukerliste,
  fjernBruker,
  hentBrukere,
  invitasjonslenke,
  lagInvitasjon,
  type ServerConfig,
  settBrukerrolle,
  trekkInvitasjon,
} from '../lib/server'
import type { Bruker, Lokalbruker } from '../lib/tilgang'

export interface BrukereDialogProps {
  config: ServerConfig
  /** Administratoren som ser på, så egen rad kan merkes. */
  megId: string
  onClose: () => void
}

/**
 * Brukerne på denne serveren, for en administrator.
 *
 * Ingen kan registrere seg selv: en ny bruker blir til ved at en lenke lages
 * her og sendes til den det gjelder, som velger brukernavn og passord selv. Et
 * glemt passord løses med en lenke på samme vis. Serveren sender ingenting —
 * den har ingen e-post — så lenka må kopieres og sendes for hånd. Se
 * `server/src/lokale.ts`.
 */
export function BrukereDialog({ config, megId, onClose }: BrukereDialogProps) {
  const [liste, setListe] = useState<Brukerliste | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  /** Lenka som nettopp ble laget. Den vises bare her, og bare til dialogen lukkes. */
  const [ny, setNy] = useState<{ lenke: string; til: string } | null>(null)
  const [kopiert, setKopiert] = useState(false)

  useEffect(() => {
    let avbrutt = false
    hentBrukere(config)
      .then((svar) => {
        if (!avbrutt) setListe(svar)
      })
      .catch((err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
    }
  }, [config])

  const gjør = async (arbeid: () => Promise<void>) => {
    setJobber(true)
    setFeil(null)
    try {
      await arbeid()
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(false)
    }
  }

  const inviter = (valg: { rolle: Bruker['rolle'] } | { brukerId: string }, til: string) =>
    gjør(async () => {
      const laget = await lagInvitasjon(config, valg)
      setNy({ lenke: invitasjonslenke(config, laget.kode), til })
      setKopiert(false)
      setListe(await hentBrukere(config))
    })

  const kopier = async () => {
    if (!ny) return
    try {
      await navigator.clipboard.writeText(ny.lenke)
      setKopiert(true)
    } catch {
      setFeil('Fikk ikke kopiert. Merk lenka og kopier for hånd.')
    }
  }

  const fjern = (bruker: Lokalbruker) => {
    if (
      !confirm(
        `Fjerne ${bruker.navn}? Brukeren, passnøklene og tilgangene til arrangementene slettes.`,
      )
    ) {
      return
    }
    void gjør(async () => setListe(await fjernBruker(config, bruker.id)))
  }

  return (
    <div className="overlegg">
      <div className="dialog" role="dialog" aria-label="Brukere">
        <h2>Brukere</h2>
        <p className="hjelp">
          Nye brukere kommer inn med en invitasjonslenke. Lag en, og send den til
          den det gjelder — hen velger brukernavn og passord selv. Lenka gjelder
          én gang, i to uker.
        </p>

        <div className="knapperad">
          <button disabled={jobber} onClick={() => void inviter({ rolle: 'medlem' }, 'en ny bruker')}>
            Inviter en bruker
          </button>
          <button
            disabled={jobber}
            onClick={() => void inviter({ rolle: 'admin' }, 'en ny administrator')}
          >
            Inviter en administrator
          </button>
        </div>

        {ny && (
          <div className="felt invitasjonslenke" role="status">
            <label htmlFor="invitasjonslenke">Lenke til {ny.til}</label>
            <input
              id="invitasjonslenke"
              type="text"
              readOnly
              value={ny.lenke}
              onFocus={(e) => e.target.select()}
            />
            <div className="knapperad" style={{ marginTop: 'var(--rom-1)' }}>
              <button className="primar" onClick={() => void kopier()}>
                {kopiert ? 'Kopiert' : 'Kopier lenka'}
              </button>
            </div>
            <p className="hjelp">
              Lenka vises bare nå. Den som har den, kommer inn, så send den rett til
              den det gjelder.
            </p>
          </div>
        )}

        {!liste && !feil && <p className="hjelp">Henter …</p>}

        {liste && (
          <>
            <h3>Brukere</h3>
            <ul className="tilgangsliste brukerliste">
              {liste.brukere.map((bruker) => (
                <li key={bruker.id}>
                  <span>
                    {bruker.navn}
                    {bruker.id === megId ? ' (deg)' : ''}
                    <small className="passnøkkeltid">
                      {bruker.brukernavn} · {sistInne(bruker)}
                    </small>
                  </span>
                  <span className="knapperad brukervalg">
                    <select
                      aria-label={`Rollen til ${bruker.navn}`}
                      value={bruker.rolle}
                      disabled={jobber}
                      onChange={(e) => {
                        const rolle = e.target.value === 'admin' ? 'admin' : 'medlem'
                        void gjør(async () =>
                          setListe(await settBrukerrolle(config, bruker.id, rolle)),
                        )
                      }}
                    >
                      <option value="medlem">Bruker</option>
                      <option value="admin">Administrator</option>
                    </select>
                    <button
                      disabled={jobber}
                      title="Lag en lenke der brukeren setter et nytt passord"
                      onClick={() =>
                        void inviter({ brukerId: bruker.id }, `nytt passord for ${bruker.navn}`)
                      }
                    >
                      Nytt passord
                    </button>
                    <button
                      className="fare"
                      disabled={jobber || bruker.id === megId}
                      aria-label={`Fjern ${bruker.navn}`}
                      onClick={() => fjern(bruker)}
                    >
                      Fjern
                    </button>
                  </span>
                </li>
              ))}
            </ul>

            {liste.invitasjoner.length > 0 && (
              <>
                <h3>Lenker som ikke er brukt</h3>
                <ul className="tilgangsliste">
                  {liste.invitasjoner.map((invitasjon) => (
                    <li key={invitasjon.id}>
                      <span>
                        {invitasjon.navn
                          ? `Nytt passord for ${invitasjon.navn}`
                          : invitasjon.rolle === 'admin'
                            ? 'Ny administrator'
                            : 'Ny bruker'}
                        <small className="passnøkkeltid">
                          Gjelder til {dato(invitasjon.utløper)}
                        </small>
                      </span>
                      <button
                        disabled={jobber}
                        onClick={() =>
                          void gjør(async () =>
                            setListe(await trekkInvitasjon(config, invitasjon.id)),
                          )
                        }
                      >
                        Trekk tilbake
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}

        {feil && <p className="feil">{feil}</p>}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button className="primar" onClick={onClose}>
            Ferdig
          </button>
        </div>
      </div>
    </div>
  )
}

function dato(tid: number): string {
  return new Date(tid).toLocaleDateString('nb-NO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function sistInne(bruker: Lokalbruker): string {
  return bruker.sistInne ? `sist inne ${dato(bruker.sistInne)}` : 'har ikke logget inn'
}
