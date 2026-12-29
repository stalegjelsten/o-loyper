import { Square, SquareCheck, Undo2, X } from 'lucide-react'
import { useId, useState } from 'react'
import type { Masseendring } from '../lib/masseendring'
import type { OversiktRad } from '../lib/postoversikt'
import { STATE_LABEL, oppgaveTekst } from '../lib/status'
import { harTagg, rensTagg, taggNøkkel } from '../lib/tagger'
import type { ControlState } from '../lib/types'

/** Det man kan gjøre med postene som er huket av. */
export type Utvalgsfane = 'status' | 'tagger' | 'oppgave' | 'utstyr' | 'notat'

const FANER: { id: Utvalgsfane; navn: string }[] = [
  { id: 'status', navn: 'Status' },
  { id: 'tagger', navn: 'Tagger' },
  { id: 'oppgave', navn: 'Gi til noen' },
  { id: 'utstyr', navn: 'Utstyr' },
  { id: 'notat', navn: 'Notat' },
]

/** Antallet stemplingsenheter som står framme som knapper. Flere settes på posten. */
const ENHETSVALG = [0, 1, 2, 3, 4]

/**
 * Arbeidet med postene som er huket av, nederst i postoversikten.
 *
 * Står under tabellen, ikke over: den dukker opp idet den første posten hukes
 * av, og over tabellen ville den skjøvet radene unna fingeren.
 *
 * Hvert valg gjelder med en gang, og utvalget står etterpå, for det er gjerne
 * flere ting som skal sies om de samme postene: de trenger bukk, og Jens tar
 * dem. Det som gjør det trygt, er at siste endring kan angres.
 */
export function Utvalgspanel({
  valgte,
  utenfor,
  steg,
  medEnheter,
  kjenteTagger,
  gjøremål,
  kjenteNavn,
  fane,
  onFane,
  kommetLenger,
  onEndre,
  onNotat,
  onNullstill,
}: {
  valgte: OversiktRad[]
  /** Hvor mange av dem filtrene ellers ville skjult. */
  utenfor: number
  steg: ControlState[]
  medEnheter: boolean
  kjenteTagger: string[]
  /** Nøklene til taggene som er gjøremål, se `gjøremålstagger`. */
  gjøremål: ReadonlySet<string>
  kjenteNavn: string[]
  fane: Utvalgsfane
  onFane: (fane: Utvalgsfane) => void
  /** De valgte postene som er kommet lenger enn trinnet, se lib/masseendring.ts. */
  kommetLenger: (state: ControlState) => string[]
  onEndre: (endring: Masseendring, controlIds?: string[]) => void
  /** Uten: notat kan ikke skrives herfra. */
  onNotat?: (tekst: string) => void
  onNullstill: () => void
}) {
  const faner = FANER.filter((f) => f.id !== 'notat' || onNotat)
  const åpen = faner.some((f) => f.id === fane) ? fane : 'status'
  return (
    <section className="utvalg" aria-label="Endre de valgte postene">
      <div className="utvalg-topp">
        <span className="utvalg-tall">
          {valgte.length === 1 ? '1 post valgt' : `${valgte.length} poster valgt`}
        </span>
        {utenfor > 0 && <span className="hjelp">{utenfor} av dem utenfor filteret</span>}
        <div className="utvalg-faner" role="group" aria-label="Hva skal endres?">
          {faner.map((f) => (
            <button
              key={f.id}
              className={åpen === f.id ? 'valgt' : ''}
              aria-pressed={åpen === f.id}
              onClick={() => onFane(f.id)}
            >
              {f.navn}
            </button>
          ))}
        </div>
        <button className="liten" onClick={onNullstill}>
          Nullstill utvalget
        </button>
      </div>

      {åpen === 'status' && (
        <Statusvalg valgte={valgte} steg={steg} kommetLenger={kommetLenger} onEndre={onEndre} />
      )}
      {åpen === 'tagger' && (
        <Taggvalg valgte={valgte} kjente={kjenteTagger} gjøremål={gjøremål} onEndre={onEndre} />
      )}
      {åpen === 'oppgave' && <Fordeling steg={steg} kjenteNavn={kjenteNavn} onEndre={onEndre} />}
      {åpen === 'utstyr' && <Utstyrsvalg valgte={valgte} medEnheter={medEnheter} onEndre={onEndre} />}
      {åpen === 'notat' && onNotat && <Notatfelt antall={valgte.length} onNotat={onNotat} />}
    </section>
  )
}

/** Kvitteringen på siste endring, med veien tilbake. */
export function Kvittering({
  tekst,
  onAngre,
  onLukk,
}: {
  tekst: string
  onAngre?: () => void
  onLukk: () => void
}) {
  return (
    <div className="utvalg-kvittering">
      <span role="status">{tekst}</span>
      {onAngre && (
        <button className="liten" onClick={onAngre}>
          <Undo2 className="i-tekst" aria-hidden="true" /> Angre
        </button>
      )}
      <button className="ikonknapp" aria-label="Skjul meldingen" onClick={onLukk}>
        <X aria-hidden="true" />
      </button>
    </div>
  )
}

/**
 * Status på alle de valgte.
 *
 * Er noen av dem kommet lenger enn trinnet, spørres det først: «Satt ut» på
 * hele lista skal ikke ta kontrollen fra de fire som alt er kontrollert.
 */
function Statusvalg({
  valgte,
  steg,
  kommetLenger,
  onEndre,
}: {
  valgte: OversiktRad[]
  steg: ControlState[]
  kommetLenger: (state: ControlState) => string[]
  onEndre: (endring: Masseendring, controlIds?: string[]) => void
}) {
  const [spør, setSpør] = useState<ControlState | null>(null)
  // Leses på nytt mens spørsmålet står: utvalget kan endres i mellomtida.
  const lenger = new Set(spør ? kommetLenger(spør) : [])
  const resten = valgte.filter((r) => !lenger.has(r.controlId)).map((r) => r.controlId)

  const sett = (state: ControlState, controlIds?: string[]) => {
    onEndre({ slag: 'status', state }, controlIds)
    setSpør(null)
  }

  return (
    <div className="utvalg-innhold">
      <div className="utvalg-brikker" role="group" aria-label="Sett status på postene">
        {[...steg, 'problem' as const].map((s) => {
          const antall = valgte.filter((r) => r.state === s).length
          return (
            <button
              key={s}
              className={spør === s ? 'valgt' : ''}
              aria-label={STATE_LABEL[s]}
              title={antall > 0 ? `${antall} av de valgte står her nå` : undefined}
              onClick={() => (kommetLenger(s).length > 0 ? setSpør(s) : sett(s))}
            >
              <span className={`prikk ${s}`} aria-hidden="true" />
              {STATE_LABEL[s]}
              {antall > 0 && <small>{antall}</small>}
            </button>
          )
        })}
      </div>
      {spør && lenger.size > 0 && (
        <div className="utvalg-spør" role="alert">
          <span>
            {lenger.size === 1 ? '1 post er' : `${lenger.size} poster er`} kommet lenger enn «
            {STATE_LABEL[spør]}», og blir satt tilbake.
          </span>
          {resten.length > 0 && (
            <button className="primar" onClick={() => sett(spør, resten)}>
              Bare {resten.length === 1 ? 'den andre' : `de ${resten.length} andre`}
            </button>
          )}
          <button onClick={() => sett(spør)}>
            {resten.length > 0 ? `Alle ${valgte.length}` : 'Sett tilbake'}
          </button>
          <button onClick={() => setSpør(null)}>Avbryt</button>
        </div>
      )}
    </div>
  )
}

/**
 * Taggene, som brytere over hele utvalget.
 *
 * En tagg bare noen av postene har, står som halvveis på, med tallet. Et trykk
 * setter den på resten, og det neste tar den av alle.
 */
function Taggvalg({
  valgte,
  kjente,
  gjøremål,
  onEndre,
}: {
  valgte: OversiktRad[]
  kjente: string[]
  gjøremål: ReadonlySet<string>
  onEndre: (endring: Masseendring) => void
}) {
  const [ny, setNy] = useState('')
  const [ordnes, setOrdnes] = useState(false)
  const erGjøremål = (navn: string) => gjøremål.has(taggNøkkel(navn))
  // Gjøremålene først: det er de som trenger noe av noen.
  const vis = [...kjente].sort((a, b) => Number(erGjøremål(b)) - Number(erGjøremål(a)))
  const påPostene = vis.filter(
    (t) => erGjøremål(t) && valgte.some((r) => harTagg(r.tagger, t)),
  )

  const leggTil = () => {
    const navn = rensTagg(ny)
    if (!navn) return
    onEndre({ slag: 'tagg', navn, på: true, ordnes })
    setNy('')
    setOrdnes(false)
  }

  return (
    <div className="utvalg-innhold">
      <div className="utvalg-brikker" role="group" aria-label="Tagg postene">
        {vis.map((t) => {
          const antall = valgte.filter((r) => harTagg(r.tagger, t)).length
          const alle = antall === valgte.length
          return (
            <button
              key={t}
              className={alle ? 'valgt' : antall > 0 ? 'noen' : ''}
              aria-pressed={alle ? true : antall > 0 ? 'mixed' : false}
              aria-label={t}
              title={alle ? `Ta av «${t}»` : `Sett «${t}» på alle de valgte`}
              onClick={() => onEndre({ slag: 'tagg', navn: t, på: !alle })}
            >
              {t}
              {antall > 0 && !alle && (
                <small>
                  {antall} av {valgte.length}
                </small>
              )}
            </button>
          )
        })}
      </div>

      {påPostene.length > 0 && (
        <div className="utvalg-brikker" role="group" aria-label="Merk som ordnet">
          <span className="utvalg-navn">Ordnet</span>
          {påPostene.map((t) => {
            const med = valgte.filter((r) => harTagg(r.tagger, t))
            const ordnet = med.filter((r) =>
              r.gjøremål.some((g) => g.ordnet && taggNøkkel(g.navn) === taggNøkkel(t)),
            ).length
            const alle = ordnet === med.length
            const Rute = alle ? SquareCheck : Square
            return (
              <button
                key={t}
                className={alle ? 'ordnet' : ''}
                aria-pressed={alle ? true : ordnet > 0 ? 'mixed' : false}
                aria-label={`${t} er ordnet`}
                onClick={() => onEndre({ slag: 'ordnet', navn: t, på: !alle })}
              >
                <Rute className="i-tekst" aria-hidden="true" />
                {t}
                <small>
                  {ordnet} av {med.length}
                </small>
              </button>
            )
          })}
        </div>
      )}

      <div className="utvalg-felt">
        <input
          type="text"
          aria-label="Ny tagg"
          placeholder="Ny tagg, for eksempel: må lånes strøm"
          value={ny}
          onChange={(e) => setNy(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && leggTil()}
        />
        <label>
          <input type="checkbox" checked={ordnes} onChange={(e) => setOrdnes(e.target.checked)} />
          Må ordnes før løpet
        </label>
        <button className="primar" disabled={!ny.trim()} onClick={leggTil}>
          Sett på
        </button>
      </div>
    </div>
  )
}

/** Et trinn på alle postene til én person, eller frigitt. Se lib/tildeling.ts. */
function Fordeling({
  steg,
  kjenteNavn,
  onEndre,
}: {
  steg: ControlState[]
  kjenteNavn: string[]
  onEndre: (endring: Masseendring) => void
}) {
  const navneliste = useId()
  const fordelbare = steg.filter((s) => s !== 'planlagt')
  const [trinn, setTrinn] = useState<ControlState>(() =>
    fordelbare.includes('utsatt') ? 'utsatt' : (fordelbare[0] ?? 'utsatt'),
  )
  const [navn, setNavn] = useState('')
  const gi = () => {
    if (navn.trim()) onEndre({ slag: 'tildel', trinn, navn: navn.trim() })
  }

  return (
    <div className="utvalg-innhold">
      <div className="utvalg-felt" role="group" aria-label="Gi en oppgave til noen">
        {/* Oppgaven står i bydeform, statusen i fortid: Jens får ikke «Satt
            ut», han får beskjed om å sette ut posten. */}
        <select
          value={trinn}
          onChange={(e) => setTrinn(e.target.value as ControlState)}
          aria-label="Oppgave"
        >
          {fordelbare.map((s) => (
            <option key={s} value={s}>
              {oppgaveTekst(s)}
            </option>
          ))}
        </select>
        <input
          type="text"
          list={navneliste}
          value={navn}
          placeholder="Navn"
          onChange={(e) => setNavn(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && gi()}
          aria-label="Hvem"
        />
        <datalist id={navneliste}>
          {kjenteNavn.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button className="primar" disabled={!navn.trim()} onClick={gi}>
          Gi oppgaven
        </button>
        {/* Å frigi er like ofte det man vil: en fordeling som viste seg feil,
            skal kunne tas tilbake uten å måtte gjettes bort. */}
        <button onClick={() => onEndre({ slag: 'tildel', trinn })}>Frigi</button>
      </div>
    </div>
  )
}

/** Enhetene og stativet, som bilen pakkes etter. */
function Utstyrsvalg({
  valgte,
  medEnheter,
  onEndre,
}: {
  valgte: OversiktRad[]
  medEnheter: boolean
  onEndre: (endring: Masseendring) => void
}) {
  const stativ = valgte.filter((r) => r.stativ).length
  return (
    <div className="utvalg-innhold">
      {medEnheter && (
        <div className="utvalg-brikker" role="group" aria-label="Stemplingsenheter per post">
          <span className="utvalg-navn">Stemplingsenheter per post</span>
          {ENHETSVALG.map((n) => {
            const alle = valgte.every((r) => r.enheter === n)
            return (
              <button
                key={n}
                className={alle ? 'valgt' : ''}
                aria-pressed={alle}
                onClick={() => onEndre({ slag: 'enheter', antall: n })}
              >
                {n}
              </button>
            )
          })}
        </div>
      )}
      <div className="utvalg-brikker" role="group" aria-label="Stativ eller fot">
        <span className="utvalg-navn">Stativ eller fot</span>
        <button
          className={stativ === valgte.length ? 'valgt' : ''}
          aria-pressed={stativ === valgte.length}
          onClick={() => onEndre({ slag: 'stativ', på: true })}
        >
          Trengs
        </button>
        <button
          className={stativ === 0 ? 'valgt' : ''}
          aria-pressed={stativ === 0}
          onClick={() => onEndre({ slag: 'stativ', på: false })}
        >
          Trengs ikke
        </button>
      </div>
    </div>
  )
}

/** Det samme notatet på alle postene, for det en tagg er for kort til å si. */
function Notatfelt({ antall, onNotat }: { antall: number; onNotat: (tekst: string) => void }) {
  const [tekst, setTekst] = useState('')
  const lagre = () => {
    if (!tekst.trim()) return
    onNotat(tekst.trim())
    setTekst('')
  }
  return (
    <div className="utvalg-innhold">
      <div className="utvalg-felt">
        <input
          type="text"
          aria-label="Notat"
          placeholder="For eksempel: bukken står i garasjen til Heimby IL"
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && lagre()}
        />
        <button className="primar" disabled={!tekst.trim()} onClick={lagre}>
          {antall === 1 ? 'Legg på posten' : `Legg på ${antall} poster`}
        </button>
      </div>
    </div>
  )
}
