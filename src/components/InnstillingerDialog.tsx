import { BareLes } from './BareLes'
import { ArkHank } from './Ark'
import { useEffect, useRef, useState } from 'react'
import { OppgaveSeksjon } from './OppgaveSeksjon'
import { StegSeksjon } from './StegSeksjon'
import { PaatrykkSeksjon } from './PaatrykkSeksjon'
import { KalibreringSeksjon } from './KalibreringSeksjon'
import type { Justeringsavvik } from '../lib/geo'
import type { Avgrensning, Oppgave } from '../lib/oppgaver'
import {
  forLøype,
  harEgetPaatrykk,
  målestokkTekst,
  type Kartnorm,
  type Paatrykk,
  type PaatrykkLøype,
  type PaatrykkModus,
  type Symbolstørrelser,
} from '../lib/kartnorm'
import type {
  CalibrationPoint,
  ControlState,
  Georef,
  Justering,
  ProjectedGeoref,
} from '../lib/types'

/** Fanene panelet er delt i. */
export type InnstillingerFane =
  | 'framdrift'
  | 'oppgaver'
  | 'kart'
  | 'sikkerhet'

const FANENAVN: Record<InnstillingerFane, string> = {
  framdrift: 'Framdrift',
  oppgaver: 'Sjekklister',
  kart: 'Kart',
  sikkerhet: 'Sikkerhet',
}

export interface InnstillingerDialogProps {
  /** Navnet på arrangementet, så det er tydelig hva innstillingene gjelder. */
  eventTitle: string
  /**
   * Fanen panelet åpnes på.
   *
   * Den som kommer tilbake etter å ha målt inn et kalibreringspunkt, skal se
   * kalibreringen igjen — ikke lete seg fram til den på nytt.
   */
  startfane: InnstillingerFane

  // Framdrift
  steg: ControlState[]
  antall: Record<ControlState, number>
  onEndreSteg: (steg: ControlState[]) => void
  /** Kontrolltrinnene som skal gjøres av en annen, se lib/annen.ts. */
  kontrollAvAnnen: ControlState[]
  onEndreKontrollAvAnnen: (krav: ControlState[]) => void

  // Oppgaver
  /** Oppgavene laget gir hverandre på hvert trinn, se lib/oppgaver.ts. */
  oppgaver: Oppgave[]
  onNyOppgave: (trinn: ControlState, tekst: string) => void
  onEndreOppgave: (oppgave: Oppgave, tekst: string) => void
  onFjernOppgave: (id: string) => void
  /**
   * Avgrenser et sjekkpunkt til et slag post eller en tagg, se
   * `Oppgave.gjelder` og `Oppgave.tagg`. Begge tomme: alle poster.
   */
  onGjelderOppgave?: (oppgave: Oppgave, avgrensning: Avgrensning) => void
  /** Taggene som er kjent i arrangementet, se lib/tagger.ts. */
  kjenteTagger?: string[]
  /** Sann for den som bare har innsyn: oppgavene deles med laget, og kan da bare leses. */
  bareLes?: boolean

  // Kart: påtrykk
  paatrykk: Paatrykk
  /** Utskriftsmålestokken løypefila oppgir, når den gjør det. */
  paatrykkFraFil?: number
  /** Hvordan løypefila vil ha symbolene målt opp, når den sier det. */
  symbolstørrelseFraFil?: PaatrykkModus
  /** Kartnormen løypefila er satt opp etter, når den sier det. */
  kartnormFraFil?: Kartnorm
  /** Egne størrelser løypefila har, når den har det. */
  størrelserFraFil?: Symbolstørrelser
  /** Navnet på løypefila, slik brukeren kjenner den igjen. */
  løypefilnavn?: string
  onEndrePaatrykk: (neste: {
    utskriftsmålestokk?: number
    modus?: PaatrykkModus
    norm?: Kartnorm
    størrelser?: Symbolstørrelser
    strekluft?: number
    nummeromriss?: number
  }) => void
  onNullstillPaatrykk: () => void
  /**
   * Løypene påtrykket kan stilles inn for hver for seg, med målestokken de
   * har i løypeskjemaet. Uten dem gjelder innstillingene bare alle løypene.
   */
  løyper?: { id: string; navn: string; målestokk?: number }[]
  /** Løypa som velges når panelet åpnes; ellers alle løypene. */
  startløype?: string | null
  /** Lagrer det én løype har for seg selv; `undefined` slipper det. */
  onEndrePaatrykkLøype?: (løypeId: string, neste: PaatrykkLøype | undefined) => void

  // Kart: kalibrering
  calPoints: CalibrationPoint[]
  mapScale: number
  georefFraKart: ProjectedGeoref | null
  brukerEgenKalibrering: boolean
  /** Poster som er dratt på plass oppå georefereringen, hvis noen er det. */
  justering: Justering | undefined
  /** Hva justeringen gjør med kartfilas egne tall, se KalibreringSeksjon. */
  justeringsavvik: Justeringsavvik | null
  /** Om postene i det hele tatt kan dras på plass, se KalibreringSeksjon. */
  kanJustere: boolean
  gpsAccuracy: number | null
  /** Kartets diagonal i meter, se KalibreringSeksjon. */
  kartDiagonalM?: number | null
  /**
   * Midt i en kalibrering: panelet åpnes rett på kalibreringen, ikke på
   * kartpåtrykket øverst, så punktene og lagreknappen er det første man ser.
   */
  visKalibrering?: boolean
  /** Om punktene i lista ikke er lagret som kalibrering, se KalibreringSeksjon. */
  kalibreringUlagret?: boolean
  /** Om appen har en georeferering nå, se KalibreringSeksjon. */
  harGeoref?: boolean
  /** Kartet oppå flyfotoet, se KalibreringSeksjon og OverleggDialog. */
  onVisOverlegg?: (utkast: Georef | null) => void
  onStartPick: () => void
  onStartKartpick: () => void
  onStartJustering: () => void
  onFjernJustering: () => void
  onFjernCalPoint: (index: number) => void
  onLagreGeoref: (georef: Georef) => void
  onNullstillGeoref: () => void

  // Sikkerhet
  strengModus: boolean
  onEndreStrengModus: (på: boolean) => void
  /** Løypeleggeren krever koden av alle, se lib/trinnoppsett.ts. */
  strengForAlle?: boolean
  onEndreStrengForAlle?: (på: boolean) => void
  /** Om brukeren kan endre det laget deler: trinnene, kravene og streng for alle. */
  kanEndreTrinn?: boolean

  onClose: () => void
  /**
   * Hvilket område i appen innstillingene åpnes fra. Feltarbeidet får trinnene,
   * sjekklistene og streng modus, kartet får kalibreringen og utskriften får
   * påtrykket — hver for seg, uten faner til de andres innstillinger. Uten
   * omfang vises alt.
   */
  omfang?: InnstillingerOmfang
}

export type InnstillingerOmfang = 'felt' | 'kart' | 'utskrift'

const OMFANG: Record<
  InnstillingerOmfang,
  { tittel: string; faner: InnstillingerFane[] }
> = {
  felt: { tittel: 'Trinn og sjekklister', faner: ['framdrift', 'oppgaver', 'sikkerhet'] },
  kart: { tittel: 'Kalibrering', faner: ['kart'] },
  utskrift: { tittel: 'Kartpåtrykk', faner: ['kart'] },
}

/**
 * Alt som stilles inn per arrangement, på ett sted.
 *
 * Innstillingene lå spredt før: trinnene bak en knapp i postlista, målestokken
 * i toppbaren, kalibreringen på kartet og streng modus helt ute på
 * startskjermen. Felles for dem er at de settes én gang når arrangementet
 * legges inn, og sjelden røres siden — og da er det bedre å ha ett sted å lete
 * enn fire knapper som hver ser ut som noe man kan komme til å trykke på i
 * skogen.
 *
 * Alt lagres når det trykkes. Unntaket er kalibreringen, som har sin egen
 * lagreknapp fordi den er en måling, se `KalibreringSeksjon`.
 */
export function InnstillingerDialog({
  eventTitle,
  startfane,
  steg,
  antall,
  onEndreSteg,
  kontrollAvAnnen,
  onEndreKontrollAvAnnen,
  oppgaver,
  onNyOppgave,
  onEndreOppgave,
  onFjernOppgave,
  bareLes,
  paatrykk,
  paatrykkFraFil,
  symbolstørrelseFraFil,
  kartnormFraFil,
  størrelserFraFil,
  løypefilnavn,
  onEndrePaatrykk,
  onNullstillPaatrykk,
  løyper = [],
  startløype = null,
  onEndrePaatrykkLøype,
  calPoints,
  mapScale,
  georefFraKart,
  brukerEgenKalibrering,
  justering,
  justeringsavvik,
  kanJustere,
  gpsAccuracy,
  kartDiagonalM,
  visKalibrering = false,
  kalibreringUlagret = false,
  harGeoref = false,
  onVisOverlegg,
  onStartPick,
  onStartKartpick,
  onStartJustering,
  onFjernJustering,
  onFjernCalPoint,
  onLagreGeoref,
  onNullstillGeoref,
  strengModus,
  onEndreStrengModus,
  strengForAlle = false,
  onEndreStrengForAlle,
  kanEndreTrinn = true,
  onGjelderOppgave,
  kjenteTagger,
  onClose,
  omfang,
}: InnstillingerDialogProps) {
  /** Trinnet sjekklista skal åpnes på, når man kommer fra trinnlista. */
  const [sjekklistefokus, setSjekklistefokus] = useState<ControlState | null>(null)
  const faner = omfang
    ? OMFANG[omfang].faner
    : (Object.keys(FANENAVN) as InnstillingerFane[])
  const tittel = omfang ? OMFANG[omfang].tittel : 'Innstillinger'
  const [fane, setFane] = useState<InnstillingerFane>(
    faner.includes(startfane) ? startfane : faner[0]!,
  )
  const kalibrering = useRef<HTMLHeadingElement | null>(null)
  /** Løypa påtrykket stilles inn for, eller `null` for alle løypene. */
  const [påtrykkLøype, settPåtrykkLøype] = useState<string | null>(
    startløype && løyper.some((l) => l.id === startløype) ? startløype : null,
  )
  const valgtLøype = påtrykkLøype ? løyper.find((l) => l.id === påtrykkLøype) : undefined
  const medEgne = løyper.filter((l) => harEgetPaatrykk(paatrykk, l.id))
  useEffect(() => {
    if (visKalibrering) kalibrering.current?.scrollIntoView({ block: 'start' })
    // Bare når panelet åpnes: man skal kunne rulle fritt etterpå.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog innstillinger"
        role="dialog"
        aria-label={`${tittel} for ${eventTitle}`}
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onClose} />
        <h2>{tittel}</h2>

        {faner.length > 1 && (
        <div className="faner topp" role="tablist" aria-label={tittel}>
          {faner.map((f) => (
            <button
              key={f}
              role="tab"
              aria-current={fane === f}
              aria-selected={fane === f}
              onClick={() => setFane(f)}
            >
              <span>{FANENAVN[f]}</span>
            </button>
          ))}
        </div>
        )}

        <div className="innstillingsflate">
          {fane === 'framdrift' && (
            <StegSeksjon
              steg={steg}
              antall={antall}
              onEndre={onEndreSteg}
              kontrollAvAnnen={kontrollAvAnnen}
              onEndreKontrollAvAnnen={onEndreKontrollAvAnnen}
              oppgaver={oppgaver}
              onSjekkliste={(trinn) => {
                setSjekklistefokus(trinn)
                setFane('oppgaver')
              }}
              kanEndre={kanEndreTrinn}
            />
          )}

          {fane === 'oppgaver' && (
            <>
              {bareLes && (
                <p className="hjelp" role="note">
                  Du har innsyn: oppgavene kan leses, men ikke endres.
                </p>
              )}
              <BareLes på={bareLes}>
                <OppgaveSeksjon
                  oppgaver={oppgaver}
                  steg={steg}
                  onNy={onNyOppgave}
                  onEndre={onEndreOppgave}
                  onGjelder={onGjelderOppgave}
                  kjenteTagger={kjenteTagger}
                  onFjern={onFjernOppgave}
                  fokus={sjekklistefokus}
                />
              </BareLes>
            </>
          )}

          {fane === 'kart' && (
            <>
              {omfang !== 'kart' && (<>
              {!omfang && <h3>Kartpåtrykk</h3>}
              {omfang === 'utskrift' && (
                <p className="hjelp">
                  Gjelder hele arrangementet: kartet i appen, løypeleggeren og
                  utskriften. Dette er det ene stedet normen og størrelsene
                  settes — for alle løypene, eller for én løype om gangen, slik
                  at strekbredden kan tilpasses en løype i en annen målestokk.
                  Målestokken for en enkelt løype settes i løypeskjemaet, og
                  for et enkelt ark i utskriften. Lagrede innstillinger under
                  «Trykk» i Utskrift husker normen og størrelsene, og en
                  utgave av en løype kan tegnes med dem.
                </p>
              )}
              {onEndrePaatrykkLøype && løyper.length > 0 && (
                <div className="felt">
                  <label htmlFor="paatrykk-gjelder">Gjelder</label>
                  <select
                    id="paatrykk-gjelder"
                    value={påtrykkLøype ?? ''}
                    onChange={(e) => settPåtrykkLøype(e.target.value || null)}
                  >
                    <option value="">Alle løyper</option>
                    {løyper.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.navn}
                        {l.målestokk ? ` (${målestokkTekst(l.målestokk)})` : ''}
                        {harEgetPaatrykk(paatrykk, l.id) ? ' — egne innstillinger' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {valgtLøype && onEndrePaatrykkLøype ? (
                (() => {
                  const felles: Paatrykk = {
                    ...paatrykk,
                    utskriftsmålestokk: valgtLøype.målestokk ?? paatrykk.utskriftsmålestokk,
                  }
                  return (
                    <PaatrykkSeksjon
                      key={valgtLøype.id}
                      paatrykk={forLøype(felles, valgtLøype.id)}
                      størrelserFraFil={felles.størrelser}
                      løype={{
                        navn: valgtLøype.navn,
                        felles,
                        egenMålestokk: valgtLøype.målestokk !== undefined,
                      }}
                      onEndre={(neste) => {
                        const { utskriftsmålestokk: _, ...egen } = neste
                        onEndrePaatrykkLøype(
                          valgtLøype.id,
                          Object.keys(egen).length > 0 ? egen : undefined,
                        )
                      }}
                      onReset={() => onEndrePaatrykkLøype(valgtLøype.id, undefined)}
                    />
                  )
                })()
              ) : (
                <>
                  <PaatrykkSeksjon
                    key="alle"
                    paatrykk={paatrykk}
                    fraFil={paatrykkFraFil}
                    modusFraFil={symbolstørrelseFraFil}
                    normFraFil={kartnormFraFil}
                    størrelserFraFil={størrelserFraFil}
                    filnavn={løypefilnavn}
                    onEndre={onEndrePaatrykk}
                    onReset={onNullstillPaatrykk}
                  />
                  {onEndrePaatrykkLøype && medEgne.length > 0 && (
                    <div className="hjelp">
                      <p>
                        {medEgne.length === 1 ? 'Én løype har' : `${medEgne.length} løyper har`}{' '}
                        egne innstillinger, som går foran dette:{' '}
                        {medEgne.map((l) => l.navn).join(', ')}.
                      </p>
                      <div className="knapperad">
                        <button
                          onClick={() => {
                            for (const l of medEgne) onEndrePaatrykkLøype(l.id, undefined)
                          }}
                        >
                          Bruk dette i alle løypene
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              </>)}

              {omfang !== 'utskrift' && (<>
              {!omfang && <h3 ref={kalibrering}>Kalibrering</h3>}
              <KalibreringSeksjon
                points={calPoints}
                mapScale={mapScale}
                fromMap={georefFraKart}
                usingManual={brukerEgenKalibrering}
                justering={justering}
                avvik={justeringsavvik}
                kanJustere={kanJustere}
                gpsAccuracy={gpsAccuracy}
                kartDiagonalM={kartDiagonalM}
                ulagret={kalibreringUlagret}
                harGeoref={harGeoref}
                onVisOverlegg={onVisOverlegg}
                onStartPick={onStartPick}
                onStartKartpick={onStartKartpick}
                onStartJustering={onStartJustering}
                onFjernJustering={onFjernJustering}
                onRemove={onFjernCalPoint}
                onSave={onLagreGeoref}
                onClear={onNullstillGeoref}
              />
              </>)}
            </>
          )}

          {fane === 'sikkerhet' && (
            <>
              <label className="avkryss">
                <input
                  type="checkbox"
                  checked={strengModus || strengForAlle}
                  disabled={strengForAlle}
                  onChange={(e) => onEndreStrengModus(e.target.checked)}
                />
                <span>
                  Streng modus
                  <small>
                    Når du merker en post som satt ut eller kontrollert, skjules
                    koden og du må taste den fra enheten i skogen. Det hindrer at
                    en post blir bekreftet fra skjermen framfor fra stedet — og
                    fanger opp at du står ved feil post, eller at enheten har en
                    annen kode enn løypa.
                  </small>
                </span>
              </label>

              {strengForAlle ? (
                <p className="hjelp">
                  Streng modus kreves av hele klubben i dette arrangementet, og
                  kan ikke slås av her.
                </p>
              ) : (
                <p className="hjelp">
                  Valget gjelder dette arrangementet på denne enheten. De andre
                  i klubben setter sitt eget, om ikke løypeleggeren krever det av
                  alle.
                </p>
              )}

              {onEndreStrengForAlle && kanEndreTrinn && (
                <label className="avkryss" style={{ marginTop: 'var(--rom-3)' }}>
                  <input
                    type="checkbox"
                    checked={strengForAlle}
                    onChange={(e) => onEndreStrengForAlle(e.target.checked)}
                  />
                  <span>
                    Krev streng modus av hele klubben
                    <small>
                      Alle må taste koden fra enheten når en post merkes som
                      satt ut eller kontrollert. Deles med klubben sammen med
                      trinnene.
                    </small>
                  </span>
                </label>
              )}
            </>
          )}
        </div>

        <div className="knapperad fyll">
          <button className="primar" onClick={onClose}>
            Lukk
          </button>
        </div>
      </div>
    </div>
  )
}
