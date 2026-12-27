import { useState } from 'react'
import { lastNedFil } from '../lib/eksport'
import type { Personverntreff, Personvernutvalg } from '../lib/personvern'
import { personvernutdrag, type ServerConfig, slettPersonvern, søkPersonvern } from '../lib/server'
import { Dialog } from './Dialog'

/**
 * Innsyn og sletting per løper, for administratoren (eller alle med det
 * felles passordet): søk på navnet eller Eventor-ID-en, se resultatene i
 * klokkeløpene og GPS-sporene på tvers av arrangementene, last ned et utdrag
 * til løperen, eller slett. Se `lib/personvern.ts` og `/api/personvern`.
 */
export interface PersonvernDialogProps {
  config: ServerConfig
  onClose: () => void
}

const nøkkel = (t: Personverntreff) =>
  t.slag === 'resultat'
    ? `r|${t.løpId}|${t.id}`
    : t.slag === 'spor'
      ? `s|${t.eventId}|${t.id}`
      : t.slag === 'tildeling'
        ? `t|${t.løpId}|${t.navn}`
        : `l|${t.eventId}|${t.id}`

function utvalgAv(treff: Personverntreff[], valgte: Set<string>): Personvernutvalg {
  const med = treff.filter((t) => valgte.has(nøkkel(t)))
  return {
    resultater: med.flatMap((t) => (t.slag === 'resultat' ? [{ løpId: t.løpId, id: t.id }] : [])),
    spor: med.flatMap((t) => (t.slag === 'spor' ? [{ eventId: t.eventId, id: t.id }] : [])),
    tildelinger: med.flatMap((t) => (t.slag === 'tildeling' ? [{ løpId: t.løpId, navn: t.navn }] : [])),
    løpere: med.flatMap((t) => (t.slag === 'løper' ? [{ eventId: t.eventId, id: t.id }] : [])),
  }
}

const dato = (ms: number) =>
  new Date(ms).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' })

const KILDE: Record<string, string> = {
  klokke: 'fra klokka',
  fil: 'fra en fil',
  eventor: 'brikketider fra Eventor',
}

function beskrivelse(t: Personverntreff): string {
  if (t.slag === 'resultat') {
    const hvor = [t.løpTittel || 'Klokkeløp', t.arrangement].filter(Boolean).join(', ')
    return `Resultat i ${hvor} · ${dato(t.start)} · ${KILDE[t.kilde]}${t.harSpor ? ' · med GPS-spor' : ''}`
  }
  if (t.slag === 'tildeling') {
    return `Tildelt gafling i ${[t.løpTittel || 'Klokkeløp', t.arrangement].filter(Boolean).join(', ')} · ${dato(t.start)}`
  }
  if (t.slag === 'løper') {
    const hvem = [t.startnr ? `startnummer ${t.startnr}` : null, t.lag].filter(Boolean).join(', ')
    return `I løperlista${t.løype ? ` til ${t.løype}` : ''} i ${t.arrangement ?? 'et arrangement'}${t.start ? ` · ${dato(t.start)}` : ''}${hvem ? ` · ${hvem}` : ''}`
  }
  return `GPS-spor ${KILDE[t.kilde]} i ${t.arrangement ?? 'et arrangement'} · ${dato(t.start)} · ${t.antall} punkter`
}

export function PersonvernDialog({ config, onClose }: PersonvernDialogProps) {
  const [søk, setSøk] = useState('')
  const [søkt, setSøkt] = useState('')
  const [treff, setTreff] = useState<Personverntreff[] | null>(null)
  const [valgte, setValgte] = useState<Set<string>>(new Set())
  const [bekreft, setBekreft] = useState(false)
  const [melding, setMelding] = useState<string | null>(null)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)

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

  const finn = () =>
    gjør(async () => {
      setMelding(null)
      setBekreft(false)
      const spørring = søk.trim()
      const funnet = await søkPersonvern(config, spørring)
      setSøkt(spørring)
      setTreff(funnet)
      setValgte(new Set(funnet.map(nøkkel)))
    })

  const utdrag = () =>
    gjør(async () => {
      const data = await personvernutdrag(config, utvalgAv(treff ?? [], valgte))
      const navn = søk.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'loper'
      lastNedFil(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
        `personvern-${navn}.json`,
      )
    })

  const slett = () =>
    gjør(async () => {
      const svar = await slettPersonvern(config, utvalgAv(treff ?? [], valgte))
      setTreff((før) => (før ?? []).filter((t) => !valgte.has(nøkkel(t))))
      setValgte(new Set())
      setBekreft(false)
      setMelding(
        `Slettet ${svar.resultater} resultater, ${svar.spor} GPS-spor, ${svar.tildelinger} tildelte gaflinger og ${svar.løpere} rader i løperlister.`,
      )
    })

  const veksle = (k: string) =>
    setValgte((før) => {
      const ny = new Set(før)
      if (ny.has(k)) ny.delete(k)
      else ny.add(k)
      return ny
    })

  const antall = valgte.size

  return (
    <Dialog label="Innsyn og sletting for en løper" onClose={onClose} lukkPåBakgrunn={false}>
      <h2>Innsyn og sletting for en løper</h2>
        <p className="hjelp">
          Når en løper ber om å se eller slette det som er lagret om hen: søk på navnet eller
          Eventor-ID-en. Du finner resultatene i klokkeløpene, GPS-sporene, gaflinger
          tildelt på forhånd og løperlistene til gaflede løyper, i alle arrangementene på serveren. Navnet ved status, kommentarer og versjoner hører til
          arbeidet i klubben, og står med arrangementet.
        </p>

        <form
          className="personvern-sok"
          onSubmit={(e) => {
            e.preventDefault()
            if (søk.trim().length >= 2) void finn()
          }}
        >
          <input
            type="search"
            aria-label="Navn eller Eventor-ID"
            placeholder="Navn eller Eventor-ID"
            value={søk}
            onChange={(e) => setSøk(e.target.value)}
            autoFocus
          />
          <button type="submit" disabled={jobber || søk.trim().length < 2}>
            Søk
          </button>
        </form>

        {treff && treff.length === 0 && !melding && (
          <p className="hjelp">Fant ingen resultater eller spor for «{søkt}».</p>
        )}

        {treff && treff.length > 0 && (
          <>
            <ul className="avkryssliste personvern-treff">
              {treff.map((t) => {
                const k = nøkkel(t)
                return (
                  <li key={k}>
                    <label className="avkryss">
                      <input type="checkbox" checked={valgte.has(k)} onChange={() => veksle(k)} />
                      <span>
                        <strong>{t.navn}</strong>
                        {t.slag === 'resultat' && t.klubb ? `, ${t.klubb}` : ''}
                        <small>{beskrivelse(t)}</small>
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
            <p className="hjelp">
              Sjekk at det er samme person: navnet kan være likt for flere, og en klokke uten
              navn heter gjerne «Løper».
            </p>
            {bekreft ? (
              <div className="knapperad">
                <button className="fare" disabled={jobber || antall === 0} onClick={() => void slett()}>
                  Ja, slett {antall} for godt
                </button>
                <button disabled={jobber} onClick={() => setBekreft(false)}>
                  Avbryt
                </button>
              </div>
            ) : (
              <div className="knapperad">
                <button disabled={jobber || antall === 0} onClick={() => void utdrag()}>
                  Last ned utdrag ({antall})
                </button>
                <button
                  className="fare"
                  disabled={jobber || antall === 0}
                  onClick={() => setBekreft(true)}
                >
                  Slett valgte …
                </button>
              </div>
            )}
          </>
        )}

        {melding && (
          <p className="hjelp" role="status">
            {melding}
          </p>
        )}
        {feil && <p className="feil">{feil}</p>}

        <p className="hjelp">
          Hva tjenesten lagrer og hvor lenge, står i{' '}
          <a href={`${config.url.replace(/\/$/, '')}/personvern`} target="_blank" rel="noreferrer">
            personvernerklæringen
          </a>
          .
        </p>

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          <button className="primar" onClick={onClose}>
            Ferdig
          </button>
        </div>
    </Dialog>
  )
}
