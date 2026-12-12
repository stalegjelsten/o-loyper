import { useEffect, useMemo, useRef, useState } from 'react'
import { Portal } from './Ark'
import { lastNedFil } from '../lib/eksport'
import { målestokkTekst, VANLIGE_MALESTOKKER } from '../lib/kartnorm'
import {
  beltebredde,
  karthusk,
  karthuskrute,
  rensKarthusk,
  STANDARD_KARTHUSK,
  type Karthuskvalg,
} from '../lib/trykk/karthusk'
import type { Sidevalg } from '../lib/trykk/loypePdf'
import type { Utskriftsmotor } from '../lib/trykk/utskriftMotor'
import { perArk } from '../lib/trykk/utskriftsvalg'

const NØKKEL = 'loypelegging.karthusk'

function lesValg(): Karthuskvalg {
  try {
    return rensKarthusk(JSON.parse(localStorage.getItem(NØKKEL) ?? 'null'))
  } catch {
    return rensKarthusk(null)
  }
}

const mm = (v: number) => Math.round(v)

/**
 * Karthusk: løypa som ett lite kartutsnitt per strekk, i et rutenett på
 * arket. Dialogen viser arket slik det blir, og lager PDF-en. Trykket
 * (kartinnhold, farger, strektykkelse) er som for løypa i Utskrift.
 */
export function KarthuskDialog({
  motor,
  side,
  løypenavn,
  tittel,
  onLukk,
}: {
  motor: Utskriftsmotor
  /** Løypa slik den ellers skrives ut. Arket og layouten på det gjelder ikke her. */
  side: Sidevalg
  løypenavn: string
  tittel: string
  onLukk: () => void
}) {
  const [valg, setValg] = useState<Karthuskvalg>(lesValg)
  const endre = (endring: Partial<Karthuskvalg>) => {
    const ny = rensKarthusk({ ...valg, ...endring })
    setValg(ny)
    try {
      localStorage.setItem(NØKKEL, JSON.stringify(ny))
    } catch {
      // Uten lagring gjelder valgene bare denne gangen.
    }
  }
  const husk = useMemo(() => karthusk(side, valg), [side, valg])
  const rute = karthuskrute(valg)
  const perSide = perArk(husk.ark)
  const antallArk = Math.max(1, Math.ceil(husk.sider.length / perSide))
  const [arknr, setArknr] = useState(0)
  const viser = Math.min(arknr, antallArk - 1)

  const lerret = useRef<HTMLCanvasElement>(null)
  const [tegner, setTegner] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const [jobber, setJobber] = useState(false)
  const forespørsel = useRef(0)
  const nøkkel = JSON.stringify({ sider: husk.sider.map((s) => ({ ...s, event: undefined })), ark: husk.ark, viser })
  useEffect(() => {
    const sider = husk.sider.slice(viser * perSide, (viser + 1) * perSide)
    if (sider.length === 0 || !motor.forhåndsvisArk) return
    const nr = ++forespørsel.current
    setTegner(true)
    const t = setTimeout(() => {
      motor.forhåndsvisArk!(sider, husk.ark, 1536).then(
        (v) => {
          if (nr === forespørsel.current && lerret.current) {
            const c = lerret.current
            c.width = v.bilde.width
            c.height = v.bilde.height
            c.getContext('2d')?.drawImage(v.bilde, 0, 0)
            setFeil(null)
            setTegner(false)
          }
          v.bilde.close()
        },
        (err: unknown) => {
          if (nr !== forespørsel.current) return
          setFeil(err instanceof Error ? err.message : 'Klarte ikke å tegne arket.')
          setTegner(false)
        },
      )
    }, 150)
    return () => clearTimeout(t)
    // Sidene bærer hele arrangementet; nøkkelen sier når noe som tegnes, er endret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nøkkel, motor])

  const lagPdf = async () => {
    setJobber(true)
    setFeil(null)
    try {
      const r = await motor.lagPdf(husk.sider, `${tittel} – karthusk ${løypenavn}`, husk.ark)
      const navn = `${tittel} ${løypenavn} karthusk.pdf`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ')
      lastNedFil(new Blob([r.pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), navn)
    } catch (err) {
      setFeil(err instanceof Error ? err.message : 'Klarte ikke å lage PDF-en.')
    } finally {
      setJobber(false)
    }
  }

  const målestokker = [...new Set([...VANLIGE_MALESTOKKER, 20000, 25000])].sort((a, b) => a - b)
  const ingen = husk.strekk.length === 0
  const egne = husk.strekk.filter((x) => valg.perStrekk?.[x.nøkkel] !== undefined).length

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog karthusk-dialog"
          role="dialog"
          aria-label="Karthusk"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Karthusk · {løypenavn}</h2>
          <p className="hjelp">
            Hvert strekk i løypa får sin egen lille kartbit. Klipp arket i biter, gi løperen den første på
            start og heng de neste på postene: biten «3 – 4» henger på post 3. Løperen ser på biten, husker
            veien og løper til neste post uten kart.
          </p>

          {ingen ? (
            <p className="advarsel" role="status">
              Løypa har ingen strekk å dele opp. Karthusk trenger en vanlig løype med poster i rekkefølge;
              i en gaflet løype må en variant være valgt.
            </p>
          ) : (
            <div className="karthusk-innhold">
              <div className="karthusk-valg">
                <div className="felt">
                  <label htmlFor="karthusk-ark">Ark</label>
                  <select
                    id="karthusk-ark"
                    value={`${valg.ark}-${valg.liggende ? 'l' : 's'}`}
                    onChange={(e) => {
                      const [ark, retning] = e.target.value.split('-')
                      endre({ ark: ark === 'a3' ? 'a3' : 'a4', liggende: retning === 'l' })
                    }}
                  >
                    <option value="a4-s">A4 stående</option>
                    <option value="a4-l">A4 liggende</option>
                    <option value="a3-s">A3 stående</option>
                    <option value="a3-l">A3 liggende</option>
                  </select>
                </div>
                <div className="felt">
                  <label htmlFor="karthusk-kolonner">Ruter bortover</label>
                  <input
                    id="karthusk-kolonner"
                    type="number"
                    min={1}
                    max={6}
                    value={valg.kolonner}
                    onChange={(e) => endre({ kolonner: Number(e.target.value) })}
                  />
                </div>
                <div className="felt">
                  <label htmlFor="karthusk-rader">Ruter nedover</label>
                  <input
                    id="karthusk-rader"
                    type="number"
                    min={1}
                    max={8}
                    value={valg.rader}
                    onChange={(e) => endre({ rader: Number(e.target.value) })}
                  />
                </div>
                <div className="felt">
                  <label htmlFor="karthusk-målestokk">Målestokk</label>
                  <select
                    id="karthusk-målestokk"
                    value={valg.målestokk ?? ''}
                    onChange={(e) => endre({ målestokk: e.target.value ? Number(e.target.value) : null })}
                  >
                    <option value="">Tilpasset det lengste strekket</option>
                    {målestokker.map((m) => (
                      <option key={m} value={m}>
                        {målestokkTekst(m)}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="avkryss">
                  <input
                    type="checkbox"
                    checked={valg.belte !== null}
                    onChange={(e) => endre({ belte: e.target.checked ? STANDARD_KARTHUSK.belte : null })}
                  />
                  <span>Bare kartet rundt strekket (sparer toner)</span>
                </label>
                {valg.belte !== null && (
                  <>
                    <div className="strekglider">
                      <input
                        type="range"
                        aria-label="Minste bredde på kartet rundt strekket"
                        min={100}
                        max={800}
                        step={10}
                        value={valg.belte}
                        onChange={(e) => endre({ belte: Number(e.target.value) })}
                      />
                      <span className="strekverdi">minst {valg.belte} m bredt</span>
                    </div>
                    <details className="karthusk-strekk">
                      <summary>
                        Bredde for hvert strekk
                        {egne > 0 ? ` (${egne} med egen)` : ''}
                      </summary>
                      <p className="hjelp">
                        Åpningen er en ellipse rundt strekket, og et langt strekk får en bredere. Dra en glider
                        for å gi strekket sin egen bredde.
                      </p>
                      {husk.strekk.map((s) => {
                        const egen = valg.perStrekk?.[s.nøkkel] !== undefined
                        return (
                          <div className="karthusk-strekkrad" key={s.nøkkel}>
                            <span className="karthusk-strekknavn">{s.navn}</span>
                            <input
                              type="range"
                              aria-label={`Bredde for ${s.navn}`}
                              min={100}
                              max={1500}
                              step={10}
                              value={beltebredde(valg, s, side.paatrykk.kartmålestokk)}
                              onChange={(e) =>
                                endre({ perStrekk: { ...valg.perStrekk, [s.nøkkel]: Number(e.target.value) } })
                              }
                            />
                            <span className="strekverdi">{beltebredde(valg, s, side.paatrykk.kartmålestokk)} m</span>
                            <button
                              type="button"
                              className="lenke"
                              disabled={!egen}
                              aria-label={`Vanlig bredde for ${s.navn}`}
                              onClick={() => {
                                const { [s.nøkkel]: _, ...resten } = valg.perStrekk ?? {}
                                endre({ perStrekk: resten })
                              }}
                            >
                              Nullstill
                            </button>
                          </div>
                        )
                      })}
                    </details>
                  </>
                )}
                <label className="avkryss">
                  <input type="checkbox" checked={valg.merke} onChange={(e) => endre({ merke: e.target.checked })} />
                  <span>Skriv strekket i hjørnet av hver bit</span>
                </label>
                <label className="avkryss">
                  <input type="checkbox" checked={valg.kant} onChange={(e) => endre({ kant: e.target.checked })} />
                  <span>Strek rundt bitene, til å klippe etter</span>
                </label>
                <p className={husk.forLange.length > 0 ? 'advarsel' : 'hjelp'} role="status">
                  {husk.strekk.length} biter på {mm(rute.bredde)} × {mm(rute.høyde)} mm i{' '}
                  {målestokkTekst(husk.målestokk)}, på {antallArk} ark.{' '}
                  {husk.forLange.length > 0
                    ? `For lange for biten: ${husk.forLange.join(', ')}. Velg en mindre målestokk, færre ruter eller «Tilpasset det lengste strekket».`
                    : 'Alle strekkene får plass.'}
                </p>
              </div>
              <div className="karthusk-ark">
                <canvas
                  ref={lerret}
                  className={tegner ? 'tegner' : undefined}
                  style={{ aspectRatio: `${husk.ark.bredde} / ${husk.ark.høyde}` }}
                  aria-label={`Ark ${viser + 1} av ${antallArk}`}
                />
                {antallArk > 1 && (
                  <div className="knapperad">
                    <button type="button" disabled={viser === 0} onClick={() => setArknr(viser - 1)}>
                      Forrige ark
                    </button>
                    <span className="hjelp">
                      Ark {viser + 1} av {antallArk}
                    </span>
                    <button type="button" disabled={viser >= antallArk - 1} onClick={() => setArknr(viser + 1)}>
                      Neste ark
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {feil && (
            <p className="advarsel" role="alert">
              {feil}
            </p>
          )}
          <div className="knapperad fyll">
            <button type="button" onClick={onLukk}>
              Lukk
            </button>
            {!ingen && (
              <button type="button" className="primar" disabled={jobber} onClick={lagPdf}>
                {jobber ? 'Lager PDF …' : 'Lag PDF'}
              </button>
            )}
          </div>
        </div>
      </div>
    </Portal>
  )
}
