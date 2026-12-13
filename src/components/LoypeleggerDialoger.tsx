import { useMemo, useState } from 'react'
import { useArrangørsystem } from '../lib/arrangorsystem'
import { Portal } from './Ark'
import { lastNedFil } from '../lib/eksport'
import { fileNameSafe } from '../lib/revisions'
import {
  beregnBeskrivelsesSider,
  beskrivelsesPdf,
} from '../lib/trykk/beskrivelsesPdf'
import {
  erNormensStørrelser,
  målestokkTekst,
  normmål,
  type Paatrykk,
  type PaatrykkModus,
} from '../lib/kartnorm'
import {
  FØRSTE_KODE,
  endreUtseende,
  nyLøypeFraPlan,
  omnummererPoster,
  settKlasser,
  settSkjulVarianterPåKart,
  settStafett,
  type Løypeutkast,
} from '../lib/loypelegging'
import { alleVarianter, greinBokstaver, harGafling, stafettFordeling } from '../lib/gafling'
import type { Klasseplan } from '../lib/utkast'
import {
  PLAN_ENDRES,
  delKlasser,
  klasserILøype,
  planMotLøypene,
} from '../lib/planavvik'
import {
  filtrerteLedige,
  harRegistervalg,
  registerValg,
  type Postregister,
  type Registerfilter,
} from '../lib/postregister'
import type { Beskrivelsesmodus, Course, EventData, StafettOppsett } from '../lib/types'

const MODUSNAVN: Record<PaatrykkModus, string> = {
  forstørret: 'forstørret fra normen',
  kart: 'normmål i kartets målestokk',
  utskrift: 'fast normmål på utskriften',
}

/**
 * Utseendet på løypepåtrykket, sett fra løypeleggeren.
 *
 * Utskriftsmålestokken, kartnormen og symbolstørrelsen settes ett sted — i
 * «Kartpåtrykk» i Layout — og gjelder kartet i appen,
 * løypeleggeren og utskriften. De sto før her også, og da kunne de to stedene
 * si hver sitt. Her vises de, med veien dit. Overtrykket hører til løypefila
 * og legges i utkastet.
 */
export function Utseendedialog({
  utkast,
  paatrykk,
  standardSkala,
  gjør,
  onPaatrykk,
  onLukk,
}: {
  utkast: Løypeutkast
  paatrykk: Paatrykk
  /** Målestokken løypene skrives ut i når de ikke har sin egen. */
  standardSkala: number
  gjør: (u: Løypeutkast) => void
  /** Åpner «Kartpåtrykk», der verdiene endres. */
  onPaatrykk?: () => void
  onLukk: () => void
}) {
  const event = utkast.event
  const norm = normmål(paatrykk)

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog"
          role="dialog"
          aria-label="Utseende på løypepåtrykket"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Utseende på påtrykket</h2>

          <dl className="nokkeltall">
            <div>
              <dt>Utskriftsmålestokk</dt>
              <dd>{målestokkTekst(standardSkala)}</dd>
            </div>
            <div>
              <dt>Kartnorm</dt>
              <dd>{norm.navn}</dd>
            </div>
            <div>
              <dt>Symbolstørrelse</dt>
              <dd>
                {MODUSNAVN[paatrykk.modus]}
                {erNormensStørrelser(paatrykk.størrelser) ? '' : ', egne størrelser'}
              </dd>
            </div>
          </dl>
          <p className="hjelp">
            Endres i «Kartpåtrykk» under Utskrift — for alle løypene, eller for
            én løype, som kan få sin egen strekbredde og egne ringer.
            Målestokken for en enkelt løype settes i løypeskjemaet.
          </p>
          {onPaatrykk && (
            <div className="knapperad">
              <button
                onClick={() => {
                  onLukk()
                  onPaatrykk()
                }}
              >
                Endre kartpåtrykket
              </button>
            </div>
          )}

          <div className="felt">
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={event.blandLilla !== false}
                onChange={(e) => gjør(endreUtseende(utkast, { blandLilla: e.target.checked }))}
              />
              Overtrykk (lilla slipper kartet under fram)
            </label>
          </div>

          <div className="knapperad fyll">
            <button className="primar" onClick={onLukk}>
              Ferdig
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

/**
 * Omnummererer alle vanlige poster fra valgt startkode — som Purple Pens
 * «Change Control Codes».
 */
export function OmnummererDialog({
  utkast,
  register,
  registerFilter: startFilter,
  gjør,
  onLukk,
}: {
  utkast: Løypeutkast
  register?: Postregister | null
  registerFilter?: Registerfilter
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const [startKode, setStartKode] = useState(FØRSTE_KODE)
  const [rekkefølge, setRekkefølge] = useState<'løyper' | 'koder'>('løyper')
  const [brukRegister, setBrukRegister] = useState(Boolean(register))
  const [filter, setFilter] = useState<Registerfilter>(startFilter ?? {})
  const antall = utkast.event.controls.filter((c) => c.kind === 'normal').length
  const valg = register ? registerValg(register) : null
  const antallLedigeIUtvalg =
    register && brukRegister
      ? filtrerteLedige(register, [], filter).filter((k) => /^\d+$/.test(k) && Number(k) >= startKode).length
      : null

  const forhånd = omnummererPoster(utkast, {
    startKode,
    rekkefølge,
    register,
    brukRegister,
    registerFilter: filter,
  })
  const eksempel = forhånd.event.controls
    .filter((c) => c.kind === 'normal')
    .map((c) => c.code ?? '')
    .filter(Boolean)
    .sort((a, b) => Number(a) - Number(b))
  const visning =
    eksempel.length <= 6
      ? eksempel.join(', ')
      : `${eksempel.slice(0, 4).join(', ')} … ${eksempel.at(-1)}`

  return (
    <Portal>
      {/* Et klikk utenfor lukker ikke: det som er fylt inn her, lagres
          først med knappen, og skulle ikke kunne viskes ut av en bom. */}
      <div className="overlegg">
        <div
          className="dialog"
          role="dialog"
          aria-label="Omnummerer postkoder"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Omnummerer postkoder</h2>
          <p className="hjelp">
            Gir alle {antall} vanlige poster nye koder fra startkoden og oppover.
            Kan angres med ett trykk på Angre.
          </p>

          <div className="felt">
            <label htmlFor="omnummerer-start">Første postkode</label>
            <input
              id="omnummerer-start"
              type="number"
              min={1}
              max={999}
              value={startKode}
              onChange={(e) => setStartKode(Math.max(1, Number(e.target.value) || 1))}
            />
          </div>

          <div className="felt">
            <label htmlFor="omnummerer-orden">Rekkefølge</label>
            <select
              id="omnummerer-orden"
              value={rekkefølge}
              onChange={(e) => setRekkefølge(e.target.value as 'løyper' | 'koder')}
            >
              <option value="løyper">Etter rekkefølge i løypene (ubrukte til slutt)</option>
              <option value="koder">Behold dagens koderekkefølge</option>
            </select>
          </div>

          {register && (
            <div className="felt">
              <label className="løypelegger-kryss">
                <input
                  type="checkbox"
                  checked={brukRegister}
                  onChange={(e) => setBrukRegister(e.target.checked)}
                />
                Hopp over koder klubben ikke har ledige enheter til
              </label>
            </div>
          )}

          {register && brukRegister && valg && harRegistervalg(register) && (
            <>
              {valg.pakker.length > 0 && (
                <div className="felt">
                  <label htmlFor="omnummerer-pakke">Utstyrspakke</label>
                  <select
                    id="omnummerer-pakke"
                    value={filter.pakkeId ?? ''}
                    onChange={(e) =>
                      setFilter((f) => ({ ...f, pakkeId: e.target.value || null }))
                    }
                  >
                    <option value="">Alle pakker</option>
                    {valg.pakker.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sti ?? p.navn}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {valg.typer.length > 1 && (
                <div className="felt">
                  <label htmlFor="omnummerer-type">Posttype</label>
                  <select
                    id="omnummerer-type"
                    value={filter.type ?? ''}
                    onChange={(e) =>
                      setFilter((f) => ({ ...f, type: e.target.value || null }))
                    }
                  >
                    <option value="">Alle typer</option>
                    {valg.typer.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {valg.harSatAv && (
                <div className="felt">
                  <label className="løypelegger-kryss">
                    <input
                      type="checkbox"
                      checked={Boolean(filter.bareSatAv)}
                      onChange={(e) =>
                        setFilter((f) => ({ ...f, bareSatAv: e.target.checked }))
                      }
                    />
                    Bare enheter satt av til dette løpet
                  </label>
                </div>
              )}
              {antallLedigeIUtvalg !== null && (
                <p className="hjelp">
                  {antallLedigeIUtvalg} ledige enheter i valgt utvalg (fra kode {startKode}).
                </p>
              )}
            </>
          )}

          {eksempel.length > 0 && (
            <p className="hjelp">
              Nye koder: <strong>{visning}</strong>
            </p>
          )}

          <div className="knapperad fyll">
            <button onClick={onLukk}>Avbryt</button>
            <button
              className="primar"
              disabled={antall === 0}
              onClick={() => {
                gjør(forhånd)
                onLukk()
              }}
            >
              Omnummerer
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

const BESKRIVELSE_RUTER = [5, 5.5, 6, 6.5, 7]

/**
 * Utskrift av løse postbeskrivelser som vektor-PDF — flere striper pakket side
 * om side på A4 med klippemerker, som i Purple Pen.
 */
export function BeskrivelsesPdfDialog({
  tittel,
  event,
  aktivLøypeId,
  onLukk,
}: {
  tittel: string
  event: EventData
  aktivLøypeId: string | null
  onLukk: () => void
}) {
  const nøkler = useMemo(
    () => [
      ...event.courses.flatMap((l) => {
        if (harGafling(l)) {
          const varianter = alleVarianter(event, l)
          if (varianter.length > 0) {
            return varianter.map((v) => ({
              nøkkel: `${l.id}@${v.kode}`,
              id: l.id as string | null,
              variant: v.kode as string | null,
              navn: `${l.name} ${v.kode}`,
            }))
          }
        }
        return [{ nøkkel: l.id, id: l.id as string | null, variant: null as string | null, navn: l.name }]
      }),
      { nøkkel: '', id: null as string | null, variant: null as string | null, navn: 'Alle poster' },
    ],
    [event],
  )
  const [valgte, setValgte] = useState<Set<string>>(() => {
    if (aktivLøypeId && event.courses.some((c) => c.id === aktivLøypeId)) {
      return new Set(nøkler.filter((k) => k.id === aktivLøypeId).map((k) => k.nøkkel))
    }
    return new Set(
      event.courses.length > 0
        ? nøkler.filter((k) => k.id !== null).map((k) => k.nøkkel)
        : [''],
    )
  })
  const [fyllSide, setFyllSide] = useState(true)
  const [kopierPerLøype, setKopierPerLøype] = useState<Record<string, number>>({})
  const [ruteMm, setRuteMm] = useState(6)
  const [liggende, setLiggende] = useState(false)
  const [modus, setModus] = useState<Beskrivelsesmodus | 'løype'>('løype')
  const [klippemerker, setKlippemerker] = useState(true)
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)

  const valg = useMemo(
    () => ({
      løyper: nøkler
        .filter((k) => valgte.has(k.nøkkel))
        .map((k) => ({
          løypeId: k.id,
          ...(k.variant ? { variant: k.variant } : {}),
          kopier: fyllSide ? ('fyll' as const) : (kopierPerLøype[k.nøkkel] ?? 10),
        })),
      ruteMm,
      papir: liggende ? { bredde: 297, høyde: 210 } : { bredde: 210, høyde: 297 },
      ...(modus !== 'løype' ? { modus } : {}),
      klippemerker,
    }),
    [nøkler, valgte, fyllSide, kopierPerLøype, ruteMm, liggende, modus, klippemerker],
  )

  const plan = useMemo(() => beregnBeskrivelsesSider(event, valg), [event, valg])
  const pakkingPerId = useMemo(
    () =>
      new Map(
        plan.perLøype.map((p) => {
          const match = nøkler.find((k) => k.navn === p.navn)
          return [match?.nøkkel ?? p.løypeId ?? '', p] as const
        }),
      ),
    [plan, nøkler],
  )

  const veksle = (id: string) =>
    setValgte((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const lastNed = async () => {
    setJobber(true)
    setFeil(null)
    try {
      const { pdf } = await beskrivelsesPdf(event, valg)
      const filnavn = `${fileNameSafe(tittel || event.title)} postbeskrivelser.pdf`
      lastNedFil(new Blob([pdf.buffer as ArrayBuffer], { type: 'application/pdf' }), filnavn)
      onLukk()
    } catch (err) {
      setFeil(err instanceof Error ? err.message : String(err))
      setJobber(false)
    }
  }

  return (
    <Portal>
      <div className="overlegg" onClick={jobber ? undefined : onLukk}>
        <div
          className="dialog"
          role="dialog"
          aria-label="Løse postbeskrivelser som PDF"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Løse postbeskrivelser (PDF)</h2>
          <p className="hjelp">
            Pakker flere striper side om side på A4 med vektor-symboler og klippemerker — klar til
            utskrift og kutting før start.
          </p>

          <fieldset className="løypevalg">
            <legend>Løyper</legend>
            <div className="knapperad">
              <button
                type="button"
                onClick={() =>
                  setValgte(new Set(nøkler.filter((k) => k.id !== null).map((k) => k.nøkkel)))
                }
              >
                Alle løyper
              </button>
              <button type="button" onClick={() => setValgte(new Set())}>
                Ingen
              </button>
            </div>
            <div className="løypevalg-liste">
              {nøkler.map((k) => {
                const nøkkel = k.nøkkel
                const på = valgte.has(nøkkel)
                const pakk = pakkingPerId.get(nøkkel)
                return (
                  <div key={nøkkel} className="beskrivelsespdf-rad">
                    <label className="løypelegger-kryss">
                      <input type="checkbox" checked={på} onChange={() => veksle(nøkkel)} />
                      <span>
                        {k.navn}
                        {på && pakk && (
                          <small>
                            {' '}
                            ({pakk.kopier} stk · {pakk.perSide}/side
                            {pakk.spalter > 1 ? ` · ${pakk.spalter} spalter` : ''})
                          </small>
                        )}
                      </span>
                    </label>
                    {på && !fyllSide && (
                      <input
                        type="number"
                        min={1}
                        max={500}
                        aria-label={`Antall kopier for ${k.navn}`}
                        value={kopierPerLøype[nøkkel] ?? 10}
                        onChange={(e) =>
                          setKopierPerLøype((prev) => ({
                            ...prev,
                            [nøkkel]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </fieldset>

          <div className="felt">
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={fyllSide}
                onChange={(e) => setFyllSide(e.target.checked)}
              />
              Fyll én hel A4-side per løype
            </label>
          </div>

          <div className="løypelegger-tall">
            <div className="felt">
              <label htmlFor="bpdf-rute">Rutestørrelse</label>
              <select
                id="bpdf-rute"
                value={ruteMm}
                onChange={(e) => setRuteMm(Number(e.target.value))}
              >
                {BESKRIVELSE_RUTER.map((mm) => (
                  <option key={mm} value={mm}>
                    {mm.toLocaleString('nb')} mm
                  </option>
                ))}
              </select>
            </div>
            <div className="felt">
              <label htmlFor="bpdf-ark">Arkretning</label>
              <select
                id="bpdf-ark"
                value={liggende ? 'liggende' : 'stående'}
                onChange={(e) => setLiggende(e.target.value === 'liggende')}
              >
                <option value="stående">A4 stående</option>
                <option value="liggende">A4 liggende</option>
              </select>
            </div>
          </div>

          <div className="felt">
            <label htmlFor="bpdf-modus">Visning</label>
            <select
              id="bpdf-modus"
              value={modus}
              onChange={(e) => setModus(e.target.value as Beskrivelsesmodus | 'løype')}
            >
              <option value="løype">Følg hver løypes innstilling</option>
              <option value="symboler">IOF-symboler</option>
              <option value="tekst">Tekst på norsk</option>
              <option value="begge">Symboler og tekst</option>
            </select>
          </div>

          <div className="felt">
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={klippemerker}
                onChange={(e) => setKlippemerker(e.target.checked)}
              />
              Tegn klippemerker i margen
            </label>
          </div>

          {plan.siderTotalt > 0 && (
            <p className="hjelp">
              Blir{' '}
              <strong>
                {plan.siderTotalt} {plan.siderTotalt === 1 ? 'side' : 'sider'}
              </strong>{' '}
              ({plan.striperTotalt} striper i alt).
            </p>
          )}
          {feil && <p className="feil">{feil}</p>}

          <div className="knapperad fyll">
            <button onClick={onLukk} disabled={jobber}>
              Avbryt
            </button>
            <button
              className="primar"
              disabled={jobber || plan.siderTotalt === 0}
              onClick={() => void lastNed()}
            >
              {jobber ? 'Lager PDF …' : 'Last ned PDF'}
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

/**
 * Stafettoppsett for en løype med gafling: antall lag, etapper, første
 * startnummer, eventuell låsing av grein til bestemt etappe, og forhåndsvisning
 * av lagfordelingen.
 */
export function StafettDialog({
  løype,
  utkast,
  plan,
  gjør,
  onLukk,
}: {
  løype: Course
  utkast: Løypeutkast
  plan?: Klasseplan | null
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const planDeltakere = useMemo(() => {
    if (!plan?.courses.length) return null
    const navn = løype.name.trim().toLowerCase()
    const treff =
      plan.courses.find((c) => c.name.trim().toLowerCase() === navn) ??
      plan.courses.find((c) =>
        (løype.klasser ?? []).some((k) =>
          c.classes.some((pk) => pk.trim().toLowerCase() === k.trim().toLowerCase()),
        ),
      )
    return treff?.deltakere ?? null
  }, [plan, løype])
  const varianter = useMemo(() => alleVarianter(utkast.event, løype), [utkast.event, løype])
  const bokstaver = useMemo(
    () => [...new Set(greinBokstaver(løype).values())].sort(),
    [løype],
  )
  const [førsteLag, setFørsteLag] = useState(løype.stafett?.førsteLag ?? 1)
  const [lag, setLag] = useState(løype.stafett?.lag ?? 10)
  const [etapper, setEtapper] = useState(løype.stafett?.etapper ?? 3)
  const [etappeGreiner, setEtappeGreiner] = useState<Record<string, number>>(
    () => løype.stafett?.etappeGreiner ?? {},
  )
  const [skjulPåKart, setSkjulPåKart] = useState(Boolean(løype.skjulVarianterPåKart))

  const forslag: StafettOppsett = {
    førsteLag: Math.max(1, førsteLag),
    lag: Math.max(0, lag),
    etapper: Math.max(1, etapper),
    ...(Object.keys(etappeGreiner).length > 0 ? { etappeGreiner } : {}),
  }
  const fordeling = useMemo(
    () => stafettFordeling(varianter, forslag),
    [varianter, førsteLag, lag, etapper, etappeGreiner],
  )

  const lagre = () => {
    let u = settStafett(utkast, løype.id, forslag.lag > 0 ? forslag : undefined)
    u = settSkjulVarianterPåKart(u, løype.id, skjulPåKart)
    gjør(u)
    onLukk()
  }

  return (
    <Portal>
      {/* Et klikk utenfor lukker ikke: det som er fylt inn her, lagres
          først med knappen, og skulle ikke kunne viskes ut av en bom. */}
      <div className="overlegg">
        <div
          className="dialog"
          role="dialog"
          aria-label={`Stafett og varianter for ${løype.name}`}
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Stafett · {løype.name}</h2>
          <p className="hjelp">
            Løypa har <strong>{varianter.length}</strong> varianter (
            {varianter.map((v) => v.kode).join(', ')}). Fordelingen lagres i `.ppen` og brukes
            både i PDF-utskrift og IOF XML 3.0.
          </p>

          {planDeltakere != null && planDeltakere > 0 && (
            <p className="hjelp">
              arrangørsystemet har <strong>{planDeltakere}</strong> påmeldte/estimerte på denne løypa.{' '}
              <button
                type="button"
                className="liten"
                onClick={() => setLag(Math.min(500, planDeltakere))}
              >
                Bruk {planDeltakere} lag
              </button>
            </p>
          )}

          <div className="løypelegger-tall">
            <div className="felt">
              <label htmlFor="stafett-lag">Antall lag</label>
              <input
                id="stafett-lag"
                type="number"
                min={0}
                max={500}
                value={lag}
                onChange={(e) => setLag(Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="felt">
              <label htmlFor="stafett-etapper">Etapper per lag</label>
              <input
                id="stafett-etapper"
                type="number"
                min={1}
                max={25}
                value={etapper}
                onChange={(e) => setEtapper(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
            <div className="felt">
              <label htmlFor="stafett-startnr">Første startnr</label>
              <input
                id="stafett-startnr"
                type="number"
                min={1}
                max={9999}
                value={førsteLag}
                onChange={(e) => setFørsteLag(Math.max(1, Number(e.target.value) || 1))}
              />
            </div>
          </div>

          {bokstaver.length > 0 && etapper > 1 && (
            <fieldset className="løypevalg">
              <legend>Lås greiner til bestemte etapper (valgfritt)</legend>
              <div className="løypelegger-tall">
                {bokstaver.map((b) => (
                  <div key={b} className="felt">
                    <label htmlFor={`grein-${b}`}>Grein {b}</label>
                    <select
                      id={`grein-${b}`}
                      value={etappeGreiner[b] ?? ''}
                      onChange={(e) => {
                        const v = Number(e.target.value)
                        setEtappeGreiner((prev) => {
                          const neste = { ...prev }
                          if (v >= 1) neste[b] = v
                          else delete neste[b]
                          return neste
                        })
                      }}
                    >
                      <option value="">Alle etapper</option>
                      {Array.from({ length: etapper }, (_, i) => i + 1).map((e) => (
                        <option key={e} value={e}>
                          Bare etappe {e}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </fieldset>
          )}

          <div className="felt">
            <label className="løypelegger-kryss">
              <input
                type="checkbox"
                checked={skjulPåKart}
                onChange={(e) => setSkjulPåKart(e.target.checked)}
              />
              Skjul variantkode på trykt kart (`hide-variations-on-map`)
            </label>
          </div>

          {fordeling.length > 0 && (
            <div className="felt">
              <label>Forhåndsvisning av lagfordeling (første {Math.min(8, fordeling.length)} lag)</label>
              <table className="iof-ark" style={{ fontSize: '0.85em' }}>
                <thead>
                  <tr>
                    <th>Lag</th>
                    {Array.from({ length: etapper }, (_, i) => (
                      <th key={i}>Et. {i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fordeling.slice(0, 8).map((l) => (
                    <tr key={l.lagNr}>
                      <td>#{l.lagNr}</td>
                      {l.etapper.map((e) => (
                        <td key={e.etappe}>{e.variantKode}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="knapperad fyll">
            <button onClick={onLukk}>Avbryt</button>
            <button className="primar" onClick={lagre}>
              Lagre stafettoppsett
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}

/**
 * Klassene som går hver løype, og klasseplanen fra arrangørsystemet.
 *
 * Uten plan er det bare lista: hver løype med klassene sine, skrevet inn
 * her. Med plan — arrangementet er koblet til arrangørsystemet, og klassene er
 * fordelt der — står den over: løypene som skal lages, klassene i hver, og
 * om løypefila har dem. Det som mangler, lages med ett trykk, og en løype med
 * andre klasser enn planen kan få planens.
 *
 * Hvert grep går rett inn i utkastet og kan angres, som i løypeskjemaet.
 */
export function KlasserDialog({
  utkast,
  plan,
  gjør,
  onVelgLøype,
  onNivåer,
  onLukk,
}: {
  utkast: Løypeutkast
  plan?: Klasseplan | null
  gjør: (u: Løypeutkast) => void
  onVelgLøype: (id: string) => void
  /** Åpner «Løypenivåer», guiden til N1–A. */
  onNivåer?: () => void
  onLukk: () => void
}) {
  const arrangørsystem = useArrangørsystem()
  const løyper = utkast.event.courses
  const oversikt = useMemo(
    () => (plan && plan.courses.length > 0 ? planMotLøypene(plan, løyper) : null),
    [plan, løyper],
  )
  const mangler = oversikt?.rader.filter((r) => r.status === 'mangler') ?? []
  const utenforPlanen = new Set(oversikt?.utenforPlanen ?? [])

  const lagMangler = () => {
    let u = utkast
    for (const r of mangler) u = nyLøypeFraPlan(u, r.plan.name, r.plan.classes).utkast
    gjør(u)
  }

  return (
    <Portal>
      <div className="overlegg" onClick={onLukk}>
        <div
          className="dialog klasserdialog"
          role="dialog"
          aria-label="Klasser og løyper"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Klasser og løyper</h2>
          {onNivåer && (
            <p className="hjelp">
              Hvilke klasser passer på N-, C-, B- og A-nivå?{' '}
              <button type="button" className="lenkeknapp" onClick={onNivåer}>
                Løypenivåer
              </button>
            </p>
          )}

          {oversikt ? (
            <>
              <h3>Klasseplanen fra arrangørsystemet</h3>
              <p className="hjelp">
                Løypene arrangøren har bestemt, og klassene som går dem. Bruk de
                samme navnene og klassene i løypefila. {PLAN_ENDRES}
              </p>
              <div className="tabellrom">
                <table className="rapport-tabell">
                  <thead>
                    <tr>
                      <th>Løype</th>
                      <th>Klasser</th>
                      <th className="rapport-tall">Deltakere</th>
                      <th>I løypefila</th>
                    </tr>
                  </thead>
                  <tbody>
                    {oversikt.rader.map((r) => {
                      const fil = r.fil !== null ? løyper[r.fil]! : null
                      return (
                        <tr key={r.plan.name} className={`planrad ${r.status}`}>
                          <th scope="row">
                            {r.plan.name}
                            {r.plan.level ? <span className="hjelp"> · {r.plan.level}</span> : null}
                          </th>
                          <td>{r.plan.classes.join(', ') || '—'}</td>
                          <td className="rapport-tall">{r.plan.deltakere ?? ''}</td>
                          <td>
                            {r.status === 'mangler' ? (
                              <button
                                type="button"
                                className="liten"
                                onClick={() => {
                                  const ny = nyLøypeFraPlan(utkast, r.plan.name, r.plan.classes)
                                  gjør(ny.utkast)
                                }}
                              >
                                Lag løypa
                              </button>
                            ) : r.status === 'stemmer' ? (
                              <span>
                                <span aria-hidden="true">✓ </span>
                                {fil!.name}
                              </span>
                            ) : (
                              <span>
                                {fil!.name}: {klasserILøype(fil!).join(', ') || 'ingen klasser'}{' '}
                                <button
                                  type="button"
                                  className="liten"
                                  onClick={() => gjør(settKlasser(utkast, fil!.id, r.plan.classes))}
                                >
                                  Bruk planens klasser
                                </button>
                              </span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {oversikt.ufordelte.length > 0 && (
                <p className="hjelp">
                  Ikke i noen løype ennå: <strong>{oversikt.ufordelte.join(', ')}</strong>
                </p>
              )}
              {mangler.length > 1 && (
                <div className="knapperad">
                  <button onClick={lagMangler}>Lag de {mangler.length} løypene som mangler</button>
                </div>
              )}
              <h3>Løypene i fila</h3>
            </>
          ) : (
            <p className="hjelp">
              Skriv klassene som går hver løype, skilt med komma. De står i
              undertittelen i Purple Pen-fila, på beskrivelsen og i IOF XML.
              {arrangørsystem &&
                ' Kobles arrangementet til arrangørsystemet, vises klasseplanen derfra her, så du ser hvilke løyper og klasser du skal ha.'}
            </p>
          )}

          {løyper.length === 0 ? (
            <p className="hjelp">Ingen løyper ennå.</p>
          ) : (
            <div className="klasseliste">
              {løyper.map((l, i) => {
                const verdi = klasserILøype(l).join(', ')
                return (
                  <div key={l.id} className="felt">
                    <div className="klasseliste-navn">
                      <button
                        type="button"
                        className="lenkeknapp"
                        title="Gå til løypa"
                        onClick={() => {
                          onVelgLøype(l.id)
                          onLukk()
                        }}
                      >
                        {l.name}
                      </button>
                      {utenforPlanen.has(i) && <span className="hjelp"> · ikke i planen</span>}
                    </div>
                    <input
                      aria-label={`Klasser i ${l.name}`}
                      key={verdi}
                      type="text"
                      autoComplete="off"
                      placeholder="H 17-20, D 21"
                      defaultValue={verdi}
                      onBlur={(e) => {
                        const ny = delKlasser(e.target.value)
                        if (ny.join(', ') !== verdi) gjør(settKlasser(utkast, l.id, ny))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                    />
                  </div>
                )
              })}
            </div>
          )}

          <div className="knapperad fyll">
            <button className="primar" onClick={onLukk}>
              Ferdig
            </button>
          </div>
        </div>
      </div>
    </Portal>
  )
}
