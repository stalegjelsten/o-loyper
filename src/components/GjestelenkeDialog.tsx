import { Check, Link, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { delelenke } from '../lib/deling'
import {
  type Gjestelenke,
  type Lenkeløype,
  type Lenkemodus,
  LENKEMODUSER,
  løypeIder,
  MODUSFORKLARING,
  MODUSNAVN,
} from '../lib/gjestelenke'
import {
  endreGjestelenke,
  hentGjestelenker,
  lagGjestelenke,
  type ServerConfig,
  slettGjestelenke,
} from '../lib/server'
import type { Course } from '../lib/types'

export interface GjestelenkeDialogProps {
  config: ServerConfig
  /** Delingsnøkkelen til arrangementet. */
  kode: string
  /** Løypene i versjonen som er i bruk, i løypeorden. */
  løyper: readonly Pick<Course, 'id' | 'name'>[]
  onClose: () => void
}

interface Skjema {
  /** Lenka som endres, eller `null` for en ny. */
  id: string | null
  navn: string
  modus: Lenkemodus
  valgte: Set<string>
}

const tomt = (): Skjema => ({ id: null, navn: '', modus: 'kontroll', valgte: new Set() })

/**
 * Lenker til enkelte løyper: til en løypekontrollør, eller bare til å se på.
 *
 * Den som får lenka, ser bare løypene som er krysset av, med postene i dem —
 * ikke de andre løypene, ikke de andre postene, og ikke lagets kommentarer.
 * Serveren siler alt, se `lib/gjestelenke.ts`. Lenka virker uten passord, og
 * kan trekkes tilbake her.
 */
export function GjestelenkeDialog({ config, kode, løyper, onClose }: GjestelenkeDialogProps) {
  const [lenker, setLenker] = useState<Gjestelenke[] | null>(null)
  const [skjema, setSkjema] = useState<Skjema | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  const [kopiert, setKopiert] = useState<string | null>(null)
  /** Lenka som nettopp ble laget, så den kan pekes ut. */
  const [ny, setNy] = useState<string | null>(null)

  useEffect(() => {
    let avbrutt = false
    hentGjestelenker(config, kode)
      .then((svar) => {
        if (avbrutt) return
        setLenker(svar)
        if (svar.length === 0) setSkjema(tomt())
      })
      .catch((err: unknown) => {
        if (!avbrutt) setFeil(err instanceof Error ? err.message : String(err))
      })
    return () => {
      avbrutt = true
    }
  }, [config, kode])

  const lenkeFor = (l: Gjestelenke) => delelenke(l.nøkkel, config.url)

  const kopier = async (l: Gjestelenke) => {
    try {
      await navigator.clipboard.writeText(lenkeFor(l))
      setKopiert(l.id)
      setTimeout(() => setKopiert((k) => (k === l.id ? null : k)), 2000)
    } catch {
      // Utklippstavla kan være stengt (en eldre Safari, en innebygd nettleser).
      // Lenka står i feltet, merket, så den kan kopieres for hånd.
      setFeil('Fikk ikke kopiert. Lenka er merket i feltet — kopier den selv.')
      const felt = document.getElementById(`gjestelenke-adresse-${l.id}`)
      if (felt instanceof HTMLInputElement) {
        felt.focus()
        felt.select()
      }
    }
  }

  const jobb = async (arbeid: () => Promise<void>) => {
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

  const lagre = (s: Skjema) =>
    jobb(async () => {
      const felt = {
        navn: s.navn.trim(),
        modus: s.modus,
        løyper: løyper
          .filter((l) => s.valgte.has(l.id))
          .map((l): Lenkeløype => ({ id: l.id, navn: l.name })),
      }
      const lagret = s.id
        ? await endreGjestelenke(config, kode, s.id, felt)
        : await lagGjestelenke(config, kode, felt)
      setLenker((før) => {
        const uten = (før ?? []).filter((l) => l.id !== lagret.id)
        return s.id ? (før ?? []).map((l) => (l.id === lagret.id ? lagret : l)) : [...uten, lagret]
      })
      setSkjema(null)
      // Ikke kopiert av seg selv: etter et kall til serveren er trykket for
      // lenge siden, og nettleseren nekter da å skrive til utklippstavla.
      if (!s.id) setNy(lagret.id)
    })

  const trekk = (l: Gjestelenke) => {
    if (!confirm(`Trekke tilbake lenka til ${l.navn}? Den slutter å virke med en gang.`)) return
    void jobb(async () => {
      await slettGjestelenke(config, kode, l.id)
      setLenker((før) => (før ?? []).filter((x) => x.id !== l.id))
    })
  }

  /** Løypenavnene lenka gjelder nå. En løype som er borte, står med navnet den hadde. */
  const løypenavn = (l: Gjestelenke) => {
    const ider = løypeIder(løyper, l.løyper)
    const nå = løyper.filter((x) => ider.has(x.id)).map((x) => x.name)
    const borte = l.løyper.filter((v) => !løyper.some((x) => x.id === v.id || x.name === v.navn))
    return [...nå, ...borte.map((v) => `${v.navn} (finnes ikke)`)].join(', ')
  }

  const kanLagre =
    skjema !== null && skjema.navn.trim().length > 0 && skjema.valgte.size > 0 && !jobber

  return (
    <div className="overlegg">
      <div className="dialog" role="dialog" aria-label="Lenker til enkelte løyper">
        <h2>Lenker til enkelte løyper</h2>
        <p className="hjelp">
          Send en løypekontrollør en lenke til bare de løypene hen skal se. Den som
          åpner lenka, ser ikke de andre løypene eller postene deres, og slipper
          inn uten passord.
        </p>

        {!lenker && !feil && <p className="hjelp">Henter …</p>}

        {lenker && lenker.length > 0 && (
          <ul className="tilgangsliste gjestelenker">
            {lenker.map((l) => (
              <li key={l.id} className={ny === l.id ? 'ny' : undefined}>
                <div className="gjestelenke-topp">
                  <div className="gjestelenke-tekst">
                    <strong>{l.navn}</strong>
                    <span className="passnøkkeltid">
                      {MODUSNAVN[l.modus]} · {løypenavn(l) || 'ingen løyper'}
                      {l.sistBrukt
                        ? ` · sist brukt ${new Date(l.sistBrukt).toLocaleDateString('nb-NO')}`
                        : ' · ikke åpnet ennå'}
                    </span>
                  </div>
                  <div className="knapperad">
                    <button
                      onClick={() => void kopier(l)}
                      aria-label={`Kopier lenka til ${l.navn}`}
                      title="Kopier lenka"
                    >
                      {kopiert === l.id ? <Check aria-hidden="true" /> : <Link aria-hidden="true" />}
                    </button>
                    <button
                      onClick={() =>
                        setSkjema({
                          id: l.id,
                          navn: l.navn,
                          modus: l.modus,
                          valgte: løypeIder(løyper, l.løyper),
                        })
                      }
                      disabled={jobber}
                      aria-label={`Endre lenka til ${l.navn}`}
                      title="Endre"
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <button
                      onClick={() => trekk(l)}
                      disabled={jobber}
                      aria-label={`Trekk tilbake lenka til ${l.navn}`}
                      title="Trekk tilbake"
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <input
                  id={`gjestelenke-adresse-${l.id}`}
                  className="gjestelenke-adresse"
                  type="text"
                  readOnly
                  value={lenkeFor(l)}
                  aria-label={`Lenka til ${l.navn}`}
                  onFocus={(e) => e.target.select()}
                />
                {ny === l.id && (
                  <p className="hjelp">Lenka er laget. Kopier den, og send den til {l.navn}.</p>
                )}
              </li>
            ))}
          </ul>
        )}

        {skjema ? (
          <div className="kort" style={{ marginTop: 'var(--rom-2)' }}>
            <h3 style={{ marginTop: 0 }}>{skjema.id ? 'Endre lenka' : 'Ny lenke'}</h3>
            <div className="felt">
              <label htmlFor="gjestelenke-navn">Hvem er den til</label>
              <input
                id="gjestelenke-navn"
                type="text"
                value={skjema.navn}
                placeholder="Kari, løypekontrollør"
                maxLength={100}
                onChange={(e) => setSkjema({ ...skjema, navn: e.target.value })}
              />
            </div>

            <div className="felt">
              <label htmlFor="gjestelenke-modus">Hva lenka gir</label>
              <select
                id="gjestelenke-modus"
                value={skjema.modus}
                onChange={(e) =>
                  setSkjema({ ...skjema, modus: e.target.value === 'visning' ? 'visning' : 'kontroll' })
                }
              >
                {LENKEMODUSER.map((m) => (
                  <option key={m} value={m}>
                    {MODUSNAVN[m]}
                  </option>
                ))}
              </select>
              <p className="hjelp">{MODUSFORKLARING[skjema.modus]}</p>
            </div>

            <fieldset className="gjestelenke-løyper">
              <legend>Løyper</legend>
              {løyper.length === 0 && <p className="hjelp">Arrangementet har ingen løyper ennå.</p>}
              {løyper.map((l) => (
                <label key={l.id} className="avkryss">
                  <input
                    type="checkbox"
                    checked={skjema.valgte.has(l.id)}
                    onChange={(e) => {
                      const valgte = new Set(skjema.valgte)
                      if (e.target.checked) valgte.add(l.id)
                      else valgte.delete(l.id)
                      setSkjema({ ...skjema, valgte })
                    }}
                  />
                  {l.name}
                </label>
              ))}
            </fieldset>

            <div className="knapperad">
              <button className="primar" disabled={!kanLagre} onClick={() => void lagre(skjema)}>
                {skjema.id ? 'Lagre' : 'Lag lenka'}
              </button>
              {lenker && lenker.length > 0 && (
                <button onClick={() => setSkjema(null)} disabled={jobber}>
                  Avbryt
                </button>
              )}
            </div>
          </div>
        ) : (
          lenker && (
            <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
              <button onClick={() => setSkjema(tomt())}>Ny lenke …</button>
            </div>
          )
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
