import { useEffect, useState } from 'react'
import { Dialog } from './Dialog'
import {
  type Brukerliste,
  endreBruker,
  fjernBruker,
  hentBrukere,
  invitasjonslenke,
  lagInvitasjon,
  leggTilMedlem,
  type ServerConfig,
  søkMedlemmer,
  trekkInvitasjon,
} from '../lib/server'
import { type Brukerrad, erAdmin, type Klubbmedlem, ROLLENAVN } from '../lib/tilgang'

export interface BrukereDialogProps {
  config: ServerConfig
  /** Administratoren som ser på, så egen rad kan merkes. */
  megId: string
  onClose: () => void
}

/**
 * Tilgangen til kartarkivet i lista: ingen, bare bruke kartene (løyper og
 * utskrift, se `Bruker.kartfiler`), eller også laste ned kartfilene.
 */
type Kartarkivnivå = 'ingen' | 'bruk' | 'last-ned'

function kartarkivnivå(bruker: Brukerrad): Kartarkivnivå {
  if (erAdmin(bruker)) return 'last-ned'
  if (!bruker.kartarkiv) return 'ingen'
  return bruker.kartfiler ? 'last-ned' : 'bruk'
}

/**
 * Brukerne på tjenesten, for en administrator.
 *
 * Her gjøres en bruker til administrator (eller tilbake til vanlig bruker), og
 * her gis tilgangen til kartarkivet — den har ingen før en administrator har
 * gitt den. Tilgangen kan være «Bruke kartene» (legge løyper og skrive ut,
 * uten å få kartfila, se `lib/kartfilrett.ts`) eller også «Laste ned
 * kartfilene». En superadministrator står i lista, men kan ikke endres: rollen
 * kommer fra oppsettet på serveren. Det gjør heller ikke rollen en har fra
 * klubben i Eventor.
 *
 * Med Eventor kommer brukerne inn av seg selv første gang de logger inn; et
 * medlem som ikke har vært innom, kan legges til fra medlemslista, så
 * tilgangen står klar. Med egne brukere på serveren (`server/src/lokale.ts`)
 * kan ingen registrere seg selv: en ny bruker blir til ved at en lenke lages
 * her og sendes til den det gjelder. Et glemt passord løses på samme vis.
 * Serveren har ingen e-post, så lenka må kopieres og sendes for hånd.
 */
export function BrukereDialog({ config, megId, onClose }: BrukereDialogProps) {
  const [liste, setListe] = useState<Brukerliste | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  /** Lenka som nettopp ble laget. Den vises bare her, og bare til dialogen lukkes. */
  const [ny, setNy] = useState<{ lenke: string; til: string } | null>(null)
  const [kopiert, setKopiert] = useState(false)
  const [filter, setFilter] = useState('')
  /** Søket i medlemslista. `null` i `treff` er ingen søk ennå. */
  const [søk, setSøk] = useState('')
  const [treff, setTreff] = useState<Klubbmedlem[] | null>(null)
  const [søkefeil, setSøkefeil] = useState<string | null>(null)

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

  const medlemsliste = liste?.medlemsliste === true

  // Søker når det har vært stille i feltet en liten stund, ikke per tastetrykk.
  useEffect(() => {
    const tekst = søk.trim()
    if (!medlemsliste || tekst.length < 2) {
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
  }, [config, søk, medlemsliste])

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

  const inviter = (valg: { rolle: 'admin' | 'medlem' } | { brukerId: string }, til: string) =>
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

  const fjern = (bruker: Brukerrad) => {
    if (
      !confirm(
        `Fjerne ${bruker.navn}? Brukeren, passnøklene og tilgangene til arrangementene slettes.`,
      )
    ) {
      return
    }
    void gjør(async () => setListe(await fjernBruker(config, bruker.id)))
  }

  const settRolle = (bruker: Brukerrad, rolle: 'admin' | 'medlem') => {
    if (
      bruker.id === megId &&
      rolle === 'medlem' &&
      !confirm('Ta administratorrollen fra deg selv? Du kan ikke gi deg den tilbake.')
    ) {
      return
    }
    void gjør(async () => setListe(await endreBruker(config, bruker.id, { rolle })))
  }

  const tekst = filter.trim().toLocaleLowerCase('nb')
  const viste = (liste?.brukere ?? []).filter(
    (b) =>
      !tekst ||
      b.navn.toLocaleLowerCase('nb').includes(tekst) ||
      (b.brukernavn ?? '').includes(tekst),
  )
  const kjente = new Set((liste?.brukere ?? []).map((b) => b.navn))

  return (
    <Dialog label="Brukere" onClose={onClose} lukkPåBakgrunn={false}>
      <h2>Brukere</h2>
      <p className="hjelp">
        Alle som logger inn, kan lage egne kart og løp. Her velger du hvem som også er
        administratorer, og hvem som ser kartene i kartarkivet: «Bruke» gir løyper og
        utskrift på kartene, men ikke OCAD-fila; «Laste ned» gir også fila. En administrator styrer
        brukerne, kartarkivet, klubbens logoer og fargeoppsett, og kan slå på
        superadmin-modus.
      </p>

      {liste?.lokale && (
        <>
          <p className="hjelp">
            Nye brukere kommer inn med en invitasjonslenke. Lag en, og send den til den det
            gjelder — hen velger brukernavn og passord selv. Lenka gjelder én gang, i to uker.
          </p>
          <div className="knapperad">
            <button
              disabled={jobber}
              onClick={() => void inviter({ rolle: 'medlem' }, 'en ny bruker')}
            >
              Inviter en bruker
            </button>
            <button
              disabled={jobber}
              onClick={() => void inviter({ rolle: 'admin' }, 'en ny administrator')}
            >
              Inviter en administrator
            </button>
          </div>
        </>
      )}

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
            Lenka vises bare nå. Den som har den, kommer inn, så send den rett til den det
            gjelder.
          </p>
        </div>
      )}

      {medlemsliste && (
        <div className="felt">
          <label htmlFor="brukermedlemssok">Legg til noen som ikke har logget inn ennå</label>
          <input
            id="brukermedlemssok"
            type="search"
            autoComplete="off"
            placeholder="Søk i medlemslista til klubben"
            value={søk}
            onChange={(e) => setSøk(e.target.value)}
          />
          {treff && treff.length === 0 && (
            <p className="hjelp">Fant ingen i klubben med det navnet.</p>
          )}
          {treff && treff.length > 0 && (
            <ul className="tilgangsliste">
              {treff.map((medlem) => (
                <li key={medlem.eksternId}>
                  <span>{medlem.navn}</span>
                  <button
                    disabled={jobber}
                    onClick={() =>
                      void gjør(async () => {
                        setListe(await leggTilMedlem(config, medlem.eksternId))
                        setSøk('')
                        setFilter(medlem.navn)
                      })
                    }
                  >
                    {kjente.has(medlem.navn) ? 'Vis i lista' : 'Legg til'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {søkefeil && <p className="feil">{søkefeil}</p>}
          <p className="hjelp">
            Personen står da i lista under, og det du gir, gjelder fra første innlogging.
          </p>
        </div>
      )}

      {!liste && !feil && <p className="hjelp">Henter …</p>}

      {liste && (
        <>
          <h3>Brukere ({liste.brukere.length})</h3>
          {liste.brukere.length > 8 && (
            <div className="felt">
              <input
                type="search"
                aria-label="Søk i brukerne"
                autoComplete="off"
                placeholder="Søk i brukerne"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </div>
          )}
          <ul className="tilgangsliste brukerliste">
            {viste.map((bruker) => {
              const superadmin = bruker.rolle === 'superadmin'
              // Rollen fra klubben i Eventor kan ikke tas bort her.
              const låst = superadmin || bruker.fraKilde !== 'medlem'
              const lokal = bruker.kilde === 'lokal'
              return (
                <li key={bruker.id}>
                  <span>
                    {bruker.navn}
                    {bruker.id === megId ? ' (deg)' : ''}
                    <small className="passnøkkeltid">
                      {bruker.brukernavn ? `${bruker.brukernavn} · ` : ''}
                      {sistInne(bruker)}
                    </small>
                  </span>
                  <span className="knapperad brukervalg">
                    <select
                      aria-label={`Kartarkivet for ${bruker.navn}`}
                      value={kartarkivnivå(bruker)}
                      disabled={jobber || erAdmin(bruker)}
                      title={
                        erAdmin(bruker)
                          ? 'En administrator ser alltid kartarkivet, og kan laste ned kartfilene'
                          : 'Bruke: legge løyper på kartene og skrive ut PDF-er, uten å få kartfila. Laste ned: også OCAD-fila.'
                      }
                      onChange={(e) => {
                        const nivå = e.target.value as Kartarkivnivå
                        void gjør(async () =>
                          setListe(
                            await endreBruker(config, bruker.id, {
                              kartarkiv: nivå !== 'ingen',
                              ...(nivå !== 'ingen' ? { kartfiler: nivå === 'last-ned' } : {}),
                            }),
                          ),
                        )
                      }}
                    >
                      <option value="ingen">Uten kartarkiv</option>
                      <option value="bruk">Kartarkiv: bruke</option>
                      <option value="last-ned">Kartarkiv: laste ned</option>
                    </select>
                    {låst && !(lokal && !superadmin) ? (
                      <span
                        className="brukerrolle"
                        title={
                          superadmin
                            ? 'Rollen kommer fra oppsettet på serveren og kan ikke endres her'
                            : 'Rollen kommer fra klubben i Eventor og kan ikke tas bort her'
                        }
                      >
                        {ROLLENAVN[bruker.rolle]}
                        {!superadmin && ' (fra Eventor)'}
                      </span>
                    ) : (
                      <select
                        aria-label={`Rollen til ${bruker.navn}`}
                        value={bruker.rolle}
                        disabled={jobber}
                        onChange={(e) =>
                          settRolle(bruker, e.target.value === 'admin' ? 'admin' : 'medlem')
                        }
                      >
                        <option value="medlem">{ROLLENAVN.medlem}</option>
                        <option value="admin">{ROLLENAVN.admin}</option>
                      </select>
                    )}
                    {lokal && (
                      <>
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
                          disabled={jobber || bruker.id === megId || superadmin}
                          aria-label={`Fjern ${bruker.navn}`}
                          onClick={() => fjern(bruker)}
                        >
                          Fjern
                        </button>
                      </>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
          {viste.length === 0 && <p className="hjelp">Ingen brukere med det navnet.</p>}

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
    </Dialog>
  )
}

function dato(tid: number): string {
  return new Date(tid).toLocaleDateString('nb-NO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function sistInne(bruker: Brukerrad): string {
  return bruker.sistInne ? `sist inne ${dato(bruker.sistInne)}` : 'har ikke logget inn'
}
