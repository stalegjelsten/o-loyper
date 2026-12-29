import { Check, Download, EyeOff, ListChecks, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { ArkHank } from './Ark'
import { useFilslipp } from '../lib/filslipp'
import { erFilspor, type Sporvalg } from '../lib/loggspor'
import { erLøpsspor, LEVETID_DAGER } from '../lib/lopsspor'
import {
  RADIER,
  STANDARD_RADIUS,
  avstandTekst,
  innom,
  nærhet,
  type Postpunkt,
} from '../lib/postnaerhet'

export interface SporDialogProps {
  /** Både lagets loggspor og dine opplastede filer, se `erFilspor`. */
  spor: Sporvalg[]
  /** Enhetene som vises i kartet. */
  viste: ReadonlySet<string>
  /** Arrangementet er ikke delt: da finnes det ingen spor fra laget å hente. */
  delt: boolean
  /** Sporene er ikke hentet ennå, eller hentingen feilet. */
  feil?: string | null
  laster: boolean
  egenEnhet?: string
  /** Om sporet er ditt, og kan slettes herfra. Se `erMittSpor`. */
  erMitt: (enhet: string) => boolean
  /** Om du deler posisjonen nå: da begynner et nytt spor med en gang. */
  deler: boolean
  onSlett: (enhet: string) => Promise<void>
  /** Leser og lagrer GPX- og FIT-filer. Kaster med en forklaring når det ikke går. */
  onLastOpp: (filer: File[]) => Promise<void>
  /** Punktene i et spor, til postsjekken. */
  punkterFor: (enhet: string) => readonly [number, number, number][]
  /** Postene sporet sjekkes mot, eller `null` når kartet ikke er kalibrert. */
  poster: Postpunkt[] | null
  /** «løype A», «alle postene» — hva postene over er. */
  postutvalg: string
  nå: number
  onEndre: (viste: Set<string>) => void
  onClose: () => void
  /**
   * Filene lastes opp til serveren som løpsspor, i full oppløsning, så hele
   * laget kan se og spille dem av. Ellers blir de på enheten.
   */
  tilServeren?: boolean
  /** Adressen å laste ned fila bak et løpsspor fra. */
  nedlasting?: (enhet: string) => string | null
  /** Spiller av sporene som er slått på. Mangler når det ikke går. */
  onSpillAv?: () => void
  /** Sporet trengs med alle punktene, til postsjekken. */
  onTrengerPunkter?: (enhet: string) => void
  /**
   * Bare lagets loggspor, slik Poster viser dem: spor fra løpet (klokkeløp,
   * GPX og FIT) står i Spor, ikke over postene.
   */
  bareLagets?: boolean
  /** Går til Spor, der sporene fra løpet vises. */
  onTilSpor?: () => void
  /**
   * Åpnet fra Spor: bare sporene fra løpet (og filene på enheten). Lagets
   * spor fra i dag hører til Poster, ikke til avspillingen av et løp.
   */
  bareLøpet?: boolean
  /** Sporene som er skjult for alle: de spilles ikke av, også når de er krysset av. */
  skjultForAlle?: ReadonlySet<string>
  /** Tar et av dem fram igjen, for alle. */
  onVisForAlle?: (enhet: string) => void
}

function siden(tid: number, nå: number) {
  const min = Math.floor((nå - tid) / 60_000)
  if (min < 1) return 'nå'
  if (min < 60) return `${min} min siden`
  const t = Math.floor(min / 60)
  return `${t} t ${min % 60} min siden`
}

const DATO = new Intl.DateTimeFormat('nb-NO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const KLOKKESLETT = new Intl.DateTimeFormat('nb-NO', {
  hour: '2-digit',
  minute: '2-digit',
})

/** «Dato for løpet» for en fil — et opplastet spor kan være fra hvilken som helst dag. */
function filtekst(s: Sporvalg) {
  // Tid før 1990 er et spor uten tid, se `lesGpx`.
  if (s.start < Date.UTC(1990, 0, 1)) return `${s.antall} punkter`
  const min = Math.round((s.sist - s.start) / 60_000)
  const varighet = min >= 60 ? `${Math.floor(min / 60)} t ${min % 60} min` : `${min} min`
  return `${DATO.format(s.start)} · ${varighet}`
}

/**
 * Velg hvilke spor som skal ligge over kartet, og sjekk dem mot postene.
 *
 * Lagets spor er det de har delt av posisjonen sin i dag, fra telefonen eller
 * klokka (se lib/posisjon.ts). Sporene fra løpet er GPX- og FIT-filer lastet
 * opp til serveren med alle punktene (se lib/lopsspor.ts). Uten deling bor
 * filene bare på denne enheten (se lib/sporfil.ts).
 */
export function SporDialog({
  spor,
  viste,
  delt,
  feil,
  laster,
  egenEnhet,
  erMitt,
  deler,
  onSlett,
  onLastOpp,
  punkterFor,
  poster,
  postutvalg,
  nå,
  onEndre,
  onClose,
  tilServeren = false,
  skjultForAlle,
  onVisForAlle,
  nedlasting,
  onSpillAv,
  onTrengerPunkter,
  bareLagets = false,
  onTilSpor,
  bareLøpet = false,
}: SporDialogProps) {
  /** Sporet som venter på et «ja, slett». */
  const [bekrefter, setBekrefter] = useState<string | null>(null)
  const [sletter, setSletter] = useState(false)
  const [slettefeil, setSlettefeil] = useState<string | null>(null)
  /** Sporet som er sjekket mot postene, og vises under raden sin. */
  const [sjekker, setSjekker] = useState<string | null>(null)
  const [laster_opp, setLasterOpp] = useState(false)
  const [opplastingsfeil, setOpplastingsfeil] = useState<string | null>(null)
  const filvelger = useRef<HTMLInputElement>(null)
  const slipp = useFilslipp((f) => void lastOpp(f))

  const lagets = spor.filter((s) => !erFilspor(s.enhet) && !erLøpsspor(s.enhet))
  const filer = spor.filter((s) => erFilspor(s.enhet))
  const løpsspor = spor.filter((s) => erLøpsspor(s.enhet))

  const slett = async (enhet: string) => {
    setSletter(true)
    setSlettefeil(null)
    try {
      await onSlett(enhet)
      setBekrefter(null)
      if (sjekker === enhet) setSjekker(null)
    } catch (err) {
      setSlettefeil(
        `Fikk ikke slettet sporet${err instanceof Error ? `: ${err.message}` : '.'}`,
      )
    } finally {
      setSletter(false)
    }
  }

  const lastOpp = async (liste: ArrayLike<File> | null) => {
    if (!liste || liste.length === 0) return
    setLasterOpp(true)
    setOpplastingsfeil(null)
    try {
      await onLastOpp(Array.from(liste))
    } catch (err) {
      setOpplastingsfeil(err instanceof Error ? err.message : 'Fikk ikke lest fila.')
    } finally {
      setLasterOpp(false)
      if (filvelger.current) filvelger.current.value = ''
    }
  }

  const veksle = (enhet: string, på: boolean) => {
    const ny = new Set(viste)
    if (på) ny.add(enhet)
    else ny.delete(enhet)
    onEndre(ny)
  }

  const rad = (s: Sporvalg) => {
    const løp = erLøpsspor(s.enhet)
    const fil = erFilspor(s.enhet) || løp
    const adresse = løp ? nedlasting?.(s.enhet) : null
    return (
      <div className="sporrad" key={s.enhet}>
        <label className="avkryss">
          <input
            type="checkbox"
            checked={viste.has(s.enhet)}
            onChange={(e) => veksle(s.enhet, e.target.checked)}
          />
          <span>
            {/* I avspillingen har løperne fargene derfra, og en annen farge her ville forvirret. */}
            {!bareLøpet && <span className="sporfarge" style={{ background: s.farge }} aria-hidden="true" />}
            {s.navn}
            {s.enhet === egenEnhet
              ? ' (deg)'
              : s.enhet.startsWith('klokke-')
                ? ' (klokke)'
                : ''}
            <small>{fil ? filtekst(s) : `Sist ${siden(s.sist, nå)}`}</small>
            {skjultForAlle?.has(s.enhet) && <small>Skjult for alle, og spilles ikke av</small>}
          </span>
        </label>
        <div className="sporrad-knapper">
          {onVisForAlle && skjultForAlle?.has(s.enhet) && (
            <button
              className="sporrad-ikon"
              aria-label={`Vis ${s.navn} for alle igjen`}
              title="Vis for alle igjen"
              onClick={() => onVisForAlle(s.enhet)}
            >
              <EyeOff aria-hidden="true" />
            </button>
          )}
          <button
            className="sporrad-ikon"
            aria-expanded={sjekker === s.enhet}
            aria-label={`Sjekk sporet til ${s.navn} mot postene`}
            title="Sjekk sporet mot postene"
            onClick={() => {
              if (sjekker !== s.enhet) onTrengerPunkter?.(s.enhet)
              setSjekker((v) => (v === s.enhet ? null : s.enhet))
            }}
          >
            <ListChecks aria-hidden="true" />
          </button>
          {adresse && (
            <a
              className="knapp sporrad-ikon"
              href={adresse}
              download
              aria-label={`Last ned sporet til ${s.navn}`}
              title="Last ned fila"
            >
              <Download aria-hidden="true" />
            </a>
          )}
          {erMitt(s.enhet) && (
            <button
              className="sporrad-ikon"
              aria-expanded={bekrefter === s.enhet}
              aria-label={`Slett sporet ${s.navn}`}
              title="Slett sporet"
              onClick={() => {
                setBekrefter((v) => (v === s.enhet ? null : s.enhet))
                setSlettefeil(null)
              }}
            >
              <Trash2 aria-hidden="true" />
            </button>
          )}
        </div>
        {bekrefter === s.enhet && (
          <div className="sporbekreft">
            <p className="hjelp">
              {løp
                ? 'Sporet slettes fra serveren for hele klubben og kan ikke hentes tilbake.'
                : fil
                  ? 'Sporet slettes fra denne enheten.'
                  : 'Sporet slettes for hele klubben og kan ikke hentes tilbake.'}
              {!fil &&
                deler &&
                ' Du deler fortsatt posisjonen din, så et nytt spor begynner med neste posisjon — slå av delingen under «Del med klubben» om du ikke vil det.'}
            </p>
            <div className="knapperad">
              <button className="fare liten" disabled={sletter} onClick={() => void slett(s.enhet)}>
                Slett sporet
              </button>
              <button className="liten" disabled={sletter} onClick={() => setBekrefter(null)}>
                Avbryt
              </button>
            </div>
          </div>
        )}
        {sjekker === s.enhet && (
          <Postsjekk punkter={punkterFor(s.enhet)} poster={poster} postutvalg={postutvalg} />
        )}
      </div>
    )
  }

  /** Slår alle sporene i en liste av eller på samlet. */
  const alle = (navn: string, liste: Sporvalg[]) => (
    <label className="avkryss">
      <input
        type="checkbox"
        checked={liste.every((s) => viste.has(s.enhet))}
        onChange={(e) => {
          const ny = new Set(viste)
          for (const s of liste) {
            if (e.target.checked) ny.add(s.enhet)
            else ny.delete(s.enhet)
          }
          onEndre(ny)
        }}
      />
      <span>{navn}</span>
    </label>
  )

  const opplasting = (
    <>
      <input
        ref={filvelger}
        type="file"
        accept=".gpx,.fit,application/gpx+xml"
        multiple
        hidden
        onChange={(e) => void lastOpp(e.target.files)}
      />
      <div className={`knapperad filslipp ${slipp.over ? 'over' : ''}`} {...slipp.props}>
        <button disabled={laster_opp} onClick={() => filvelger.current?.click()}>
          {laster_opp ? (tilServeren ? 'Laster opp …' : 'Leser fila …') : 'Last opp GPX eller FIT'}
        </button>
        <small>eller slipp filene her</small>
      </div>
    </>
  )
  const kanSpilles =
    Boolean(onSpillAv) && (bareLagets ? lagets : spor).some((s) => viste.has(s.enhet))

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-label={bareLøpet ? 'Spor fra løpet' : 'Loggspor'}
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onClose} />
        <h2>{bareLøpet ? 'Spor fra løpet' : 'Loggspor'}</h2>

        {!bareLøpet && (
        <>
        <h3>Klubben i dag</h3>
        <p className="hjelp">
          Hvor de i klubben har gått i dag, fra telefonen eller klokka — så langt
          de har delt posisjonen sin. Sporene står i et halvt døgn.
        </p>
        {!delt ? (
          <p className="hjelp">
            Arrangementet er ikke delt med klubben, så det finnes ingen spor fra
            klubben å vise.
          </p>
        ) : lagets.length === 0 ? (
          <p className="hjelp">
            {laster ? 'Henter sporene …' : feil ?? 'Ingen har delt posisjonen sin i dag ennå.'}
          </p>
        ) : (
          <>
            {alle('Vis alle i klubben', lagets)}
            {lagets.map(rad)}
          </>
        )}
        </>
        )}

        {bareLagets && (Boolean(onTilSpor) || løpsspor.length > 0 || filer.length > 0) && (
          <>
            <h3>Spor fra løpet</h3>
            <p className="hjelp">
              Spor fra klokkeløp og GPX- eller FIT-filer fra løperne vises ikke
              her i Poster, bare sporene fra utsettingen og kontrollen. Se dem,
              last dem opp og spill dem av i Spor.
            </p>
            {onTilSpor && (
              <div className="knapperad">
                <button onClick={onTilSpor}>Gå til Spor</button>
              </div>
            )}
          </>
        )}

        {!bareLagets && (tilServeren || løpsspor.length > 0) && (
          <>
            {!bareLøpet && <h3>Spor fra løpet</h3>}
            <p className="hjelp">
              Sporene klokka tar opp i et klokkeløp, og spor fra andre klokker
              eller apper lastet opp som GPX eller FIT. De lagres på serveren
              med alle punktene, så hele klubben kan se dem og spille dem av, og
              ryddes etter {LEVETID_DAGER} dager.
            </p>
            {løpsspor.length > 1 && alle(`Alle de ${løpsspor.length} sporene`, løpsspor)}
            {løpsspor.map(rad)}
            {tilServeren && opplasting}
          </>
        )}

        {!bareLagets && (!tilServeren || filer.length > 0) && (
          <>
            <h3>{tilServeren ? 'På denne enheten' : 'Dine filer'}</h3>
            <p className="hjelp">
              {tilServeren
                ? 'Spor du lastet opp før de ble lagret på serveren. De blir liggende her og deles ikke med klubben.'
                : 'Last opp et spor fra klokka eller en app som GPX eller FIT, og se om du var innom postene. Filene blir liggende på denne enheten, og deles ikke med klubben.'}
            </p>
            {filer.map(rad)}
            {!tilServeren && opplasting}
          </>
        )}
        {opplastingsfeil && (
          <p className="feil" role="alert">
            {opplastingsfeil}
          </p>
        )}

        {slettefeil && (
          <p className="feil" role="alert">
            {slettefeil}
          </p>
        )}
        {feil && lagets.length > 0 && (
          <p className="feil" role="alert">
            {feil}
          </p>
        )}

        <div className="knapperad fyll" style={{ marginTop: 'var(--rom-2)' }}>
          {onSpillAv && (
            <button
              // Fra Spor er avspillingen det man er ute etter.
              className={bareLøpet ? 'primar' : undefined}
              disabled={!kanSpilles}
              title={kanSpilles ? undefined : 'Slå på sporene som skal spilles av'}
              onClick={onSpillAv}
            >
              Spill av
            </button>
          )}
          <button className={bareLøpet && onSpillAv ? undefined : 'primar'} onClick={onClose}>
            Lukk
          </button>
        </div>
      </div>
    </div>
  )
}

/** Hvor nær sporet kom hver post, med de som ble bommet på først. */
function Postsjekk({
  punkter,
  poster,
  postutvalg,
}: {
  punkter: readonly [number, number, number][]
  poster: Postpunkt[] | null
  postutvalg: string
}) {
  const [radius, setRadius] = useState<number>(STANDARD_RADIUS)
  const liste = useMemo(() => (poster ? nærhet(punkter, poster) : []), [punkter, poster])

  if (!poster) {
    return (
      <p className="hjelp sporsjekk">
        Kartet er ikke kalibrert, så postene har ingen posisjon å sjekke mot.
      </p>
    )
  }
  if (poster.length === 0) {
    return <p className="hjelp sporsjekk">Det er ingen poster å sjekke mot.</p>
  }

  const antall = innom(liste, radius)
  // Bommene først: det er dem man leter etter. Ellers i løypas rekkefølge.
  const sortert = [...liste].sort(
    (a, b) => Number(a.meter <= radius) - Number(b.meter <= radius),
  )

  return (
    <div className="sporsjekk">
      <p>
        <strong>
          Innom {antall} av {liste.length}
        </strong>{' '}
        i {postutvalg}, innenfor{' '}
        <select
          aria-label="Hvor nær sporet må komme"
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
        >
          {RADIER.map((r) => (
            <option key={r} value={r}>
              {r} m
            </option>
          ))}
        </select>
      </p>
      <ul>
        {sortert.map((n) => {
          const ok = n.meter <= radius
          return (
            <li key={n.post.id} className={ok ? 'innom' : 'bom'}>
              <span className="postnavn">{n.post.navn}</span>
              <span>
                {ok ? (
                  <Check aria-label="innom" />
                ) : (
                  <X aria-label="bom" />
                )}
              </span>
              <span>
                {avstandTekst(n.meter)}
                {ok && Number.isFinite(n.tid) && n.tid > Date.UTC(1990, 0, 1)
                  ? ` · ${KLOKKESLETT.format(n.tid)}`
                  : ''}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
