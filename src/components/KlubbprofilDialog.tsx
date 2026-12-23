import { useEffect, useRef, useState } from 'react'
import { harÅrfelt } from '../lib/godkjenningsmerke'
import { normmål, postringYtreMm } from '../lib/kartnorm'
import {
  type Klubbprofil,
  type Klubbprofilsvar,
  MAKS_GODKJENNINGSMERKER,
  type Klubbutskrift,
  MAKS_KLUBBUTSKRIFTER,
  settKlubbprofil,
} from '../lib/klubbprofil'
import { dataUrl, lesBilde } from '../lib/logobank'
import { hentKlubbprofil, lagreKlubbprofil, type ServerConfig, slettKlubbprofil } from '../lib/server'
import {
  foreslåttKlubbutskrift,
  gruppestrek,
  klubbutskriftDetaljer,
  medGruppestrek,
} from '../lib/trykk/klubbutskrift'
import { STREKGRUPPER } from '../lib/trykk/strektynning'
import { LILLA, STREKFORSTØRRELSER, strekTekst } from '../lib/trykk/trykktekster'
import { Dialog } from './Dialog'
import { Løypefargevalg } from './Loypefargevalg'

export interface KlubbprofilDialogProps {
  config: ServerConfig
  onClose: () => void
}

/** Skogskart tegnes for 1:15 000, og målene i skjemaet gjelder der. */
const MÅLESTOKK = 15000
const STANDARDFARGER = ['#a626b5', '#333333']

const TOM: Klubbprofil = {
  kortnavn: '',
  navn: null,
  farger: [],
  merke: null,
  nordpil: null,
  logoer: [],
  godkjenningsmerker: [],
  utskrift: [],
}

/**
 * Klubbprofilen satt i appen, av en administrator (eller hvem som helst med
 * det felles passordet): navnet, fargene og bildene arkmalene bygges av, og
 * utskriftsinnstillingene oppsettveiviseren tilbyr for en trening eller et
 * nærløp. Lagres på serveren (`PUT /api/klubbprofil`) og går foran profilen
 * verten har lagt i mappa, som kan tas i bruk igjen.
 */
export function KlubbprofilDialog({ config, onClose }: KlubbprofilDialogProps) {
  const [svar, setSvar] = useState<Klubbprofilsvar | null>(null)
  const [p, setP] = useState<Klubbprofil>(TOM)
  const [åpen, setÅpen] = useState<number | null>(null)
  const [endret, setEndret] = useState(false)
  const [jobber, setJobber] = useState(false)
  const [feil, setFeil] = useState<string | null>(null)
  const [melding, setMelding] = useState<string | null>(null)

  const taInn = (s: Klubbprofilsvar) => {
    setSvar(s)
    setP(s.profil ?? TOM)
    setEndret(false)
  }
  useEffect(() => {
    let aktiv = true
    void hentKlubbprofil(config).then((s) => {
      if (!aktiv) return
      if (s) taInn(s)
      else setFeil('Fikk ikke hentet klubbprofilen. Sjekk nettet, og åpne på nytt.')
    })
    return () => {
      aktiv = false
    }
  }, [config])

  const endre = (felt: Partial<Klubbprofil>) => {
    setP((før) => ({ ...før, ...felt }))
    setEndret(true)
    setMelding(null)
  }
  const endreUtskrift = (nr: number, ny: Klubbutskrift) =>
    endre({
      utskrift: p.utskrift.map((u, i) => (i === nr ? ny : ny.standard ? { ...u, standard: false } : u)),
    })

  const påServeren = async (jobb: () => Promise<Klubbprofilsvar>, ok: string) => {
    setJobber(true)
    setFeil(null)
    setMelding(null)
    try {
      const s = await jobb()
      taInn(s)
      settKlubbprofil(s.profil)
      setMelding(ok)
    } catch (e) {
      setFeil(e instanceof Error ? e.message : String(e))
    } finally {
      setJobber(false)
    }
  }

  const navn = p.utskrift.map((u) => u.navn.trim())
  const mangler = !p.kortnavn.trim()
    ? 'Skriv inn et kortnavn.'
    : navn.some((n) => !n) || new Set(navn).size !== navn.length
      ? 'Utskriftsinnstillingene må ha hvert sitt navn.'
      : p.godkjenningsmerker.some((m) => !m.navn.trim())
        ? 'Skriv inn hvilken krets godkjenningsmerket er fra.'
        : null

  const lukk = () => {
    if (endret && !window.confirm('Lukke uten å lagre endringene i klubbprofilen?')) return
    onClose()
  }

  return (
    <Dialog label="Klubbprofil" className="klubbprofil-dialog" onClose={lukk} lukkPåBakgrunn={false}>
      <h2>Klubbprofil</h2>
      <p className="hjelp">
        Gjelder alle som bruker tjenesten. Arkmalene med ramme får navnet, fargene og bildene, og
        utskriftsinnstillingene tilbys når noen lager en trening eller et nærløp. Arrangementer som
        finnes fra før, endres ikke.
      </p>

      {!svar && !feil && <p className="hjelp">Henter …</p>}

      {svar && (
        <fieldset className="klubbprofil-skjema" disabled={jobber || !svar.kanStyre}>
          <h3>Klubben</h3>
          <div className="felt">
            <label htmlFor="klubb-kortnavn">Kortnavn, foran arkmalene</label>
            <input
              id="klubb-kortnavn"
              type="text"
              maxLength={30}
              value={p.kortnavn}
              onChange={(e) => endre({ kortnavn: e.target.value })}
            />
          </div>
          <div className="felt">
            <label htmlFor="klubb-navn">Hele navnet</label>
            <input
              id="klubb-navn"
              type="text"
              maxLength={120}
              value={p.navn ?? ''}
              onChange={(e) => endre({ navn: e.target.value || null })}
            />
          </div>
          <div className="felt">
            <span className="klubbprofil-etikett">Farger i ramma</span>
            <div className="klubbprofil-farger">
              {p.farger.map((f, i) => (
                <input
                  key={i}
                  type="color"
                  aria-label={`Farge ${i + 1}`}
                  value={f}
                  onChange={(e) => endre({ farger: p.farger.map((x, j) => (j === i ? e.target.value : x)) })}
                />
              ))}
              {p.farger.length < 2 && (
                <button
                  type="button"
                  className="liten"
                  onClick={() => endre({ farger: [...p.farger, STANDARDFARGER[p.farger.length]!] })}
                >
                  Legg til farge
                </button>
              )}
              {p.farger.length > 0 && (
                <button type="button" className="liten" onClick={() => endre({ farger: p.farger.slice(0, -1) })}>
                  Ta bort farge
                </button>
              )}
            </div>
          </div>
          <Bildefelt navn="Klubbmerke" bilde={p.merke} onEndre={(merke) => endre({ merke })} onFeil={setFeil} />
          <Bildefelt navn="Nordpil" bilde={p.nordpil} onEndre={(nordpil) => endre({ nordpil })} onFeil={setFeil} />
          {p.logoer.map((l, i) => (
            <Bildefelt
              key={i}
              navn={l.navn}
              bilde={l}
              onEndre={(b) => endre({ logoer: p.logoer.flatMap((x, j) => (j === i ? (b ? [{ ...b, navn: l.navn }] : []) : [x])) })}
              onFeil={setFeil}
            />
          ))}
          <p className="hjelp">Sponsorer og andre logoer legges i «Klubbens logoer» i logobanken i Utskrift.</p>

          <h3>Godkjenningsmerker</h3>
          <p className="hjelp">
            Stempelet til kretsen, som legges på arket når kartet er merket som godkjent. Bruk en SVG med{' '}
            {'«{år}»'} i teksten der året skal stå, for eksempel {'«o-krets {år}»'}.
          </p>
          {p.godkjenningsmerker.map((m, i) => (
            <div key={i} className="felt klubbprofil-bilde">
              <img src={dataUrl(m)} alt="" />
              <input
                type="text"
                aria-label={`Krets, merke ${i + 1}`}
                placeholder="f.eks. Heimby o-krets"
                maxLength={120}
                value={m.navn}
                onChange={(e) =>
                  endre({ godkjenningsmerker: p.godkjenningsmerker.map((x, j) => (j === i ? { ...x, navn: e.target.value } : x)) })
                }
              />
              <button
                type="button"
                className="liten"
                aria-label={`Ta bort merket: ${m.navn || i + 1}`}
                onClick={() => endre({ godkjenningsmerker: p.godkjenningsmerker.filter((_, j) => j !== i) })}
              >
                Ta bort
              </button>
              {!harÅrfelt(m.data) && <small>Uten {'«{år}»'}: året kommer ikke på merket.</small>}
            </div>
          ))}
          {p.godkjenningsmerker.length < MAKS_GODKJENNINGSMERKER && (
            <Bildefelt
              navn="Nytt merke"
              bilde={null}
              accept=".svg,image/svg+xml"
              onEndre={(b) => {
                if (!b) return
                if (b.format !== 'svg') setFeil('Godkjenningsmerket må være en SVG.')
                else {
                  const navn = b.navn.replace(/\.svg$/i, '')
                  endre({ godkjenningsmerker: [...p.godkjenningsmerker, { ...b, format: 'svg', navn }] })
                }
              }}
              onFeil={setFeil}
            />
          )}

          <h3>Utskriftsinnstillinger</h3>
          <p className="hjelp">
            Til trening og nærløp, i stedet for normen. De som er forhåndsvalgt, brukes når ingen
            velger noe annet i oppsettveiviseren.
          </p>
          {p.utskrift.map((u, i) => (
            <section key={i} className="klubbprofil-utskrift">
              <div className="klubbprofil-utskrift-hode">
                <button type="button" className="lenkeknapp" aria-expanded={åpen === i} onClick={() => setÅpen(åpen === i ? null : i)}>
                  {u.navn || 'Uten navn'}
                </button>
                {u.standard && <small>Forhåndsvalgt</small>}
                <button
                  type="button"
                  className="liten fare"
                  aria-label={`Ta bort ${u.navn}`}
                  onClick={() => {
                    endre({ utskrift: p.utskrift.filter((_, j) => j !== i) })
                    setÅpen(null)
                  }}
                >
                  Ta bort
                </button>
              </div>
              {åpen === i && <Utskriftsskjema verdi={u} onEndre={(ny) => endreUtskrift(i, ny)} />}
            </section>
          ))}
          {p.utskrift.length < MAKS_KLUBBUTSKRIFTER && (
            <div className="knapperad">
              <button
                type="button"
                onClick={() => {
                  let n = 'Trening'
                  for (let i = 2; navn.includes(n); i++) n = `Trening ${i}`
                  endre({ utskrift: [...p.utskrift, foreslåttKlubbutskrift(n, p.utskrift.length === 0)] })
                  setÅpen(p.utskrift.length)
                }}
              >
                Nye utskriftsinnstillinger
              </button>
            </div>
          )}
          {svar.kilde === 'app' && svar.harMappe && (
            <div className="knapperad">
              <button
                type="button"
                className="liten fare"
                onClick={() => {
                  if (window.confirm('Ta bort klubbprofilen som er lagret i appen, og bruke den som ligger på serveren?')) {
                    void påServeren(() => slettKlubbprofil(config), 'Profilen fra serveren gjelder igjen.')
                  }
                }}
              >
                Tilbake til profilen på serveren …
              </button>
            </div>
          )}
        </fieldset>
      )}

      {feil && <p className="feil">{feil}</p>}
      {melding && (
        <p className="hjelp" role="status">
          {melding}
        </p>
      )}
      {endret && mangler && <p className="hjelp">{mangler}</p>}
      <div className="knapperad fyll">
        <button onClick={lukk}>{endret ? 'Avbryt' : 'Lukk'}</button>
        {svar?.kanStyre && (
          <button
            className="primar"
            disabled={jobber || !endret || mangler !== null}
            onClick={() => void påServeren(() => lagreKlubbprofil(config, p), 'Klubbprofilen er lagret for alle.')}
          >
            Lagre for klubben
          </button>
        )}
      </div>
    </Dialog>
  )
}

function Bildefelt({
  navn,
  bilde,
  onEndre,
  onFeil,
  accept = 'image/*',
}: {
  navn: string
  bilde: Klubbprofil['merke']
  accept?: string
  onEndre: (b: Klubbprofil['merke']) => void
  onFeil: (tekst: string | null) => void
}) {
  const velger = useRef<HTMLInputElement>(null)
  return (
    <div className="felt klubbprofil-bilde">
      <span className="klubbprofil-etikett">{navn}</span>
      {bilde && <img src={dataUrl(bilde)} alt={navn} />}
      <button type="button" className="liten" aria-label={`Velg bilde: ${navn}`} onClick={() => velger.current?.click()}>
        {bilde ? 'Bytt …' : 'Velg bilde …'}
      </button>
      {bilde && (
        <button type="button" className="liten" aria-label={`Ta bort bildet: ${navn}`} onClick={() => onEndre(null)}>
          Ta bort
        </button>
      )}
      <input
        ref={velger}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const fil = e.target.files?.[0]
          e.target.value = ''
          if (!fil) return
          onFeil(null)
          lesBilde(fil)
            .then((b) => onEndre({ navn: b.navn, format: b.format as 'svg' | 'png' | 'jpeg', data: b.data, forhold: b.forhold }))
            .catch((err) => onFeil(err instanceof Error ? err.message : String(err)))
        }}
      />
    </div>
  )
}

/** Et tall som tas inn når feltet forlates, så det kan skrives i fred. */
function Tallfelt({
  id,
  navn,
  verdi,
  min,
  maks,
  plassholder,
  onEndre,
}: {
  id: string
  navn: string
  verdi: number | undefined
  min: number
  maks: number
  plassholder?: string
  onEndre: (v: number | undefined) => void
}) {
  const vist = verdi === undefined ? '' : String(+verdi.toFixed(2))
  return (
    <div className="felt">
      <label htmlFor={id}>{navn}</label>
      <input
        id={id}
        key={vist}
        type="number"
        min={min}
        max={maks}
        step={0.05}
        placeholder={plassholder}
        defaultValue={vist}
        onBlur={(e) => {
          if (e.target.value === vist) return
          const v = Number(e.target.value)
          if (e.target.value === '') onEndre(undefined)
          else if (Number.isFinite(v)) onEndre(Math.min(maks, Math.max(min, v)))
        }}
      />
    </div>
  )
}

function Utskriftsskjema({ verdi: u, onEndre }: { verdi: Klubbutskrift; onEndre: (u: Klubbutskrift) => void }) {
  const norm = normmål({ kartmålestokk: MÅLESTOKK })
  const mål = [
    ['ring', 'Postring, ytre diameter (mm)', postringYtreMm(norm)],
    ['strek', 'Strekbredde (mm)', norm.strek],
    ['nummer', 'Høyde på postnumrene (mm)', norm.nummer],
  ] as const
  const lilla = LILLA.find((l) => l.verdi === u.lilla)
  /** Et valgfritt felt satt, eller tatt bort når det er tomt. */
  const sett = <F extends 'størrelser' | 'strekluft' | 'nummeromriss' | 'lilla' | 'løypefarge'>(
    felt: F,
    v: Klubbutskrift[F] | undefined,
  ) => {
    const { [felt]: _, ...uten } = u
    onEndre((v === undefined ? uten : { ...uten, [felt]: v }) as Klubbutskrift)
  }
  return (
    <div className="klubbprofil-utskrift-skjema">
      <div className="felt">
        <label htmlFor="ku-navn">Navn</label>
        <input id="ku-navn" type="text" maxLength={60} value={u.navn} onChange={(e) => onEndre({ ...u, navn: e.target.value })} />
      </div>
      <div className="felt">
        <label htmlFor="ku-beskrivelse">Beskrivelse i veiviseren (valgfri)</label>
        <input
          id="ku-beskrivelse"
          type="text"
          maxLength={300}
          value={u.beskrivelse ?? ''}
          onChange={(e) => onEndre({ ...u, beskrivelse: e.target.value || null })}
        />
      </div>
      <label className="avkryss">
        <input type="checkbox" checked={u.standard} onChange={(e) => onEndre({ ...u, standard: e.target.checked })} />
        <span>Forhåndsvalgt for trening og nærløp</span>
      </label>

      <h4>Løypetrykket</h4>
      <div className="felt">
        <label htmlFor="ku-lilla">Mot kartet</label>
        <select
          id="ku-lilla"
          value={u.lilla ?? ''}
          onChange={(e) => sett('lilla', (e.target.value || undefined) as Klubbutskrift['lilla'])}
        >
          <option value="">Som i løypefila</option>
          {LILLA.map((l) => (
            <option key={l.verdi} value={l.verdi}>
              {l.navn}
            </option>
          ))}
        </select>
        {lilla && <p className="hjelp">{lilla.hjelp}</p>}
      </div>
      <Løypefargevalg farge={u.løypefarge} onEndre={(f) => sett('løypefarge', f)} />
      <div className="felt">
        <label htmlFor="ku-modus">Størrelse på ringer, streker og nummer</label>
        <select id="ku-modus" value={u.modus} onChange={(e) => onEndre({ ...u, modus: e.target.value as Klubbutskrift['modus'] })}>
          <option value="forstørret">Forstørret fra 1:15 000, som normen</option>
          <option value="utskrift">Like store på papiret i alle målestokker</option>
          <option value="kart">Forstørret fra kartets egen målestokk</option>
        </select>
      </div>
      <div className="klubbprofil-tall">
        {mål.map(([felt, navn, grunn]) => (
          <Tallfelt
            key={felt}
            id={`ku-${felt}`}
            navn={navn}
            verdi={grunn * (u.størrelser?.[felt] ?? 1)}
            min={grunn * 0.3}
            maks={grunn * 3}
            onEndre={(v) => {
              const ny = { ring: 1, strek: 1, nummer: 1, ...u.størrelser, [felt]: v === undefined ? 1 : v / grunn }
              const normens = Object.values(ny).every((x) => Math.abs(x - 1) < 1e-3)
              sett('størrelser', normens ? undefined : ny)
            }}
          />
        ))}
        <Tallfelt
          id="ku-luft"
          navn="Luft ved ringen (mm)"
          verdi={u.strekluft}
          min={0}
          maks={2}
          plassholder="som ellers"
          onEndre={(v) => sett('strekluft', v)}
        />
        <Tallfelt
          id="ku-omriss"
          navn="Hvitt omriss på numrene (mm)"
          verdi={u.nummeromriss}
          min={0}
          maks={1}
          plassholder="ingen"
          onEndre={(v) => sett('nummeromriss', v)}
        />
      </div>
      <p className="hjelp">Målene gjelder ved 1:15 000. Et tomt felt gir normens størrelse.</p>

      <h4>Strekene i kartet</h4>
      {STREKGRUPPER.map((g) => {
        const v = gruppestrek(u, g.gruppe)
        const valg = v !== null && !STREKFORSTØRRELSER.includes(v) ? [...STREKFORSTØRRELSER, v].sort((a, b) => b - a) : STREKFORSTØRRELSER
        return (
          <div className="felt" key={g.gruppe}>
            <label htmlFor={`ku-strek-${g.gruppe}`}>{g.navn}</label>
            <select
              id={`ku-strek-${g.gruppe}`}
              value={v ?? ''}
              onChange={(e) => onEndre(medGruppestrek(u, g.gruppe, e.target.value ? Number(e.target.value) : null))}
            >
              <option value="">Forstørres med kartet</option>
              {valg.map((s) => (
                <option key={s} value={s}>
                  Høyst {strekTekst(s, MÅLESTOKK)}
                </option>
              ))}
            </select>
          </div>
        )
      })}
      <label className="avkryss">
        <input type="checkbox" checked={u.isom2030Norge} onChange={(e) => onEndre({ ...u, isom2030Norge: e.target.checked })} />
        <span>Stup, skrenter, kurver og myr etter Norges forslag til ISOM 2030</span>
      </label>

      <h4>Dette gjør innstillingene</h4>
      <ul className="hjelp">
        {klubbutskriftDetaljer(u, MÅLESTOKK).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </div>
  )
}
