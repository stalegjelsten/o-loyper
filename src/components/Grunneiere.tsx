import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react'
import { Download, ExternalLink, RefreshCw } from 'lucide-react'
import {
  arealtekst,
  type Eiertype,
  EIERTYPER,
  eiertypenavn,
  erSmåPrivat,
  FARGE_MED_EIER,
  FARGE_SMÅ,
  FARGE_UKJENT,
  type Grunneier,
  grunneiereCsv,
  harOpplysninger,
  MAKS_EIER,
  MAKS_GRUNNEIERMERKNAD,
  MAKS_KONTAKT,
  matrikkeltekst,
  merketekst,
  type OffentligOmråde,
  OFFENTLIGE_SLAG,
  offentligslag,
  seEiendomLenke,
  SMÅ_GRENSER,
  type SmåGrense,
  lesSmåGrense,
  STANDARD_SMÅ_GRENSE,
} from '../lib/grunneiere'
import { lastNedFil } from '../lib/eksport'

/** Rader som tegnes om gangen; resten bak «Vis flere». */
const SIDE = 60

const søkIn = (g: Grunneier) =>
  [
    matrikkeltekst(g),
    g.bruksnavn,
    g.kommunenavn,
    g.eier,
    g.kontakt,
    g.merknad,
    eiertypenavn(g.eiertype),
    ...g.offentlig.map((m) => m.navn),
  ]
    .join(' ')
    .toLowerCase()

/** Grensen for de små private eiendommene, husket på enheten. */
const SMÅ_NØKKEL = 'grunneiere.smaa'

function lesLagretGrense(): SmåGrense {
  try {
    return lesSmåGrense(localStorage.getItem(SMÅ_NØKKEL)) ?? STANDARD_SMÅ_GRENSE
  } catch {
    return STANDARD_SMÅ_GRENSE
  }
}

/**
 * Grensen for «Slå sammen små private», felles for lista og oversiktskartet
 * (`KartarkivDialog`), husket på enheten.
 */
export function useSmåGrense(): [SmåGrense, (g: SmåGrense) => void] {
  const [grense, setGrense] = useState<SmåGrense>(lesLagretGrense)
  return [
    grense,
    (g) => {
      setGrense(g)
      try {
        localStorage.setItem(SMÅ_NØKKEL, String(g))
      } catch {
        // Uten lagring gjelder valget til dialogen lukkes.
      }
    },
  ]
}

const grensetekst = (g: number) => (g ? `under ${arealtekst(g)}` : 'Nei')

/** Utvalgene i «Vis». */
type Utvalg = 'alle' | 'uten-eier' | 'uten-type' | 'offentlig' | Eiertype

function iUtvalg(g: Grunneier, u: Utvalg): boolean {
  if (u === 'alle') return true
  if (u === 'uten-eier') return !g.eier.trim()
  if (u === 'uten-type') return !g.eiertype
  if (u === 'offentlig') return g.offentlig.length > 0
  return g.eiertype === u
}

/**
 * Grunneierne på et kart i kartarkivet (`lib/grunneiere.ts`): eiendommene
 * fra Matrikkelen, med eier, kontakt og merknad skrevet inn for hånd. I
 * skjemaet til administratoren, under «Eierskap og merknader».
 */
export function Grunneierbolk({
  id,
  grunneiere,
  onEndre,
  disabled,
  onHent,
  kanHente,
  ikkeFunnet,
  avkortet,
  områder = [],
  områdefeil = [],
  uthevet,
  onUthev,
  filnavn,
  grense,
  onGrense,
}: {
  id: string
  grunneiere: Grunneier[]
  onEndre: (grunneiere: Grunneier[]) => void
  disabled: boolean
  /** Henter eiendommene i kartet fra Kartverket og fletter dem inn. */
  onHent: () => void
  /** Om kartet har et omriss å hente etter. */
  kanHente: boolean
  /** Eiendommer i lista som ikke ble funnet ved siste henting. */
  ikkeFunnet?: Set<string>
  /** Kartverket hadde flere teiger enn serveren tok imot. */
  avkortet?: boolean
  /** De offentlige områdene i kartet ved siste henting. */
  områder?: OffentligOmråde[]
  /** Kartlagene som ikke svarte ved siste henting. */
  områdefeil?: string[]
  /** Eiendommen som er trykket på i oversiktskartet. */
  uthevet?: string | null
  onUthev?: (nøkkel: string | null) => void
  /** Navnet på CSV-fila, uten etternavn. */
  filnavn: string
  /** Små private eiendommer under grensen står samlet nederst (0 er av, `useSmåGrense`). */
  grense: SmåGrense
  onGrense: (g: SmåGrense) => void
}) {
  const [søk, setSøk] = useState('')
  /**
   * Utvalget i «Vis», med eiendommene som var i det da det ble valgt, så en
   * rad ikke forsvinner mens eieren eller eiertypen fylles inn.
   */
  const [utvalg, setUtvalg] = useState<{ verdi: Utvalg; nøkler: Set<string> } | null>(null)
  const [vis, setVis] = useState(SIDE)
  /** Etter gårds- og bruksnummeret, eller de største eiendommene først. */
  const [størstFørst, setStørstFørst] = useState(false)
  const liste = useRef<HTMLDivElement>(null)
  const [småÅpen, setSmåÅpen] = useState(false)
  const [visSmå, setVisSmå] = useState(SIDE)

  /**
   * Hvilke eiendommer som er små og private, regnet når lista hentes eller
   * grensen endres — ikke for hvert tegn, så en rad ikke hopper ut av
   * gruppen mens eieren skrives inn.
   */
  const nøkkelrekke = grunneiere.map((g) => g.nøkkel).join('|')
  const grunnRef = useRef(grunneiere)
  grunnRef.current = grunneiere
  const småNøkler = useMemo(
    () => new Set(grunnRef.current.filter((g) => erSmåPrivat(g, grense)).map((g) => g.nøkkel)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nøkkelrekke, grense],
  )

  const utfylt = grunneiere.filter((g) => g.eier.trim()).length
  const treff = useMemo(() => {
    const ord = søk.trim().toLowerCase()
    const ut = grunneiere.filter(
      (g) => (!utvalg || utvalg.nøkler.has(g.nøkkel)) && (!ord || søkIn(g).includes(ord)),
    )
    return størstFørst ? [...ut].sort((a, b) => b.arealM2 - a.arealM2) : ut
  }, [grunneiere, søk, utvalg, størstFørst])
  const store = useMemo(() => treff.filter((g) => !småNøkler.has(g.nøkkel)), [treff, småNøkler])
  const små = useMemo(() => treff.filter((g) => småNøkler.has(g.nøkkel)), [treff, småNøkler])
  const småAreal = små.reduce((sum, g) => sum + g.arealM2, 0)
  const merket = grunneiere.filter((g) => g.offentlig.length > 0).length
  // Et søk åpner gruppen, så treffene i den synes.
  const småSynlig = småÅpen || søk.trim() !== ''

  const nå = useRef({ treff, vis, visSmå, grunneiere, småNøkler })
  nå.current = { treff, vis, visSmå, grunneiere, småNøkler }
  // En eiendom trykket på i kartet, hentes fram i lista.
  useEffect(() => {
    if (!uthevet) return
    const { treff, vis, visSmå, grunneiere, småNøkler } = nå.current
    let rekke = treff
    if (!treff.some((g) => g.nøkkel === uthevet)) {
      setSøk('')
      setUtvalg(null)
      rekke = grunneiere
    }
    const iSmå = småNøkler.has(uthevet)
    const i = rekke
      .filter((g) => småNøkler.has(g.nøkkel) === iSmå)
      .findIndex((g) => g.nøkkel === uthevet)
    if (iSmå) {
      setSmåÅpen(true)
      if (i >= visSmå) setVisSmå(i + 1)
    } else if (i >= vis) setVis(i + 1)
    requestAnimationFrame(() => {
      liste.current
        ?.querySelector(`[data-nokkel="${CSS.escape(uthevet)}"]`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }, [uthevet])

  const endre = (
    nøkkel: string,
    felt: Partial<Pick<Grunneier, 'eier' | 'kontakt' | 'merknad' | 'eiertype'>>,
  ) =>
    onEndre(grunneiere.map((g) => (g.nøkkel === nøkkel ? { ...g, ...felt } : g)))

  const rad = (g: Grunneier) => (
    <li
      key={g.nøkkel}
      data-nokkel={g.nøkkel}
      className={`grunneier${g.nøkkel === uthevet ? ' uthevet' : ''}${
        ikkeFunnet?.has(g.nøkkel) ? ' borte' : ''
      }`}
      onFocus={() => onUthev?.(g.nøkkel)}
    >
      <Eiendomslinje g={g} borte={ikkeFunnet?.has(g.nøkkel)} />
      <div className="grunneier-felt">
        <select
          className="grunneier-type"
          aria-label={`Eiertype for ${matrikkeltekst(g)}`}
          value={g.eiertype ?? ''}
          disabled={disabled}
          onChange={(e) =>
            endre(g.nøkkel, {
              eiertype: (e.target.value || null) as Eiertype | null,
            })
          }
        >
          <option value="">Eiertype …</option>
          {EIERTYPER.map((t) => (
            <option key={t.verdi} value={t.verdi}>
              {t.navn}
            </option>
          ))}
        </select>
        <input
          id={`${id}-eier-${g.nøkkel}`}
          type="text"
          autoComplete="off"
          placeholder="Eier"
          aria-label={`Eier av ${matrikkeltekst(g)}`}
          maxLength={MAKS_EIER}
          value={g.eier}
          disabled={disabled}
          onChange={(e) => endre(g.nøkkel, { eier: e.target.value })}
        />
        <input
          type="text"
          autoComplete="off"
          placeholder="Telefon, e-post"
          aria-label={`Kontakt for ${matrikkeltekst(g)}`}
          maxLength={MAKS_KONTAKT}
          value={g.kontakt}
          disabled={disabled}
          onChange={(e) => endre(g.nøkkel, { kontakt: e.target.value })}
        />
        <input
          type="text"
          autoComplete="off"
          className="grunneier-merknad"
          placeholder="Merknad: svar, hensyn, områder som er stengt …"
          aria-label={`Merknad om ${matrikkeltekst(g)}`}
          maxLength={MAKS_GRUNNEIERMERKNAD}
          value={g.merknad}
          disabled={disabled}
          onChange={(e) => endre(g.nøkkel, { merknad: e.target.value })}
        />
      </div>
    </li>
  )

  return (
    <section className="kartarkiv-bolk">
      <h4>Grunneiere</h4>
      <p className="hjelp">
        Eiendommene kartet dekker, fra Matrikkelen hos Kartverket. Hvem som eier dem, er ikke
        åpne data: «Se eiendom» viser eierne hos Kartverket, og du skriver dem inn her. Alle som
        ser kartet i arkivet, ser lista.
      </p>
      <div className="knapperad">
        <button type="button" className="liten" disabled={disabled || !kanHente} onClick={onHent}>
          <RefreshCw aria-hidden />{' '}
          {grunneiere.length ? 'Hent eiendommene på nytt' : 'Hent eiendommene fra Kartverket'}
        </button>
        {grunneiere.length > 0 && (
          <button
            type="button"
            className="liten"
            onClick={() =>
              lastNedFil(
                new Blob(['﻿' + grunneiereCsv(grunneiere)], { type: 'text/csv;charset=utf-8' }),
                `${filnavn} grunneiere.csv`,
              )
            }
          >
            <Download aria-hidden /> Last ned som CSV
          </button>
        )}
      </div>
      {!kanHente && (
        <p className="hjelp">Kartet har ikke noe omriss i terrenget, så eiendommene kan ikke hentes.</p>
      )}
      {områdefeil.length > 0 && (
        <p className="varsel">
          Fikk ikke hentet {områdefeil.join(' og ').toLowerCase()}. Eiendommene er ikke merket på
          nytt; prøv å hente igjen om litt.
        </p>
      )}
      {avkortet && (
        <p className="varsel">
          Kartet dekker flere eiendommer enn det hentes på én gang, og noen kan mangle.
        </p>
      )}
      {grunneiere.length > 0 && (
        <>
          <p className="hjelp">
            {grunneiere.length} eiendommer, eier skrevet inn for {utfylt}
            {merket > 0 && `, ${merket} i et offentlig område`}.
          </p>
          <Tegnforklaring småfelt={små.length > 0} />
          {områder.length > 0 && (
            <ul className="grunneiere-omrader">
              {områder.map((o, i) => (
                <li key={i} style={{ '--omradefarge': offentligslag(o.slag).farge } as CSSProperties}>
                  {o.lenke ? (
                    <a href={o.lenke} target="_blank" rel="noreferrer">
                      {merketekst(o)}
                    </a>
                  ) : (
                    merketekst(o)
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="grunneiere-filter">
            <input
              type="search"
              placeholder="Søk i gnr/bnr, navn, eier …"
              aria-label="Søk blant grunneierne"
              value={søk}
              onChange={(e) => {
                setSøk(e.target.value)
                setVis(SIDE)
              }}
            />
            <label>
              Vis{' '}
              <select
                value={utvalg?.verdi ?? 'alle'}
                onChange={(e) => {
                  const verdi = e.target.value as Utvalg
                  setVisSmå(SIDE)
                  setUtvalg(
                    verdi === 'alle'
                      ? null
                      : {
                          verdi,
                          nøkler: new Set(
                            grunneiere.filter((g) => iUtvalg(g, verdi)).map((g) => g.nøkkel),
                          ),
                        },
                  )
                  setVis(SIDE)
                }}
              >
                <option value="alle">Alle</option>
                <option value="uten-eier">Uten eier</option>
                <option value="uten-type">Uten eiertype</option>
                <option value="offentlig">I et offentlig område</option>
                {EIERTYPER.map((t) => (
                  <option key={t.verdi} value={t.verdi}>
                    {t.navn}
                  </option>
                ))}
              </select>
            </label>
            <label className="avkryss">
              <input
                type="checkbox"
                checked={størstFørst}
                onChange={(e) => {
                  setStørstFørst(e.target.checked)
                  setVis(SIDE)
                }}
              />
              Største først
            </label>
            <label>
              Slå sammen små private{' '}
              <select
                value={grense}
                onChange={(e) => {
                  onGrense(lesSmåGrense(e.target.value) ?? 0)
                  setVisSmå(SIDE)
                }}
              >
                {SMÅ_GRENSER.map((g) => (
                  <option key={g} value={g}>
                    {grensetekst(g)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div ref={liste}>
            <ul className="grunneiere">{store.slice(0, vis).map(rad)}</ul>
            {store.length > vis && (
              <button type="button" className="lenkeknapp" onClick={() => setVis(vis + SIDE)}>
                Vis flere ({store.length - vis} til)
              </button>
            )}
            {små.length > 0 && (
              <details
                className="grunneiere-smaa"
                open={småSynlig}
                onToggle={(e) => setSmåÅpen(e.currentTarget.open)}
              >
                <summary>
                  {små.length} små private eiendommer {grensetekst(grense)}
                  <span className="svak"> · til sammen {arealtekst(småAreal)}</span>
                </summary>
                {småSynlig && (
                  <>
                    <ul className="grunneiere">{små.slice(0, visSmå).map(rad)}</ul>
                    {små.length > visSmå && (
                      <button
                        type="button"
                        className="lenkeknapp"
                        onClick={() => setVisSmå(visSmå + SIDE)}
                      >
                        Vis flere ({små.length - visSmå} til)
                      </button>
                    )}
                  </>
                )}
              </details>
            )}
          </div>
          {treff.length === 0 && <p className="hjelp">Ingen eiendommer passer.</p>}
        </>
      )}
    </section>
  )
}

/** «44/3 Eika · Grunneiendom · 12,4 daa · Se eiendom». */
function Eiendomslinje({ g, borte }: { g: Grunneier; borte?: boolean }) {
  return (
    <div className="grunneier-hode">
      <strong>{matrikkeltekst(g)}</strong>
      {g.bruksnavn && <span>{g.bruksnavn}</span>}
      <small className="svak">
        {[g.kommunenavn, g.slag !== 'Grunneiendom' ? g.slag : '', g.arealM2 ? arealtekst(g.arealM2) : '']
          .filter(Boolean)
          .join(' · ')}
        {borte && ' · ikke funnet i kartet ved siste henting'}
      </small>
      {g.offentlig.map((m, i) => (
        <span
          key={i}
          className="grunneier-merke"
          style={{ '--omradefarge': offentligslag(m.slag).farge } as CSSProperties}
          title="Fra et åpent kartlag: et hint, ikke hvem som eier grunnen"
        >
          {merketekst(m)}
        </span>
      ))}
      <a href={seEiendomLenke(g)} target="_blank" rel="noreferrer" className="grunneier-lenke">
        Se eiendom <ExternalLink className="i-tekst" aria-hidden />
      </a>
    </div>
  )
}

/** Hva fargene i oversiktskartet betyr. */
function Tegnforklaring({ småfelt }: { småfelt: boolean }) {
  const rad = (farge: string, navn: string, stiplet = false) => (
    <li key={navn}>
      <span className={`grunneier-farge${stiplet ? ' stiplet' : ''}`} style={{ '--farge': farge } as CSSProperties} />
      {navn}
    </li>
  )
  return (
    <ul className="grunneiere-forklaring" aria-label="Fargene i oversiktskartet">
      {rad(FARGE_UKJENT, 'Ikke fylt inn')}
      {rad(FARGE_MED_EIER, 'Privat, eller eier skrevet inn')}
      {småfelt && rad(FARGE_SMÅ, 'Små private eiendommer, samlet')}
      {EIERTYPER.filter((t) => t.verdi !== 'privat').map((t) => rad(t.farge, t.navn.split(' (')[0]))}
      {OFFENTLIGE_SLAG.map((s) => rad(s.farge, s.navn, true))}
    </ul>
  )
}

/**
 * Grunneierne der kartet velges (`KartarkivVelger`): de med noe skrevet inn,
 * og hvor mange som mangler.
 */
export function Grunneierliste({ grunneiere }: { grunneiere: Grunneier[] }) {
  if (grunneiere.length === 0) return null
  const med = grunneiere.filter((g) => harOpplysninger(g) || g.offentlig.length > 0)
  return (
    <details className="grunneiere-les">
      <summary>
        Grunneiere: {grunneiere.length} eiendommer, {grunneiere.filter((g) => g.eier.trim()).length} med eier
      </summary>
      <ul>
        {med.map((g) => (
          <li key={g.nøkkel}>
            <strong>{matrikkeltekst(g)}</strong> {g.bruksnavn}
            {g.eiertype && <> · {eiertypenavn(g.eiertype)}</>}
            {g.eier && <> · {g.eier}</>}
            {g.kontakt && <> · {g.kontakt}</>}
            {g.merknad && <span className="svak"> · {g.merknad}</span>}
            {g.offentlig.length > 0 && (
              <span className="svak"> · {g.offentlig.map(merketekst).join(', ')}</span>
            )}{' '}
            <a href={seEiendomLenke(g)} target="_blank" rel="noreferrer">
              Se eiendom
            </a>
          </li>
        ))}
      </ul>
    </details>
  )
}
