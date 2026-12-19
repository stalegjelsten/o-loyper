import { useEffect, useState } from 'react'
import { Dialog } from './Dialog'
import {
  type Arrangementsoversikt,
  beOmTilgang,
  gjenopprettArrangement,
  hentArrangementsoversikt,
  type ServerConfig,
  slettArrangementPåServeren,
  trekkForespørsel,
} from '../lib/server'
import { type Arrangementsrad, NIVÅNAVN } from '../lib/tilgang'

export interface ArrangementerDialogProps {
  config: ServerConfig
  onClose: () => void
}

/**
 * Alle arrangementene på serveren, for en administrator.
 *
 * En administrator styrer tjenesten, men skal ikke av den grunn se løypene:
 * hen kan selv skulle løpe. Oversikten viser derfor bare at arrangementene
 * finnes og hvem som har tilgang. Vil hen inn, ber hen eierne om det, og de
 * får spørsmålet neste gang de åpner appen (`Tilgangsforesporsler`). Et
 * arrangement kan også slettes herfra, til å rydde: det legges i papirkurven,
 * som står nederst, og kan gjenopprettes derfra i 30 dager. Se
 * `server/src/ruter/tilgang.ts`.
 */
export function ArrangementerDialog({ config, onClose }: ArrangementerDialogProps) {
  const [oversikt, setOversikt] = useState<Arrangementsoversikt | null>(null)
  const liste = oversikt?.arrangementer ?? null
  const setListe = setOversikt
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  const [filter, setFilter] = useState('')
  /** Arrangementet det skrives en forespørsel til, og meldingen. */
  const [spør, setSpør] = useState<{ id: string; melding: string } | null>(null)

  useEffect(() => {
    let avbrutt = false
    hentArrangementsoversikt(config)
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

  const gjør = async (arbeid: () => Promise<Arrangementsoversikt>) => {
    setJobber(true)
    setFeil(null)
    try {
      setListe(await arbeid())
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
    } finally {
      setJobber(false)
    }
  }

  const slett = (a: Arrangementsrad) => {
    if (
      !confirm(
        `Slette «${a.title}» fra serveren? Det blir borte for alle, og ligger i papirkurven i 30 dager. Der kan en administrator gjenopprette det; etterpå slettes det for godt.` +
          (oversikt?.arrangørsystem
            ? ' Arrangørsystemet får beskjed, og koblingen til løpet der fjernes.'
            : ''),
      )
    ) {
      return
    }
    void gjør(() => slettArrangementPåServeren(config, a.id))
  }

  const tekst = filter.trim().toLocaleLowerCase('nb')
  const viste = (liste ?? []).filter(
    (a) =>
      !tekst ||
      a.title.toLocaleLowerCase('nb').includes(tekst) ||
      a.folk.some((person) => person.navn.toLocaleLowerCase('nb').includes(tekst)),
  )

  return (
    <Dialog label="Arrangementer på serveren" onClose={onClose} lukkPåBakgrunn={false}>
      <h2>Arrangementer på serveren</h2>
      <p className="hjelp">
        Du ser at arrangementene finnes og hvem som har tilgang, men ikke løypene og
        postene. Vil du inn i et arrangement, ber du om tilgang: eierne får spørsmålet neste
        gang de åpner appen. Arrangementene du har tilgang til, finner du på startsida. Det du sletter, ligger i
        papirkurven nederst i 30 dager.
      </p>

      {!liste && !feil && <p className="hjelp">Henter …</p>}

      {liste && liste.length > 8 && (
        <div className="felt">
          <input
            type="search"
            aria-label="Søk i arrangementene"
            autoComplete="off"
            placeholder="Søk etter navn eller person"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
      )}

      {liste && (
        <ul className="tilgangsliste brukerliste">
          {viste.map((a) => (
            <li key={a.id}>
              <span>
                {a.title}
                <small className="passnøkkeltid">
                  {a.eventDate || 'Uten dato'} ·{' '}
                  {a.folk.length === 0
                    ? 'ingen står i tilgangslista'
                    : a.folk
                        .map((person) => `${person.navn} (${NIVÅNAVN[person.nivå].toLowerCase()})`)
                        .join(', ')}
                </small>
              </span>
              <span className="knapperad brukervalg">
                {a.nivå ? (
                  <span className="brukerrolle">Du er {NIVÅNAVN[a.nivå].toLowerCase()}</span>
                ) : a.bedt ? (
                  <button
                    disabled={jobber}
                    title="Eierne er spurt. Trykk for å trekke forespørselen tilbake."
                    onClick={() => void gjør(() => trekkForespørsel(config, a.id))}
                  >
                    Venter på svar – trekk tilbake
                  </button>
                ) : (
                  <button
                    disabled={jobber || a.folk.every((person) => person.nivå !== 'eier')}
                    title={
                      a.folk.some((person) => person.nivå === 'eier')
                        ? undefined
                        : 'Arrangementet har ingen eier som kan svare'
                    }
                    onClick={() => setSpør({ id: a.id, melding: '' })}
                  >
                    Be om tilgang
                  </button>
                )}
                <button
                  className="fare"
                  disabled={jobber}
                  aria-label={`Slett ${a.title}`}
                  onClick={() => slett(a)}
                >
                  Slett
                </button>
              </span>
              {spør?.id === a.id && (
                <div className="felt" style={{ flex: '1 1 100%' }}>
                  <label htmlFor="foresporsel-melding">Melding til eierne (kan stå tom)</label>
                  <input
                    id="foresporsel-melding"
                    type="text"
                    maxLength={500}
                    autoFocus
                    placeholder="Hvorfor du trenger tilgang"
                    value={spør.melding}
                    onChange={(e) => setSpør({ id: a.id, melding: e.target.value })}
                  />
                  <div className="knapperad" style={{ marginTop: 'var(--rom-1)' }}>
                    <button
                      className="primar"
                      disabled={jobber}
                      onClick={() => {
                        const melding = spør.melding
                        setSpør(null)
                        void gjør(() => beOmTilgang(config, a.id, melding))
                      }}
                    >
                      Send forespørselen
                    </button>
                    <button onClick={() => setSpør(null)}>Avbryt</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {liste && viste.length === 0 && <p className="hjelp">Ingen arrangementer.</p>}

      {oversikt && oversikt.papirkurv.length > 0 && (
        <>
          <h3>Papirkurven ({oversikt.papirkurv.length})</h3>
          <p className="hjelp">
            Slettede arrangementer finnes ikke for noen, men kan gjenopprettes slik de var til
            fristen er ute.
            {oversikt.arrangørsystem &&
              ' Var løpet koblet til arrangørsystemet, må det kobles på nytt der etterpå.'}
          </p>
          <ul className="tilgangsliste brukerliste">
            {oversikt.papirkurv.map((a) => (
              <li key={a.id}>
                <span>
                  {a.title}
                  <small className="passnøkkeltid">
                    {a.eventDate || 'Uten dato'} · slettet {dato(a.slettet)}
                    {a.slettetAv ? ` av ${a.slettetAv}` : ''} · slettes for godt{' '}
                    {dato(a.slettes)}
                  </small>
                </span>
                <span className="knapperad brukervalg">
                  <button
                    disabled={jobber}
                    aria-label={`Gjenopprett ${a.title}`}
                    onClick={() => void gjør(() => gjenopprettArrangement(config, a.id))}
                  >
                    Gjenopprett
                  </button>
                </span>
              </li>
            ))}
          </ul>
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
  return new Date(tid).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' })
}
