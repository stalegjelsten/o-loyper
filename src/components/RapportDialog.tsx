import { X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Portal } from './Ark'
import { lastNedFil } from '../lib/eksport'
import { målestokkTekst } from '../lib/kartnorm'
import { fileNameSafe } from '../lib/revisions'
import {
  belastningsrapport,
  kvalitetskontroll,
  løypeoversikt,
  postmatrise,
  type FunnAlvor,
} from '../lib/rapporter'
import {
  kvalitetskontrollCsv,
  kvalitetskontrollPdf,
  løypeoversiktCsv,
  løypeoversiktPdf,
  postbelastningCsv,
  postbelastningPdf,
  postmatriseCsv,
  postmatrisePdf,
  rapportCsvBlob,
  rapportPdfBlob,
  strekkbelastningCsv,
  strekkbelastningPdf,
} from '../lib/rapportEksport'
import type { EventData } from '../lib/types'

export type RapportFane = 'audit' | 'oversikt' | 'belastning' | 'matrise'

export interface RapportHopp {
  postId?: string
  løypeId?: string
  variant?: string
}

export interface RapportDialogProps {
  tittel: string
  event: EventData
  startFane?: RapportFane
  /** Postene med taggen «Meldepost», til sjekken av meldepost på gaflet post. */
  meldeposter?: ReadonlySet<string>
  onHoppTil: (mål: RapportHopp) => void
  onLukk: () => void
}

const ALVOR_ETIKETT: Record<FunnAlvor, string> = {
  feil: 'Feil',
  advarsel: 'Advarsel',
  info: 'Info',
}

/**
 * Rapporter og løypeanalyse for løypeleggeren:
 * 1. Kvalitetskontroll (Event Audit)
 * 2. Løypeoversikt (Course Summary)
 * 3. Post- og strekkbelastning (Control & Leg Load)
 * 4. Postmatrise (Control Cross-Reference)
 *
 * Alle fire rapportene kan eksporteres som CSV og PDF, og klikk på et funn,
 * en løype eller en post hopper rett til riktig sted i kartet.
 */
export function RapportDialog({
  tittel,
  event,
  startFane = 'audit',
  meldeposter,
  onHoppTil,
  onLukk,
}: RapportDialogProps) {
  const [fane, setFane] = useState<RapportFane>(startFane)
  const [alvorFilter, setAlvorFilter] = useState<'alle' | FunnAlvor>('alle')
  const [belastningVisning, setBelastningVisning] = useState<'poster' | 'strekk'>('poster')
  const [visDeltakere, setVisDeltakere] = useState(false)
  const [deltakere, setDeltakere] = useState<Record<string, number>>({})
  const [visUbrukte, setVisUbrukte] = useState(false)

  const funn = useMemo(() => kvalitetskontroll(event, { meldeposter }), [event, meldeposter])
  const oversikt = useMemo(() => løypeoversikt(event), [event])
  const belastning = useMemo(() => belastningsrapport(event, deltakere), [event, deltakere])
  const matrise = useMemo(
    () => postmatrise(event, { inkluderUbrukte: visUbrukte }),
    [event, visUbrukte],
  )

  const antallFeil = useMemo(() => funn.filter((f) => f.alvor === 'feil').length, [funn])
  const antallAdvarsler = useMemo(() => funn.filter((f) => f.alvor === 'advarsel').length, [funn])
  const antallInfo = useMemo(() => funn.filter((f) => f.alvor === 'info').length, [funn])

  const filtrerteFunn = useMemo(
    () => (alvorFilter === 'alle' ? funn : funn.filter((f) => f.alvor === alvorFilter)),
    [funn, alvorFilter],
  )

  const harDeltakere = useMemo(
    () => Object.values(deltakere).some((n) => Number.isFinite(n) && n > 0),
    [deltakere],
  )

  const filPrefiks = fileNameSafe(tittel || 'arrangement')

  const eksporterCsv = () => {
    if (fane === 'audit') {
      lastNedFil(rapportCsvBlob(kvalitetskontrollCsv(funn)), `${filPrefiks}-kvalitetskontroll.csv`)
    } else if (fane === 'oversikt') {
      lastNedFil(rapportCsvBlob(løypeoversiktCsv(oversikt)), `${filPrefiks}-loypeoversikt.csv`)
    } else if (fane === 'belastning') {
      if (belastningVisning === 'poster') {
        lastNedFil(
          rapportCsvBlob(postbelastningCsv(belastning)),
          `${filPrefiks}-postbelastning.csv`,
        )
      } else {
        lastNedFil(
          rapportCsvBlob(strekkbelastningCsv(belastning)),
          `${filPrefiks}-strekkbelastning.csv`,
        )
      }
    } else {
      lastNedFil(rapportCsvBlob(postmatriseCsv(matrise)), `${filPrefiks}-postmatrise.csv`)
    }
  }

  const eksporterPdf = () => {
    if (fane === 'audit') {
      lastNedFil(
        rapportPdfBlob(kvalitetskontrollPdf(tittel, funn)),
        `${filPrefiks}-kvalitetskontroll.pdf`,
      )
    } else if (fane === 'oversikt') {
      lastNedFil(
        rapportPdfBlob(løypeoversiktPdf(tittel, oversikt)),
        `${filPrefiks}-loypeoversikt.pdf`,
      )
    } else if (fane === 'belastning') {
      if (belastningVisning === 'poster') {
        lastNedFil(
          rapportPdfBlob(postbelastningPdf(tittel, belastning)),
          `${filPrefiks}-postbelastning.pdf`,
        )
      } else {
        lastNedFil(
          rapportPdfBlob(strekkbelastningPdf(tittel, belastning)),
          `${filPrefiks}-strekkbelastning.pdf`,
        )
      }
    } else {
      lastNedFil(
        rapportPdfBlob(postmatrisePdf(tittel, matrise)),
        `${filPrefiks}-postmatrise.pdf`,
      )
    }
  }

  const viktigAntall = antallFeil + antallAdvarsler

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog oversiktsflate rapport-dialog"
          role="dialog"
          aria-label="Rapporter og løypeanalyse"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="rapport-topp">
            <h2>Rapporter og løypeanalyse · {tittel}</h2>
            <button onClick={onLukk} aria-label="Lukk rapporter">
              <X aria-hidden="true" />
            </button>
          </div>

          <div className="faner" role="tablist" aria-label="Rapporttype">
            <button
              role="tab"
              aria-selected={fane === 'audit'}
              onClick={() => setFane('audit')}
            >
              Kvalitetskontroll
              {viktigAntall > 0 && <span className="merke">{viktigAntall}</span>}
            </button>
            <button
              role="tab"
              aria-selected={fane === 'oversikt'}
              onClick={() => setFane('oversikt')}
            >
              Løypeoversikt
            </button>
            <button
              role="tab"
              aria-selected={fane === 'belastning'}
              onClick={() => setFane('belastning')}
            >
              Belastning
              {belastning.motgåendePar.length > 0 && (
                <span className="merke" title="Motgående strekk">
                  {belastning.motgåendePar.length}
                </span>
              )}
            </button>
            <button
              role="tab"
              aria-selected={fane === 'matrise'}
              onClick={() => setFane('matrise')}
            >
              Postmatrise
            </button>
          </div>

          <div className="rapport-kropp">
            {fane === 'audit' && (
              <>
                <div className="rapport-verktøylinje">
                  <div className="rapport-filtre" role="group" aria-label="Filtrer alvorlighetsgrad">
                    <button
                      aria-pressed={alvorFilter === 'alle'}
                      onClick={() => setAlvorFilter('alle')}
                    >
                      Alle ({funn.length})
                    </button>
                    <button
                      aria-pressed={alvorFilter === 'feil'}
                      onClick={() => setAlvorFilter('feil')}
                    >
                      Feil ({antallFeil})
                    </button>
                    <button
                      aria-pressed={alvorFilter === 'advarsel'}
                      onClick={() => setAlvorFilter('advarsel')}
                    >
                      Advarsler ({antallAdvarsler})
                    </button>
                    <button
                      aria-pressed={alvorFilter === 'info'}
                      onClick={() => setAlvorFilter('info')}
                    >
                      Info ({antallInfo})
                    </button>
                  </div>
                  <span className="hjelp">Klikk på et funn for å hoppe rett til posten eller løypa.</span>
                </div>

                {filtrerteFunn.length === 0 ? (
                  <p className="rapport-tom">
                    {funn.length === 0
                      ? 'Ingen avvik funnet — løypene og postene ser bra ut!'
                      : 'Ingen funn i valgt kategori.'}
                  </p>
                ) : (
                  <div className="tabellrom">
                    <table className="rapport-tabell">
                      <thead>
                        <tr>
                          <th>Alvor</th>
                          <th>Funn</th>
                          <th>Detalj</th>
                          <th aria-label="Handling" />
                        </tr>
                      </thead>
                      <tbody>
                        {filtrerteFunn.map((f) => {
                          const klikkbar = Boolean(f.postId || f.løypeId)
                          return (
                            <tr
                              key={f.id}
                              className={klikkbar ? 'rapport-klikkbar' : undefined}
                              onClick={
                                klikkbar
                                  ? () =>
                                      onHoppTil({
                                        postId: f.postId,
                                        løypeId: f.løypeId,
                                        variant: f.variant,
                                      })
                                  : undefined
                              }
                            >
                              <td>
                                <span className={`rapport-alvor rapport-alvor-${f.alvor}`}>
                                  {ALVOR_ETIKETT[f.alvor]}
                                </span>
                              </td>
                              <td>
                                <strong>{f.tittel}</strong>
                              </td>
                              <td>{f.detalj}</td>
                              <td className="rapport-tall">
                                {klikkbar && (
                                  <button
                                    className="lenkeknapp"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      onHoppTil({
                                        postId: f.postId,
                                        løypeId: f.løypeId,
                                        variant: f.variant,
                                      })
                                    }}
                                  >
                                    Vis ›
                                  </button>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {fane === 'oversikt' && (
              <>
                <div className="rapport-verktøylinje">
                  <span>
                    <strong>{oversikt.totaltLøyper}</strong> løyper ·{' '}
                    <strong>{oversikt.unikePosterIBruk}</strong> unike poster i bruk ·{' '}
                    <strong>{oversikt.ubruktePoster}</strong> ubrukte ·{' '}
                    <strong>{oversikt.totaltPostbesøk}</strong> postbesøk totalt
                  </span>
                </div>
                {oversikt.rader.length === 0 ? (
                  <p className="rapport-tom">Ingen løyper ennå.</p>
                ) : (
                  <div className="tabellrom">
                    <table className="rapport-tabell">
                      <thead>
                        <tr>
                          <th>Løype</th>
                          <th>Klasser</th>
                          <th className="rapport-tall">Poster</th>
                          <th className="rapport-tall">Lengde</th>
                          <th className="rapport-tall">Stigning</th>
                          <th className="rapport-tall">Snitt strekk</th>
                          <th className="rapport-tall">Korteste</th>
                          <th className="rapport-tall">Lengste</th>
                          <th className="rapport-tall">Del / Var</th>
                          <th className="rapport-tall">Målestokk</th>
                        </tr>
                      </thead>
                      <tbody>
                        {oversikt.rader.map((r) => {
                          const lengdeTekst =
                            r.minLengdeM !== undefined && r.maksLengdeM !== undefined
                              ? `${(r.minLengdeM / 1000).toFixed(2)}–${(r.maksLengdeM / 1000).toFixed(2)} km`
                              : `${(r.lengdeM / 1000).toFixed(2)} km`
                          const merker: string[] = []
                          if (r.deler > 1) merker.push(`${r.deler} del.`)
                          if (r.varianter > 0) merker.push(`${r.varianter} var.`)
                          return (
                            <tr
                              key={r.løypeId}
                              className="rapport-klikkbar"
                              onClick={() => onHoppTil({ løypeId: r.løypeId })}
                            >
                              <td className="rapport-navn">
                                <strong>{r.navn}</strong>
                              </td>
                              <td>{r.undertittel ?? '–'}</td>
                              <td className="rapport-tall">{r.poster}</td>
                              <td className="rapport-tall">{lengdeTekst}</td>
                              <td className="rapport-tall">
                                {r.stigningM ? `${r.stigningM} m` : '–'}
                              </td>
                              <td className="rapport-tall">{r.snittStrekkM} m</td>
                              <td className="rapport-tall">{r.kortesteStrekkM} m</td>
                              <td className="rapport-tall">{r.lengsteStrekkM} m</td>
                              <td className="rapport-tall">{merker.join(' / ') || '–'}</td>
                              <td className="rapport-tall">{målestokkTekst(r.målestokk)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {fane === 'belastning' && (
              <>
                <div className="rapport-verktøylinje">
                  <div className="rapport-filtre" role="group" aria-label="Belastningsvisning">
                    <button
                      aria-pressed={belastningVisning === 'poster'}
                      onClick={() => setBelastningVisning('poster')}
                    >
                      Poster ({belastning.poster.length})
                    </button>
                    <button
                      aria-pressed={belastningVisning === 'strekk'}
                      onClick={() => setBelastningVisning('strekk')}
                    >
                      Strekk ({belastning.strekk.length})
                    </button>
                  </div>
                  <button
                    className="liten"
                    onClick={() => setVisDeltakere((v) => !v)}
                  >
                    {visDeltakere
                      ? 'Skjul deltakertall'
                      : harDeltakere
                        ? 'Endre deltakertall …'
                        : 'Legg inn deltakertall per løype …'}
                  </button>
                </div>

                {visDeltakere && event.courses.length > 0 && (
                  <div className="rapport-deltakere">
                    {event.courses.map((l) => (
                      <label key={l.id} className="rapport-deltaker-felt">
                        <span>{l.name}</span>
                        <input
                          type="number"
                          min={0}
                          max={9999}
                          value={deltakere[l.id] || ''}
                          placeholder="0"
                          onChange={(e) => {
                            const n = Math.max(0, Math.floor(Number(e.target.value) || 0))
                            setDeltakere((prev) => ({ ...prev, [l.id]: n }))
                          }}
                        />
                      </label>
                    ))}
                  </div>
                )}

                {belastningVisning === 'strekk' && belastning.motgåendePar.length > 0 && (
                  <p className="varsel">
                    <strong>{belastning.motgåendePar.length} motgående strekk:</strong>{' '}
                    {belastning.motgåendePar
                      .map((p) => `${p.fraKode} ↔ ${p.tilKode}`)
                      .join(', ')}
                    .
                  </p>
                )}

                {belastningVisning === 'poster' ? (
                  <div className="tabellrom">
                    <table className="rapport-tabell">
                      <thead>
                        <tr>
                          <th>Kode</th>
                          <th>Beskrivelse</th>
                          <th className="rapport-tall">Løyper</th>
                          {harDeltakere && <th className="rapport-tall">Deltakere</th>}
                          <th>Brukes i</th>
                        </tr>
                      </thead>
                      <tbody>
                        {belastning.poster.map((p) => (
                          <tr
                            key={p.postId}
                            className="rapport-klikkbar"
                            onClick={() => onHoppTil({ postId: p.postId })}
                          >
                            <td>
                              <strong>{p.kode}</strong>
                            </td>
                            <td>{p.beskrivelse || '–'}</td>
                            <td className="rapport-tall">{p.antallLøyper}</td>
                            {harDeltakere && (
                              <td className="rapport-tall">{p.deltakere ?? 0}</td>
                            )}
                            <td className="rapport-løyper">{p.løyper.join(', ')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="tabellrom">
                    <table className="rapport-tabell">
                      <thead>
                        <tr>
                          <th>Strekk</th>
                          <th className="rapport-tall">Lengde</th>
                          <th className="rapport-tall">Løyper</th>
                          {harDeltakere && <th className="rapport-tall">Deltakere</th>}
                          <th>Brukes i</th>
                          <th>Motgående</th>
                        </tr>
                      </thead>
                      <tbody>
                        {belastning.strekk.map((s) => (
                          <tr
                            key={`${s.fraId}-${s.tilId}`}
                            className="rapport-klikkbar"
                            onClick={() =>
                              onHoppTil({ postId: s.fraId, løypeId: s.løypeIder[0] })
                            }
                          >
                            <td>
                              <strong>
                                {s.fraKode} → {s.tilKode}
                              </strong>
                            </td>
                            <td className="rapport-tall">{s.lengdeM} m</td>
                            <td className="rapport-tall">{s.antallLøyper}</td>
                            {harDeltakere && (
                              <td className="rapport-tall">{s.deltakere ?? 0}</td>
                            )}
                            <td className="rapport-løyper">{s.løyper.join(', ')}</td>
                            <td>
                              {s.motgående ? (
                                <span className="rapport-alvor rapport-alvor-advarsel">
                                  Møter {s.motgåendeLøyper.join(', ')}
                                </span>
                              ) : (
                                '–'
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {fane === 'matrise' && (
              <>
                <div className="rapport-verktøylinje">
                  <label className="rapport-sjekk">
                    <input
                      type="checkbox"
                      checked={visUbrukte}
                      onChange={(e) => setVisUbrukte(e.target.checked)}
                    />
                    Vis ubrukte poster
                  </label>
                  <span className="hjelp">
                    Tall viser postnummer i løypa (S = start, M = mål, K = kartutdeling, B = kartbytte).
                  </span>
                </div>
                {matrise.rader.length === 0 ? (
                  <p className="rapport-tom">Ingen poster å vise i matrisen.</p>
                ) : (
                  <div className="tabellrom">
                    <table className="rapport-tabell rapport-matrise">
                      <thead>
                        <tr>
                          <th className="rapport-fast">Kode</th>
                          <th>Beskrivelse</th>
                          <th className="rapport-tall">#</th>
                          {matrise.løyper.map((l) => (
                            <th key={l.id} className="rapport-tall">
                              {l.navn}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {matrise.rader.map((r) => (
                          <tr key={r.postId}>
                            <td className="rapport-fast">
                              <button
                                className="lenkeknapp"
                                onClick={() => onHoppTil({ postId: r.postId })}
                              >
                                <strong>{r.kode}</strong>
                              </button>
                            </td>
                            <td>{r.beskrivelse || '–'}</td>
                            <td className="rapport-tall">{r.antallLøyper}</td>
                            {r.celler.map((celle, idx) => {
                              const løype = matrise.løyper[idx]!
                              return (
                                <td
                                  key={løype.id}
                                  className={`rapport-tall${celle ? ' rapport-celle-aktiv' : ''}`}
                                  onClick={
                                    celle
                                      ? () =>
                                          onHoppTil({
                                            postId: r.postId,
                                            løypeId: løype.id,
                                          })
                                      : undefined
                                  }
                                >
                                  {celle}
                                </td>
                              )
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="knapperad">
            <button onClick={eksporterCsv}>Last ned CSV</button>
            <button onClick={eksporterPdf}>Last ned PDF</button>
            <button className="primar" onClick={onLukk}>
              Lukk
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
