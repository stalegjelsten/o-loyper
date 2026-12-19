import { useEffect, useState } from 'react'
import { hentTilganger, lagreTilganger, type ServerConfig, søkMedlemmer } from '../lib/server'
import { Dialog } from './Dialog'
import {
  type Klubbmedlem,
  type Nivå,
  LENKENIVÅER,
  type Lenkenivå,
  lesLenkenivå,
  lesTilgangsnivå,
  NIVÅER,
  NIVÅFORKLARING,
  NIVÅNAVN,
  type Tilgangsliste,
  type Tilgangsnivå,
} from '../lib/tilgang'

export interface TilgangDialogProps {
  config: ServerConfig
  /** Delingsnøkkelen til arrangementet. */
  kode: string
  /** Brukeren som ser på, så egen rad kan merkes. */
  megId?: string
  onClose: () => void
}

/**
 * Hvem som har tilgang til arrangementet, og hva delelenka gir.
 *
 * Bare eieren ser denne. Folk dukker opp i lista første gang de åpner
 * delelenka, med nivået lenka gir; herfra kan eieren løfte en løypelegger opp
 * eller stenge noen ute. Hver endring lagres med en gang — det er ingen
 * «Lagre», for det er ingenting å angre som ikke kan velges om igjen.
 */
export function TilgangDialog({ config, kode, megId, onClose }: TilgangDialogProps) {
  const [liste, setListe] = useState<Tilgangsliste | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  /** Søket i medlemslista. `null` i `treff` er ingen søk ennå. */
  const [søk, setSøk] = useState('')
  const [treff, setTreff] = useState<Klubbmedlem[] | null>(null)
  /** Om verten har en medlemsliste å søke i (Eventor). Ukjent til første svar. */
  const [medliste, setMedliste] = useState<boolean | null>(null)
  const [søkefeil, setSøkefeil] = useState<string | null>(null)
  const [nyttNivå, setNyttNivå] = useState<Nivå>('felt')

  // Spør én gang om det finnes en medlemsliste, så feltet ikke vises for en
  // vert som ikke har en.
  useEffect(() => {
    let avbrutt = false
    søkMedlemmer(config, '')
      .then((svar) => {
        if (!avbrutt) setMedliste(svar.tilgjengelig)
      })
      .catch(() => {
        if (!avbrutt) setMedliste(false)
      })
    return () => {
      avbrutt = true
    }
  }, [config])

  // Søker når det har vært stille i feltet en liten stund, ikke per tastetrykk.
  useEffect(() => {
    const tekst = søk.trim()
    if (!medliste || tekst.length < 2) {
      setTreff(null)
      return
    }
    let avbrutt = false
    const tidtaker = setTimeout(() => {
      søkMedlemmer(config, tekst)
        .then((svar) => {
          if (avbrutt) return
          setSøkefeil(null)
          setTreff(svar.medlemmer)
        })
        .catch((err: unknown) => {
          if (!avbrutt) setSøkefeil(err instanceof Error ? err.message : String(err))
        })
    }, 250)
    return () => {
      avbrutt = true
      clearTimeout(tidtaker)
    }
  }, [config, søk, medliste])

  useEffect(() => {
    let avbrutt = false
    hentTilganger(config, kode)
      .then((svar) => {
        if (!avbrutt) setListe(svar)
      })
      .catch((err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
    }
  }, [config, kode])

  const endre = async (endring: Parameters<typeof lagreTilganger>[2]): Promise<boolean> => {
    setJobber(true)
    setFeil(null)
    try {
      setListe(await lagreTilganger(config, kode, endring))
      return true
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setJobber(false)
    }
  }

  const nivåvalg: Tilgangsnivå[] = [...NIVÅER, 'ingen']

  const gi = async (medlem: Klubbmedlem) => {
    const ok = await endre({ folk: [{ eksternId: medlem.eksternId, nivå: nyttNivå }] })
    if (ok) {
      setSøk('')
      setTreff(null)
    }
  }

  return (
    <Dialog label="Tilganger" onClose={onClose} lukkPåBakgrunn={false}>
      <h2>Tilganger</h2>

        {!liste && !feil && <p className="hjelp">Henter …</p>}

        {liste && (
          <>
            <div className="felt">
              <label htmlFor="lenkeniva">De som åpner delelenka, får</label>
              <select
                id="lenkeniva"
                value={liste.lenkenivå}
                disabled={jobber}
                onChange={(e) => {
                  const nivå: Lenkenivå | null = lesLenkenivå(e.target.value)
                  if (nivå) void endre({ lenkenivå: nivå })
                }}
              >
                {LENKENIVÅER.map((nivå) => (
                  <option key={nivå} value={nivå}>
                    {NIVÅNAVN[nivå]}
                  </option>
                ))}
              </select>
              <p className="hjelp">{NIVÅFORKLARING[liste.lenkenivå]}</p>
            </div>

            {medliste && (
              <div className="felt">
                <label htmlFor="medlemssok">Gi tilgang til noen i klubben</label>
                <input
                  id="medlemssok"
                  type="search"
                  autoComplete="off"
                  placeholder="Søk etter navn"
                  value={søk}
                  onChange={(e) => setSøk(e.target.value)}
                />
                <div className="knapperad" style={{ marginTop: 'var(--rom-1)' }}>
                  <label htmlFor="nytt-niva" className="hjelp" style={{ margin: 0 }}>
                    som
                  </label>
                  <select
                    id="nytt-niva"
                    value={nyttNivå}
                    onChange={(e) => setNyttNivå(e.target.value as Nivå)}
                  >
                    {NIVÅER.map((nivå) => (
                      <option key={nivå} value={nivå}>
                        {NIVÅNAVN[nivå]}
                      </option>
                    ))}
                  </select>
                </div>
                {treff && treff.length === 0 && (
                  <p className="hjelp">Fant ingen i klubben med det navnet.</p>
                )}
                {treff && treff.length > 0 && (
                  <ul className="tilgangsliste">
                    {treff.map((medlem) => (
                      <li key={medlem.eksternId}>
                        <span>{medlem.navn}</span>
                        <button disabled={jobber} onClick={() => void gi(medlem)}>
                          Gi tilgang
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {søkefeil && <p className="feil">{søkefeil}</p>}
                <p className="hjelp">
                  Personen får tilgangen første gang hen logger inn med Eventor, og
                  finner arrangementet på startsida.
                </p>
              </div>
            )}

            <h3>Folk</h3>
            {liste.folk.length === 0 ? (
              <p className="hjelp">
                Ingen har åpnet arrangementet ennå. De dukker opp her første gang de
                bruker delelenka{medliste ? ', eller når du gir dem tilgang over' : ''}.
              </p>
            ) : (
              <ul className="tilgangsliste">
                {liste.folk.map((rad) => (
                  <li key={rad.brukerId}>
                    <label htmlFor={`niva-${rad.brukerId}`}>
                      {rad.navn}
                      {rad.brukerId === megId ? ' (deg)' : ''}
                    </label>
                    <select
                      id={`niva-${rad.brukerId}`}
                      value={rad.nivå}
                      disabled={jobber}
                      onChange={(e) => {
                        const nivå = lesTilgangsnivå(e.target.value)
                        if (nivå) void endre({ folk: [{ brukerId: rad.brukerId, nivå }] })
                      }}
                    >
                      {nivåvalg.map((nivå) => (
                        <option key={nivå} value={nivå}>
                          {NIVÅNAVN[nivå]}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            )}

            <dl className="nivåforklaring">
              {NIVÅER.map((nivå) => (
                <div key={nivå}>
                  <dt>{NIVÅNAVN[nivå]}</dt>
                  <dd>{NIVÅFORKLARING[nivå]}</dd>
                </div>
              ))}
            </dl>
          </>
        )}

        {feil && <p className="feil">{feil}</p>}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button className="primar" onClick={onClose}>
            Ferdig
          </button>
        </div>
    </Dialog>
  )
}
