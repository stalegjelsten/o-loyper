import { BareLes } from './BareLes'
import { Dialog } from './Dialog'
import { Check, ChevronDown, MessageSquare, NotebookPen, Pencil, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BOX_ORDER,
  KOLONNE_KORT,
  KOLONNE_NAVN,
  describeControl,
} from '../lib/iof'
import {
  beskrivelseNøkkel,
  erLikBeskrivelse,
  foreslaBeskrivelse,
  type BeskrivelsesForslag,
  type Kartindeks,
} from '../lib/kartgjenkjenning'
import { KIND_LABEL, endretKode, erEndretBeskrivelse, visningskode } from '../lib/control'
import { nummerIListe } from '../lib/etikett'
import { beskrivPost } from '../lib/merking'
import {
  STATE_LABEL,
  STEG,
  angreTekst,
  forrigeSteg,
  merkTekst,
  nesteSteg,
  oppgaveTekst,
  trinnFørProblem,
} from '../lib/status'
import { kreverAnnen, påminnelse } from '../lib/annen'
import {
  OPPGAVE_OVERSKRIFT,
  avkryssetAv,
  erAvkrysset,
  forTrinn,
  gjenstår,
  gjenstårTekst,
  postinfo,
  sjekklisteTrinn,
  type Oppgave,
  type Postinfo,
} from '../lib/oppgaver'
import { erViktigTagg, harTagg, rensTagg, taggerPå, type Gjøremål } from '../lib/tagger'
import { Taggmerker } from './Taggmerker'
import { mineTrinn, tildeltTil } from '../lib/tildeling'
import { erNotat, preview, type Annotation } from '../lib/annotations'
import { norskDato } from '../lib/eksport'
import { brukerEnheter, type Postmarkering } from '../lib/postmarkering'
import { enheterPå } from '../lib/postoversikt'
import { kreverKode } from '../lib/streng'
import { KodeDialog } from './KodeDialog'
import { ArkHank } from './Ark'
import { Symbol, SymbolPicker } from './SymbolPicker'
import type {
  Control,
  ControlState,
  ControlStatus,
  DescriptionBox,
  DescriptionEntry,
  Utført,
  EventData,
} from '../lib/types'

/**
 * Kravet om at kontrollen gjøres av en annen, slik panelet trenger det.
 *
 * Samlet i ett objekt framfor som fire løse props: de hører sammen, de brukes
 * bare sammen, og panelet har fra før nok enkeltverdier å holde styr på.
 */
export interface AnnenKrav {
  /** Trinnene arrangementet vil ha en annen på, se lib/annen.ts. */
  krav: ControlState[]
  /** Din egen signatur, som er det sammenlikningen går på. */
  signatur?: string
  /** Hvor mange ganger kravet er trykket forbi i dette arrangementet. */
  forbi: number
  /** Ett trykk forbi til. */
  onForbi: () => void
  /** Slår kravet av for dette trinnet, resten av arrangementet. */
  onSlåAv: (trinn: ControlState) => void
  /** Usann for den som ikke kan endre lagets trinnoppsett: da tilbys ikke veien ut. */
  kanSlåAv?: boolean
}

/** Neste post etter en avkryssing, se `ControlSheetProps.finnNeste`. */
export interface Nestepost {
  id: string
  /** Koden slik den står i lista. */
  kode: string
  /** Meter dit fra der du står, når det er kjent. */
  avstand: number | null
}

/** Om «Mer» i postpanelet er åpen, husket på enheten. */
const MER_NØKKEL = 'postpanel.mer'

function lestMer(): boolean | null {
  try {
    const v = localStorage.getItem(MER_NØKKEL)
    return v === null ? null : v === '1'
  } catch {
    return null
  }
}

export interface ControlSheetProps {
  control: Control
  /** Arrangementet, så merking og avstand til mål kan stå i beskrivelsen. */
  event?: EventData
  /** Klype-O: hva posten er med på, som «Heng ut 6 klyper (Lang)». */
  klyper?: string[]
  /** Romindeks over OCAD-kartdetaljene, til forslag for postbeskrivelse. */
  kartindeks?: Kartindeks
  status: ControlStatus | undefined
  /** Løpenumrene i valgt løype, hvis posten inngår i en: flere når løypa er innom den flere ganger eller er gaflet. */
  numre?: readonly number[]
  /** Trinnene arrangementet bruker, i rekkefølge. Se lib/status.ts. */
  steg: ControlState[]
  /** Oppgavene laget gir hverandre på hvert trinn, se lib/oppgaver.ts. */
  oppgaver: Oppgave[]
  /** Kommentarene og notatene som hører til denne posten. */
  annotations: Annotation[]
  moved: boolean
  moveMode: boolean
  /**
   * Krev at koden tastes før posten merkes utsatt eller kontrollert.
   * Se lib/streng.ts.
   */
  strengModus: boolean
  /** Hva som står ute på postene, se lib/postmarkering.ts. */
  postmarkering?: Postmarkering | null
  /** Om kontrollen skal gjøres av en annen enn den som gjorde arbeidet. */
  annenKrav: AnnenKrav
  /**
   * Navnene appen har sett i dette arrangementet, til tildelingen.
   *
   * Det finnes ingen brukerliste, se `kjenteNavn` i lib/tildeling.ts — dette er
   * forslagene, ikke en begrensning. Et nytt navn kan alltid tastes.
   */
  kjenteNavn: string[]
  /** Gir et trinn på denne posten til noen, eller frigir det med `undefined`. */
  onTildel: (trinn: ControlState, navn: string | undefined) => void
  onToggleMove: () => void
  onResetPosition: () => void
  /** Ny status. `kode` følger med når enheten viste seg å ha en annen kode. */
  onSetState: (state: ControlState, kode?: string) => void
  onEditDescriptions: (descriptions: DescriptionEntry[]) => void
  /** Tar bort beskrivelsen rettet i felt, så løypefilas gjelder igjen. */
  onResetDescriptions: () => void
  /** Ny postkode, eller undefined for å gå tilbake til løypefilas. */
  onEditCode: (code: string | undefined) => void
  /** Endrer utstyret posten trenger: antall enheter, stativ eller fot. */
  onUtstyr: (endring: { enheter?: number; stativ?: boolean }) => void
  /** Huker en oppgave av eller av igjen på denne posten. */
  onAvkryss: (oppgaveId: string, på: boolean) => void
  /** Taggene som er kjent i arrangementet, til valgene. Se lib/tagger.ts. */
  kjenteTagger?: string[]
  /** Setter en tagg på posten eller tar den av. Uten: taggene kan bare leses. */
  onTagg?: (navn: string, på: boolean, ordnes?: boolean) => void
  /** Taggene på posten som er noe som må ordnes før løpet. */
  gjøremål?: Gjøremål[]
  /** Merker et gjøremål som ordnet, eller åpner det igjen. */
  onOrdnet?: (navn: string, ordnet: boolean) => void
  /**
   * Et sjekkpunkt som bare gjelder denne posten (`Oppgave.post`). Uten: de
   * kan leses, men ikke skrives eller fjernes herfra.
   */
  onNyttSjekkpunkt?: (trinn: ControlState, tekst: string) => void
  onFjernSjekkpunkt?: (id: string) => void
  /** Skriver en ny kommentar eller et nytt notat på posten. */
  onNyLapp: (type: 'kommentar' | 'notat', text: string) => void
  /** Åpner en av postens lapper i kommentarpanelet. */
  onOpenLapp: (id: string) => void
  /** Bytter til forrige (-1) eller neste (1) post i gjeldende visning. */
  onByttPost?: (steg: -1 | 1) => void
  /** «Alt sjekket»: huker av flere sjekkpunkter i ett trykk. */
  onAvkryssAlle: (oppgaveIder: string[]) => void
  /** Avstanden hit fra der du står, i meter, når GPS-en og kartet gir den. */
  avstand?: number | null
  /**
   * Posten det er naturlig å gå til etter at denne er tatt til `trinn`: den
   * nærmeste som venter på det samme. Uten: kvitteringen står alene.
   */
  finnNeste?: (trinn: ControlState) => Nestepost | null
  /** Åpner en annen post i panelet, se `finnNeste`. */
  onGåTil?: (controlId: string) => void
  /**
   * Om «Mer» står åpen når ingen har valgt noe annet. På en bred skjerm er
   * det plass, og det er der postbeskrivelsene rettes; i skogen er det
   * avkryssingen som teller.
   */
  åpenMer?: boolean
  /**
   * Sann for den som bare har innsyn i arrangementet: alt vises, ingenting kan
   * føres. Serveren ville avvist det, se `KREVER` i `server/src/api.ts`.
   */
  bareLes?: boolean
  onClose: () => void
  /** Rapporterer panelets høyde, så kartet kan sentrere posten over det. */
  onHeight?: (px: number) => void
}

export function ControlSheet({
  control,
  event,
  klyper = [],
  kartindeks,
  status,
  numre,
  steg,
  oppgaver,
  annotations,
  moved,
  moveMode,
  strengModus,
  postmarkering,
  annenKrav,
  kjenteNavn,
  onTildel,
  onToggleMove,
  onResetPosition,
  onSetState,
  onEditDescriptions,
  onResetDescriptions,
  onEditCode,
  onUtstyr,
  onAvkryss,
  kjenteTagger = [],
  onTagg,
  gjøremål = [],
  onOrdnet,
  onNyttSjekkpunkt,
  onFjernSjekkpunkt,
  onNyLapp,
  onOpenLapp,
  onByttPost,
  onAvkryssAlle,
  avstand,
  finnNeste,
  onGåTil,
  åpenMer,
  bareLes,
  onClose,
  onHeight,
}: ControlSheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  /** Avkryssingen som venter på at koden tastes, i streng modus. */
  const [venter, setVenter] = useState<ControlState | null>(null)
  /**
   * Avkryssingen som venter på at du bekrefter at du kontrollerer eget arbeid.
   *
   * Oppføringen følger med: påminnelsen skal si når du gjorde arbeidet, og et
   * tidspunkt gjør den til en opplysning framfor en irettesettelse.
   */
  const [bekreft, setBekreft] = useState<{
    mål: ControlState
    arbeidet: Utført
  } | null>(null)
  /**
   * Avkryssingen som venter på sjekklista.
   *
   * Bare trinnet står her, ikke oppgavene: hakkene settes på statusen med én
   * gang de trykkes, og dialogen leser dem derfra. Hadde den hatt sin egen
   * kopi, ville et hakk satt i dialogen vært borte om telefonen låste seg
   * midt i — og det er akkurat den avkryssingen man har gått lengst for.
   */
  const [sjekker, setSjekker] = useState<ControlState | null>(null)
  /**
   * Trinnet posten nettopp ble tatt til herfra, til kvitteringen.
   *
   * Uten den ser panelet likt ut før og etter et trykk i sollys, og den som
   * står med hansker på, trykker en gang til for sikkerhets skyld.
   */
  const [kvittert, setKvittert] = useState<ControlState | null>(null)
  /** Åpen når problemet skal beskrives, før posten merkes. */
  const [melder, setMelder] = useState(false)
  const [problemtekst, setProblemtekst] = useState('')
  /** Åpen når et annet trinn enn det neste skal velges. */
  const [velgerTrinn, setVelgerTrinn] = useState(false)
  const [mer, setMer] = useState(() => lestMer() ?? åpenMer ?? false)
  const vekslMer = () =>
    setMer((v) => {
      try {
        localStorage.setItem(MER_NØKKEL, v ? '0' : '1')
      } catch {
        // Uten lagring gjelder valget til panelet lukkes.
      }
      return !v
    })

  // Byttes posten ut under panelet, hører hverken en påbegynt kodesjekk eller
  // en påminnelse lenger til: de gjaldt en annen post, og en kode som er tastet
  // skal ikke kunne følge med videre.
  useEffect(() => {
    setVenter(null)
    setBekreft(null)
    setSjekker(null)
    setKvittert(null)
    setMelder(false)
    setProblemtekst('')
    setVelgerTrinn(false)
  }, [control.id])

  // Hurtigtaster i vanlig controlcheck-modus for rask navigering mellom poster
  // og lukking av panelet. Kolonnetastene (C–H og 1–3) håndteres i DescriptionGrid.
  useEffect(() => {
    const lytter = (e: KeyboardEvent) => {
      if (e.defaultPrevented || iSkrivefelt(e.target)) return
      if (venter || bekreft || sjekker || document.querySelector('.overlegg')) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      // På norsk tastatur ligger [ og ] bak ⌥ / AltGr.
      if (onByttPost && (k === '[' || k === ']') && (!mod || e.altKey)) {
        e.preventDefault()
        onByttPost(k === '[' ? -1 : 1)
        return
      }
      if (mod || e.altKey) return
      if (k === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (onByttPost && !e.shiftKey && k === 'p') {
        e.preventDefault()
        onByttPost(-1)
      } else if (onByttPost && !e.shiftKey && k === 'n') {
        e.preventDefault()
        onByttPost(1)
      }
    }
    window.addEventListener('keydown', lytter)
    return () => window.removeEventListener('keydown', lytter)
  }, [venter, bekreft, sjekker, onClose, onByttPost])

  // Panelet endrer høyde når beskrivelsen redigeres eller et notat skrives, og
  // kartet må vite om det for å holde posten synlig.
  useEffect(() => {
    const el = panelRef.current
    if (!el || !onHeight) return
    const observer = new ResizeObserver(() =>
      onHeight(el.getBoundingClientRect().height),
    )
    observer.observe(el)
    onHeight(el.getBoundingClientRect().height)
    return () => {
      observer.disconnect()
      onHeight(0)
    }
  }, [onHeight])

  const descriptions = status?.descriptions ?? control.descriptions
  const posisjonX = status?.adjusted?.x ?? control.x
  const posisjonY = status?.adjusted?.y ?? control.y
  const forslag = useMemo(
    () =>
      control.kind === 'normal'
        ? foreslaBeskrivelse(kartindeks, { x: posisjonX, y: posisjonY })
        : [],
    [kartindeks, control.kind, posisjonX, posisjonY],
  )
  const state = status?.state ?? 'planlagt'
  // Veien videre og ett skritt tilbake, langs arrangementets egen stige. Den
  // store knappen er den man trykker gang på gang ute i skogen; hele stigen
  // står i raden over, for den som skal rette opp noe eller hoppe et trinn.
  const neste = nesteSteg(state, steg)
  const forrige = forrigeSteg(state, steg)

  const kode = visningskode(control, status)
  /** Det sjekklista avgrenses etter: slaget, posten og taggene, se lib/oppgaver.ts. */
  const info = postinfo(control, status)
  const tagger = taggerPå(status)

  /**
   * Krysser av — eller spør om noe først.
   *
   * To ting kan komme imellom, i denne rekkefølgen: om kontrollen skulle vært
   * en annens, se lib/annen.ts, og om koden må tastes, se lib/streng.ts.
   *
   * Bare på vei framover. Streng modus er der for å hindre at noe blir bekreftet
   * uten at noen har vært på stedet, og å ta tilbake en avkryssing bekrefter
   * ingenting — den som ser at kontrollen ikke var gjort likevel, skal ikke måtte
   * tilbake til posten for å rette det. Problem går utenom av samme grunn: det
   * ville vært bakvendt å kreve at man står ved posten for å si fra om at noe er
   * galt med den.
   */
  /** Fører trinnet, og kvitterer når det var et skritt fram. */
  const sett = (mål: ControlState) => {
    const framover =
      state !== 'problem' && STEG.indexOf(mål) > STEG.indexOf(state)
    onSetState(mål)
    setKvittert(framover ? mål : null)
  }

  const merk = (mål: ControlState) => {
    const framover = STEG.indexOf(mål) > STEG.indexOf(state)
    if (!framover) return sett(mål)
    // Spørsmålet om du i det hele tatt bør gjøre dette kommer før beviset på
    // at du står her: koden er dokumentasjon på en kontroll, og det er lite
    // vits i å taste den for en kontroll som skulle vært en annens.
    const arbeidet = kreverAnnen(mål, status, annenKrav.signatur, annenKrav.krav)
    if (arbeidet) setBekreft({ mål, arbeidet })
    else etterAnnen(mål)
  }

  /**
   * Sjekklista, når påminnelsen er unnagjort.
   *
   * Står mellom de to andre med vilje. Spørsmålet om du i det hele tatt bør
   * gjøre dette kommer først; så det du skulle gjøre mens du står her, mens du
   * ennå står her; og til slutt koden, som er beviset på at du gjorde det.
   */
  const etterAnnen = (mål: ControlState) => {
    if (gjenstår(oppgaver, status, mål, info).length > 0) setSjekker(mål)
    else gåVidere(mål)
  }

  /** Veien videre når spørsmålene er unnagjort: kodesjekken, så avkryssingen. */
  const gåVidere = (mål: ControlState) => {
    if (kreverKode(mål, kode, strengModus)) setVenter(mål)
    else sett(mål)
  }

  /**
   * Påminnelsen som gjelder den store knappen akkurat nå.
   *
   * Regnes ut for seg, ikke bare inne i `merk`: knappen skal dempes og si fra
   * *før* den trykkes. En knapp som ser vanlig ut og så protesterer, er en
   * knapp man trykker to ganger.
   */
  const nesteAnnen = neste
    ? kreverAnnen(neste, status, annenKrav.signatur, annenKrav.krav)
    : null

  /** Sjekklista som gjelder nå, og hvor mye av den som står igjen. */
  const sjekkTrinn = sjekklisteTrinn(state, steg, oppgaver, info)
  const nesteIgjen = neste ? gjenstår(oppgaver, status, neste, info) : []

  /**
   * Melder problemet. Teksten blir en kommentar på posten: det er den som
   * skal ordne det, som trenger å vite hva som er galt, og en rød prikk uten
   * et ord sender noen ut i skogen for å finne det ut.
   */
  const meldProblem = () => {
    const tekst = problemtekst.trim()
    sett('problem')
    if (tekst) onNyLapp('kommentar', tekst)
    setMelder(false)
    setProblemtekst('')
  }

  const harTildeling = steg.some((s) => tildeltTil(status, s))
  const tildeling = (
    <Tildeling
      key={`tildeling-${control.id}`}
      status={status}
      steg={steg}
      signatur={annenKrav.signatur}
      kjenteNavn={kjenteNavn}
      onTildel={onTildel}
    />
  )
  // Kvitteringen gjelder så lenge posten står der trykket satte den.
  const kvittering = kvittert && kvittert === state ? kvittert : null
  const nestePost = kvittering ? (finnNeste?.(kvittering) ?? null) : null

  return (
    <div
      className="panel"
      ref={panelRef}
      role="dialog"
      aria-label={`Post ${control.code ?? ''}`}
    >
      <ArkHank onClose={onClose} />
      <div className="panel-topp">
        {/* Nøkkelen på posten, her og på de tre andre under som holder et
            utkast: panelet blir stående når en annen post velges, og uten den
            fulgte en halvskrevet kode, kommentar eller tildeling med over på
            den nye posten — der «Lagre» satte den. Hver sin nøkkel: tre av dem
            er søsken, og like nøkler der lar den gamle bli stående. */}
        <Postkode
          key={`postkode-${control.id}`}
          control={control}
          status={status}
          onEditCode={bareLes ? undefined : onEditCode}
        />
        <span className="panel-rolle">
          {numre?.length && control.kind === 'normal'
            ? `${nummerIListe(numre)}. post`
            : KIND_LABEL[control.kind]}
          {moved ? ' · flyttet' : ''}
        </span>
        <button className="panel-lukk" onClick={onClose} aria-label="Lukk">
          <X aria-hidden="true" />
        </button>
      </div>

      <p className="beskrivelse">
        {event
          ? beskrivPost(event, control, descriptions)
          : describeControl(descriptions, control.kind)}
        {/* Avstanden hit: svaret på «er det denne jeg står ved?» før noe
            krysses av. */}
        {avstand != null && (
          <span className="panel-avstand">{avstandTekst(avstand)} unna</span>
        )}
      </p>
      {klyper.map((tekst) => (
        <p key={tekst} className="hjelp klypearbeid">
          {tekst}
        </p>
      ))}

      {/* Taggene står framme for alle: meldepost og postvakt er noe den som
          kommer til posten, må vite før noe annet. Endres under «Mer». Et
          gjøremål («Må bygges») merkes som ordnet rett her, av den som gjør det. */}
      <Taggmerker
        tagger={tagger}
        gjøremål={gjøremål}
        onOrdnet={bareLes ? undefined : onOrdnet}
      />

      {bareLes && (
        <p className="hjelp" role="note">
          Du har innsyn: posten kan ses, men ikke føres eller kommenteres.
        </p>
      )}

      <BareLes på={bareLes}>
      <Trinnlinje
        state={state}
        steg={steg}
        åpen={velgerTrinn}
        onVeksl={() => setVelgerTrinn((v) => !v)}
      />
      {velgerTrinn && (
        <Stige
          state={state}
          steg={steg}
          onVelg={(s) => {
            setVelgerTrinn(false)
            merk(s)
          }}
        />
      )}

      {/* Sjekklista står rett over knappen den hører til: man leser, huker av
          og trykker i én bevegelse nedover, uten å rulle fram og tilbake. */}
      {sjekkTrinn && (
        <Sjekkliste
          trinn={sjekkTrinn}
          post={info}
          oppgaver={oppgaver}
          status={status}
          onAvkryss={onAvkryss}
          onAlle={sjekkTrinn === neste ? onAvkryssAlle : undefined}
        />
      )}

      {/* Det man trykker på gang på gang i skogen. Står øverst i panelet og
          fester seg til bunnen når sjekklista er lang, se .panel-handling. */}
      <div className="panel-handling">
        {kvittering && (
          <div className="kvittering" role="status">
            <span className="kvittering-tekst">
              <Check aria-hidden="true" /> {STATE_LABEL[kvittering]}
            </span>
            {nestePost && onGåTil ? (
              <button className="primar" onClick={() => onGåTil(nestePost.id)}>
                Neste: {nestePost.kode}
                {nestePost.avstand != null && ` · ${avstandTekst(nestePost.avstand)}`}
              </button>
            ) : (
              finnNeste && (
                <span className="hjelp">Ingen flere poster venter på dette.</span>
              )
            )}
          </div>
        )}

        {melder ? (
          <div className="problemskjema felt">
            <label htmlFor="problem-tekst">Hva er galt?</label>
            <textarea
              id="problem-tekst"
              rows={2}
              autoFocus
              placeholder="For eksempel: stubben er borte, ingen steder å feste enheten"
              value={problemtekst}
              onChange={(e) => setProblemtekst(e.target.value)}
            />
            <div className="knapperad fyll">
              <button className="fare" onClick={meldProblem}>
                Meld problem
              </button>
              <button
                onClick={() => {
                  setMelder(false)
                  setProblemtekst('')
                }}
              >
                Avbryt
              </button>
            </div>
          </div>
        ) : (
          /* Tre faste plasser, se .statusvalg i styles.css. */
          <div className="statusvalg">
            <button
              disabled={!forrige}
              onClick={() => forrige && sett(forrige)}
            >
              {angreTekst(state)}
            </button>
            {/* Et problem som er ordnet, sender posten tilbake dit den sto,
                ikke til start: se `trinnFørProblem` i lib/status.ts. */}
            <button
              className="fare"
              aria-pressed={state === 'problem'}
              onClick={() =>
                state === 'problem'
                  ? sett(trinnFørProblem(status, steg))
                  : setMelder(true)
              }
            >
              {state === 'problem' ? 'Fjern problem' : 'Problem'}
            </button>
            {/*
              Ett trinn fram. Uten et trinn å gå til står knappen avslått og sier
              hvorfor: en post som er prøveløpt er ferdig, og en post med problem
              skal ordnes framfor å skyves videre — begge er svar den som står ved
              posten trenger, og begge er bedre enn en knapp som er borte.
            */}
            <button
              className={`fram${framFarge(neste, nesteAnnen, nesteIgjen.length)}`}
              disabled={!neste}
              onClick={() => neste && merk(neste)}
            >
              {neste
                ? merkTekst(neste)
                : state === 'problem'
                  ? 'Ordne problemet først'
                  : 'Alle trinn gjort'}
              {/* Skjult for skjermlesere: setningen under knappen sier det
                  samme, og navnet på knappen skal være handlingen alene. */}
              {neste && nesteIgjen.length > 0 && (
                <span className="igjen-merke" aria-hidden="true">
                  {nesteIgjen.length} igjen
                </span>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Påminnelsen står under knappen, ikke bare i bekreftelsen: den som ser
          hvorfor knappen er dempet før hen trykker, slipper å møte en dialog
          hen ikke ba om. Trykket går fortsatt gjennom — dette er en beskjed om
          hva som er meningen, ikke en sperre. Se lib/annen.ts. */}
      {neste && nesteAnnen && (
        <p className="hjelp krav-annen">
          {påminnelse(neste, nårTekst(nesteAnnen.at))}
        </p>
      )}

      {/* Hva som står igjen av sjekklista, i én setning under knappen. */}
      {neste && nesteIgjen.length > 0 && (
        <p className="hjelp krav-oppgaver">
          {gjenstårTekst(nesteIgjen.length, neste)}
        </p>
      )}

      {/* Hvem som krysset av, og når. Selve statusen står i linja over. */}
      {sisteEndring(status) && (
        <p className="hjelp" style={{ marginTop: 'var(--rom-3)' }}>
          {sisteEndring(status)}
        </p>
      )}

      {/* Er noe fordelt, står det framme: det er nettopp det man vil vite
          når man står ved posten og lurer på om den var ens egen. */}
      {harTildeling && tildeling}
      </BareLes>

      <Lapper
        key={`lapper-${control.id}`}
        annotations={annotations}
        onNy={bareLes ? undefined : onNyLapp}
        onOpen={onOpenLapp}
      />

      {/* Det som hører til planleggingen av posten, ikke til runden i skogen:
          beskrivelsen, ringen, ansvaret og utstyret. */}
      <button
        className="mer-knapp"
        aria-expanded={mer || moveMode}
        onClick={vekslMer}
        disabled={moveMode}
      >
        <ChevronDown aria-hidden="true" />
        {mer || moveMode ? 'Mindre' : 'Mer om posten'}
        {!(mer || moveMode) && (
          <small>Postbeskrivelse, flytt ring, tagger, sjekkpunkter, ansvar og utstyr</small>
        )}
      </button>

      {(mer || moveMode) && (
      <BareLes på={bareLes}>
      <div className="panel-mer">
      <DescriptionGrid
        key={`descriptiongrid-${control.id}`}
        descriptions={descriptions}
        forslag={forslag}
        hurtigtaster={bareLes ? undefined : 'full'}
        onChange={onEditDescriptions}
      />

      {!bareLes && erEndretBeskrivelse(control, status) && (
        <div className="knapperad">
          <button onClick={onResetDescriptions}>
            Tilbakestill beskrivelsen
          </button>
        </div>
      )}

      {!bareLes && (
      <p className="hurtigtast-hint">
        Tastatur: <kbd>C</kbd>–<kbd>H</kbd> kolonne · <kbd>⇧C</kbd>–<kbd>H</kbd> tøm
        {forslag.length > 0 && (
          <>
            {' '}· <kbd>1</kbd>–<kbd>{forslag.length}</kbd> forslag
          </>
        )}
        {onByttPost && (
          <>
            {' '}· <kbd>P</kbd>/<kbd>N</kbd> bytt post
          </>
        )}
      </p>

      )}

      {!bareLes && (
      <div className="knapperad flyttrad">
        <button onClick={onToggleMove} aria-pressed={moveMode}>
          {moveMode ? 'Ferdig med flytting' : 'Flytt ring'}
        </button>
        {moved && (
          <button onClick={onResetPosition}>Tilbakestill</button>
        )}
      </div>
      )}

      {moveMode && (
        <p className="hjelp" style={{ marginTop: 0 }}>
          Dra ringen dit posten faktisk står, eller trykk på kartet.
        </p>
      )}

      <Taggvalg
        key={`tagger-${control.id}`}
        tagger={tagger}
        kjente={kjenteTagger}
        onTagg={bareLes ? undefined : onTagg}
      />

      <EgneSjekkpunkter
        key={`egne-${control.id}`}
        controlId={control.id}
        oppgaver={oppgaver}
        steg={steg}
        foreslått={neste ?? state}
        onNy={bareLes ? undefined : onNyttSjekkpunkt}
        onFjern={bareLes ? undefined : onFjernSjekkpunkt}
      />

      {!harTildeling && tildeling}

      {/* Står det ingenting ute, er det heller ikke noe utstyr å ta med. */}
      {postmarkering !== 'ingen' && (
        <Utstyr
          status={status}
          medEnheter={brukerEnheter(postmarkering)}
          onEndre={onUtstyr}
        />
      )}
      </div>
      </BareLes>
      )}

      {bekreft && (
        <AnnenDialog
          mål={bekreft.mål}
          arbeidet={bekreft.arbeidet}
          forbi={annenKrav.kanSlåAv === false ? 0 : annenKrav.forbi}
          onLikevel={() => {
            annenKrav.onForbi()
            const mål = bekreft.mål
            setBekreft(null)
            etterAnnen(mål)
          }}
          onSlåAv={() => {
            const mål = bekreft.mål
            annenKrav.onSlåAv(mål)
            setBekreft(null)
            etterAnnen(mål)
          }}
          onAvbryt={() => setBekreft(null)}
        />
      )}

      {sjekker && (
        <OppgaveDialog
          mål={sjekker}
          post={info}
          oppgaver={oppgaver}
          status={status}
          onAvkryss={onAvkryss}
          onVidere={() => {
            const mål = sjekker
            setSjekker(null)
            gåVidere(mål)
          }}
          onAvbryt={() => setSjekker(null)}
        />
      )}

      {venter && kode && (
        <KodeDialog
          kode={kode}
          handling={merkTekst(venter)}
          onBekreft={(nyKode) => {
            onSetState(venter, nyKode)
            setKvittert(venter)
            setVenter(null)
          }}
          onAvbryt={() => setVenter(null)}
        />
      )}
    </div>
  )
}

/**
 * Fargen på framoverknappen.
 *
 * Utsettingen er grønn fordi det er den som betyr at enheten henger, resten er
 * lilla som ellers i appen. Er det en påminnelse å lese først, faller begge
 * bort: knappen skal se ut som noe man stopper ved, og en grønn knapp under en
 * setning om at dette er en annens jobb, sier to ting samtidig.
 */
function framFarge(
  neste: ControlState | undefined,
  annen: Utført | null,
  igjen: number,
): string {
  if (!neste) return ''
  if (annen) return ' krav-annen'
  // Oppgaver som står igjen demper knappen på samme vis: det er noe å lese
  // først. Fargen sier «stopp litt», ikke «nei» — trykket går fortsatt gjennom.
  if (igjen > 0) return ' krav-oppgaver'
  return neste === 'utsatt' ? ' gronn' : ' primar'
}

/**
 * Klokkeslettet, med dato bare når det ikke var i dag.
 *
 * «Du satte ut denne posten 14:20» er en setning man kjenner igjen. Var det i
 * går, er klokkeslettet alene direkte misvisende, og da må datoen med — men å
 * ha den med bestandig ville gjort den vanlige setningen lengre enn den trenger
 * å være.
 */
function nårTekst(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const klokke = `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`
  const iDag = d.toDateString() === new Date().toDateString()
  return iDag ? klokke : `${norskDato(d)} ${klokke}`
}

/**
 * Påminnelsen om at kontrollen skal gjøres av en annen.
 *
 * Den spør én gang, og den slipper alltid gjennom. En hard sperre ville stoppet
 * en person alene i skogen fra å skrive ned det hen faktisk har gjort, og det
 * er verre enn å mangle en kontrollør: da forsvinner arbeidet ut av appen, og
 * ingen vet hvor postene står.
 *
 * Etter andre gang tilbys veien ut. To ganger er ikke en glipp — det er et lite
 * løp der én person gjør alt — og da skal appen gi seg framfor å stille samme
 * spørsmål på hver eneste post. Valget slår av kravet for dette trinnet, i
 * dette arrangementet, og står i «Trinn og sjekklister» etterpå.
 */
function AnnenDialog({
  mål,
  arbeidet,
  forbi,
  onLikevel,
  onSlåAv,
  onAvbryt,
}: {
  mål: ControlState
  arbeidet: Utført
  forbi: number
  onLikevel: () => void
  onSlåAv: () => void
  onAvbryt: () => void
}) {
  const tilbyAv = forbi >= 2

  return (
    <Dialog label="Kontrollen skal gjøres av en annen" onClose={onAvbryt}>
      <ArkHank onClose={onAvbryt} />
          <h2>{merkTekst(mål)}?</h2>

          <p>{påminnelse(mål, nårTekst(arbeidet.at))}</p>

          <p className="hjelp">
            Den som gjorde arbeidet har allerede sett det hen forventet å se, og
            går forbi det samme igjen. Det er hele grunnen til at trinnet finnes.
          </p>

          {tilbyAv && (
            <p className="hjelp">
              Er dere alene om dette løpet, er det ingen annen å vente på — da er
              det bedre å slå kravet av enn å svare på dette for hver post.
            </p>
          )}

          <div className="knapperad fyll">
            <button className="primar" onClick={onLikevel}>
              {merkTekst(mål)} likevel
            </button>
            {tilbyAv && (
              <button onClick={onSlåAv}>Vi er alene — slå av kravet</button>
            )}
            <button onClick={onAvbryt}>Avbryt</button>
          </div>
    </Dialog>
  )
}

/**
 * Sjekklista for arbeidet som står for tur, med en rute per oppgave.
 *
 * Står under statusknappene, ikke over: knappene skal ligge i ro mens statusen
 * endrer seg, se `.statusvalg` i styles.css. En liste som er fire linjer på ett
 * trinn og én på det neste, ville flyttet dem hver gang noen krysset av.
 *
 * Hakkene settes med én gang de trykkes, framfor å samles opp til noe skal
 * lagres. Ute i skogen blir en telefon lagt i lomma midt i en post, og et hakk
 * som ventet på en Lagre-knapp ville vært borte når den kom opp igjen.
 */
function Sjekkliste({
  trinn,
  post,
  oppgaver,
  status,
  onAvkryss,
  onAlle,
}: {
  trinn: ControlState
  /** Posten, så start, mål og taggene bare får punktene som gjelder dem. */
  post: Postinfo
  oppgaver: Oppgave[]
  status: ControlStatus | undefined
  onAvkryss: (oppgaveId: string, på: boolean) => void
  /** «Alt sjekket». Uten: lista viser det som ble huket av, og kan ikke fylles i ett. */
  onAlle?: (oppgaveIder: string[]) => void
}) {
  const liste = forTrinn(oppgaver, trinn, post)
  if (liste.length === 0) return null
  const igjen = liste.filter((o) => !erAvkrysset(status, o.id))

  return (
    <div className="sjekkliste">
      <div className="sjekkliste-topp">
        <h3>{OPPGAVE_OVERSKRIFT[trinn] ?? STATE_LABEL[trinn]}</h3>
        {/* Ett trykk for den som har sett på alt. Seksti poster med fire
            punkter er 240 trykk ellers, og en liste som koster så mye, blir
            trykket forbi. Hvert punkt kan fortsatt hukes for seg. */}
        {onAlle && igjen.length > 1 && (
          <button onClick={() => onAlle(igjen.map((o) => o.id))}>
            Alt sjekket
          </button>
        )}
      </div>
      <ul>
        {liste.map((o) => {
          const hake = avkryssetAv(status, o.id)
          return (
            <li key={o.id}>
              <label className="avkryss">
                <input
                  type="checkbox"
                  checked={Boolean(hake)}
                  onChange={(e) => onAvkryss(o.id, e.target.checked)}
                />
                <span>
                  {o.tekst}
                  <Kilde oppgave={o} />
                  {/* Hvem som huket av, av samme grunn som `utført` finnes:
                      «hvem så på dette» er hele spørsmålet en kontrollrunde
                      hviler på. Uten navn står det ingenting — en tom
                      signatur er ingen opplysning. */}
                  {hake?.by && <small>Huket av {hake.by}</small>}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * Sjekklista som spørsmål, når noe står igjen og posten skal krysses av.
 *
 * Rutene er med i dialogen framfor bare en oppramsing av det som mangler: den
 * som står ved posten har som regel gjort tingene, men ikke huket av — og da
 * er ett trykk her det riktige svaret, ikke en tur tilbake til panelet.
 *
 * Den slipper alltid gjennom, som påminnelsen om at kontrollen skal gjøres av
 * en annen. En hard sperre ville stoppet den som *ikke kan* gjøre oppgaven —
 * batterileseren ligger hjemme — fra å skrive ned det hen faktisk har gjort, og
 * arbeid som forsvinner ut av appen er verre enn en oppgave ingen huket av.
 */
function OppgaveDialog({
  mål,
  post,
  oppgaver,
  status,
  onAvkryss,
  onVidere,
  onAvbryt,
}: {
  mål: ControlState
  post: Postinfo
  oppgaver: Oppgave[]
  status: ControlStatus | undefined
  onAvkryss: (oppgaveId: string, på: boolean) => void
  onVidere: () => void
  onAvbryt: () => void
}) {
  const liste = forTrinn(oppgaver, mål, post)
  const igjen = liste.filter((o) => !erAvkrysset(status, o.id)).length

  return (
    <Dialog label="Sjekkpunkter som ikke er huket av" onClose={onAvbryt}>
      <ArkHank onClose={onAvbryt} />
          <h2>{merkTekst(mål)}?</h2>

          <p>{gjenstårTekst(igjen, mål)}</p>

          <ul className="sjekkliste dialogliste">
            {liste.map((o) => (
              <li key={o.id}>
                <label className="avkryss">
                  <input
                    type="checkbox"
                    checked={erAvkrysset(status, o.id)}
                    onChange={(e) => onAvkryss(o.id, e.target.checked)}
                  />
                  <span>{o.tekst}</span>
                </label>
              </li>
            ))}
          </ul>

          <div className="knapperad fyll">
            <button className="primar" onClick={onVidere}>
              {igjen > 0 ? `${merkTekst(mål)} likevel` : merkTekst(mål)}
            </button>
            <button onClick={onAvbryt}>Avbryt</button>
          </div>
    </Dialog>
  )
}

/** Avstanden slik den leses i farta: meter under en kilometer, ellers én desimal. */
function avstandTekst(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`
}

/**
 * Hvor langt posten er kommet, på én linje.
 *
 * Stigen som åtte knapper sto her før. Den svarte på «hvor langt er denne
 * kommet», men hver knapp hoppet rett til trinnet, og med hansker var et
 * feiltrykk nok til å sette en post som utsatt. Her er trinnene bare en
 * visning; den som skal hoppe eller rette, åpner dem med «Endre trinn».
 */
function Trinnlinje({
  state,
  steg,
  åpen,
  onVeksl,
}: {
  state: ControlState
  steg: ControlState[]
  åpen: boolean
  onVeksl: () => void
}) {
  const nå = STEG.indexOf(state)
  // `planlagt` er utgangspunktet, ikke et stykke arbeid: det telles ikke.
  const arbeid = steg.filter((s) => s !== 'planlagt')
  const gjort = arbeid.filter((s) => nå >= 0 && STEG.indexOf(s) <= nå).length

  return (
    <div className="trinnlinje">
      <span className={`trinnnavn${state === 'problem' ? ' problem' : ''}`}>
        {STATE_LABEL[state]}
      </span>
      <span
        className="trinnprikker"
        role="img"
        aria-label={`${gjort} av ${arbeid.length} trinn gjort`}
      >
        {arbeid.map((s) => (
          <span
            key={s}
            className={nå >= 0 && STEG.indexOf(s) <= nå ? 'nadd' : ''}
            title={STATE_LABEL[s]}
          />
        ))}
      </span>
      <button className="liten" aria-expanded={åpen} onClick={onVeksl}>
        {åpen ? 'Lukk' : 'Endre trinn'}
      </button>
    </div>
  )
}

/**
 * Hele stigen som en rad, med trinnet posten står på markert.
 *
 * Den store knappen under tar ett trinn av gangen, og det er den man bruker ute
 * i skogen. Denne raden er for de andre gangene: den som har gjort både sjekk og
 * merking i samme slengen skal slippe å trykke seg gjennom trinnene ett etter
 * ett for å si det. Den er også svaret på «hvor langt er denne kommet» —
 * trinnene bak står markert, så det ses uten å telles.
 *
 * Et trinn bakover går rett gjennom, uten kodesjekk, se `merk` over.
 */
function Stige({
  state,
  steg,
  onVelg,
}: {
  state: ControlState
  steg: ControlState[]
  onVelg: (state: ControlState) => void
}) {
  const nå = STEG.indexOf(state)

  return (
    <div className="stige" role="group" aria-label="Framdrift">
      {steg.map((s) => {
        // Problem ligger utenfor stigen, og da er ingen trinn nådd: posten er
        // tatt ut av rekka til noen har ordnet det.
        const nådd = nå >= 0 && STEG.indexOf(s) <= nå
        return (
          <button
            key={s}
            className={`stegknapp${s === state ? ' na' : nådd ? ' nadd' : ''}`}
            aria-pressed={s === state}
            onClick={() => onVelg(s)}
          >
            {STATE_LABEL[s]}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Hvem som har ansvar for hvert trinn på denne posten.
 *
 * Ligger sammenslått til én linje så lenge ingen har fått noe, som er det
 * vanlige: de fleste løp fordeler ingenting, og en post uten tildeling er en
 * post hvem som helst kan ta. Er noe fordelt, står det åpent — det er nettopp
 * det man vil vite når man står ved posten og lurer på om den var ens egen.
 *
 * Selve fordelingen av mange poster gjøres i postoversikten, der man har hele
 * lista foran seg. Dette er stedet for den ene posten man har åpen.
 */
function Tildeling({
  status,
  steg,
  signatur,
  kjenteNavn,
  onTildel,
}: {
  status: ControlStatus | undefined
  steg: ControlState[]
  signatur?: string
  kjenteNavn: string[]
  onTildel: (trinn: ControlState, navn: string | undefined) => void
}) {
  // Trinnene som kan fordeles er arrangementets egne, uten `planlagt`: det er
  // der posten står før noen har rørt den, ikke et stykke arbeid å gi bort.
  const fordelbare = steg.filter((s) => s !== 'planlagt')
  const gitt = fordelbare.filter((s) => tildeltTil(status, s))
  const mine = mineTrinn(status, signatur, steg)

  const [åpen, setÅpen] = useState(false)
  const [trinn, setTrinn] = useState<ControlState>(
    () => fordelbare[0] ?? 'utsatt',
  )
  const [navn, setNavn] = useState('')

  const gi = () => {
    const rent = navn.trim()
    if (!rent) return
    onTildel(trinn, rent)
    setNavn('')
  }

  return (
    <div className="tildeling">
      <div className="utstyr-rad">
        <span>Ansvar</span>
        <button className="liten" onClick={() => setÅpen((v) => !v)}>
          {åpen ? 'Ferdig' : gitt.length > 0 ? 'Endre' : 'Fordel'}
        </button>
      </div>

      {gitt.length === 0 && !åpen && (
        <p className="hjelp" style={{ margin: 0 }}>
          Ingen har fått ansvar for denne posten. Da kan hvem som helst ta den.
        </p>
      )}

      {gitt.map((s) => {
        // Din egen tildeling merkes, og bare når trinnet gjenstår: en post du
        // har prøveløpt er ikke noe som venter på deg lenger.
        const din = mine.includes(s)
        return (
          <div key={s} className={`tildelt-rad${din ? ' din' : ''}`}>
            {/* Oppgaven i bydeform: den er noe som skal gjøres, ikke noe
                som er gjort. Statusen over står i fortid, se
                `OPPGAVE_LABEL` i lib/status.ts. */}
            <span className="tildelt-trinn">{oppgaveTekst(s)}</span>
            <span className="tildelt-navn">
              {tildeltTil(status, s)}
              {din && <span className="din-merke">din</span>}
            </span>
            <button
              className="liten"
              onClick={() => onTildel(s, undefined)}
              aria-label={`Fjern oppgaven «${oppgaveTekst(s)}»`}
            >
              <X aria-hidden="true" />
            </button>
          </div>
        )
      })}

      {åpen && (
        <div className="tildel-skjema">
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
          {/* Fritt felt med forslag, ikke en nedtrekksliste: appen har ingen
              brukerliste, og en prøveløper som ennå ikke har åpnet appen skal
              kunne få postene sine likevel. Se `kjenteNavn` i
              lib/tildeling.ts. */}
          <input
            type="text"
            list="kjente-navn"
            value={navn}
            placeholder="Navn"
            onChange={(e) => setNavn(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && gi()}
            aria-label="Hvem"
          />
          <datalist id="kjente-navn">
            {kjenteNavn.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <button className="primar" onClick={gi} disabled={!navn.trim()}>
            Gi
          </button>
          {signatur && navn.trim() !== signatur && (
            <button className="liten" onClick={() => setNavn(signatur)}>
              Meg
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Utstyret posten trenger.
 *
 * Står i postpanelet framfor i en egen liste fordi svaret oftest kommer mens
 * man er på stedet: det er der man ser at det ikke finnes noe å feste i, eller
 * at to løyper møtes her og trenger hver sin enhet. Tallet leses ut igjen i
 * postoversikten, som er der bilen pakkes fra.
 *
 * Pluss og minus framfor et tallfelt: et tastatur som spretter opp over kartet
 * for å skrive «2» er en dårlig bytte, og med hanske treffer man en knapp
 * lettere enn et felt.
 */
function Utstyr({
  status,
  medEnheter,
  onEndre,
}: {
  status: ControlStatus | undefined
  /** Usann når posten er et merkebånd: da er det ingen enheter å telle. */
  medEnheter: boolean
  onEndre: (endring: { enheter?: number; stativ?: boolean }) => void
}) {
  const enheter = enheterPå(status)

  return (
    <div className="utstyr">
      {medEnheter && (
      <div className="utstyr-rad">
        <span id="enheter-navn">Stemplingsenheter</span>
        <div className="teller" role="group" aria-labelledby="enheter-navn">
          <button
            onClick={() => onEndre({ enheter: Math.max(0, enheter - 1) })}
            disabled={enheter === 0}
            aria-label="Færre stemplingsenheter"
          >
            −
          </button>
          <span className="teller-tall" aria-live="polite">
            {enheter}
          </span>
          <button
            onClick={() => onEndre({ enheter: enheter + 1 })}
            aria-label="Flere stemplingsenheter"
          >
            +
          </button>
        </div>
      </div>
      )}
      <label className="utstyr-rad">
        <span>Trenger stativ eller fot</span>
        <input
          type="checkbox"
          checked={status?.stativ ?? false}
          onChange={(e) => onEndre({ stativ: e.target.checked })}
        />
      </label>
    </div>
  )
}

/**
 * Kommentarene og notatene som hører til posten.
 *
 * Begge deler skrives herfra framfor i kartet, for det er her man står når man
 * har noe å si om posten: lappen havner på postens sted, og trenger ingen
 * plassering i tillegg. Skillet mellom dem er hva de krever av andre — se
 * lib/annotations.ts — og derfor har de hver sin knapp framfor et valg man må
 * ta etterpå.
 */
function Lapper({
  annotations,
  onNy,
  onOpen,
}: {
  annotations: Annotation[]
  /** Uten: lappene kan leses, men ingen ny kan skrives. */
  onNy?: (type: 'kommentar' | 'notat', text: string) => void
  onOpen: (id: string) => void
}) {
  const [skriver, setSkriver] = useState<'kommentar' | 'notat' | null>(null)
  const [tekst, setTekst] = useState('')

  const lagre = () => {
    if (!skriver || !tekst.trim() || !onNy) return
    onNy(skriver, tekst.trim())
    setTekst('')
    setSkriver(null)
  }

  return (
    <div className="lapper">
      {annotations.length > 0 && (
        <ul className="lappeliste">
          {annotations.map((a) => {
            const notat = erNotat(a)
            const løst = !notat && a.status === 'løst'
            return (
              <li key={a.id}>
                <button className="lapperad" onClick={() => onOpen(a.id)}>
                  <span
                    className={`kommentar-ikon${notat ? ' notat' : ''}${løst ? ' løst' : ''}`}
                    aria-hidden="true"
                  >
                    {notat ? <NotebookPen /> : <MessageSquare />}
                  </span>
                  <span className="tekst">
                    {preview(a.text) || (notat ? 'Notat' : 'Kommentar')}
                    <small>
                      {notat ? 'Notat' : løst ? 'Løst' : 'Kommentar'} ·{' '}
                      {a.by ?? 'Ukjent'}
                      {a.replies.length > 0 ? ` · ${a.replies.length} svar` : ''}
                    </small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {!onNy ? null : skriver ? (
        <div className="felt" style={{ marginTop: 'var(--rom-2)' }}>
          <label htmlFor="ny-lapp">
            {skriver === 'kommentar' ? 'Ny kommentar' : 'Nytt notat'}
          </label>
          <textarea
            id="ny-lapp"
            rows={2}
            autoFocus
            placeholder={
              skriver === 'kommentar'
                ? 'Noe som må ordnes — for eksempel: stubben er råtnet bort'
                : 'Noe å huske — for eksempel: hengt litt lavt, sjekk feste'
            }
            value={tekst}
            onChange={(e) => setTekst(e.target.value)}
          />
          <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
            <button className="primar" disabled={!tekst.trim()} onClick={lagre}>
              Lagre
            </button>
            <button
              onClick={() => {
                setTekst('')
                setSkriver(null)
              }}
            >
              Avbryt
            </button>
          </div>
        </div>
      ) : (
        <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
          <button onClick={() => setSkriver('kommentar')}>+ Kommentar</button>
          <button onClick={() => setSkriver('notat')}>+ Notat</button>
        </div>
      )}
    </div>
  )
}

/**
 * Postkoden, som kan endres.
 *
 * Koden i løypefila er planen; koden på enheten som faktisk henges opp er
 * fasiten. Stemmer de ikke, er det løperen som får problemet — hen leter etter
 * «31» og finner «13» — så den som setter ut må kunne rette det på stedet.
 * Endringen legges på statusen, ikke på løypefila, slik at den følger med til
 * de andre i laget og ikke forsvinner når en ny løypeversjon lastes inn.
 */
function Postkode({
  control,
  status,
  onEditCode,
}: {
  control: Control
  status: ControlStatus | undefined
  /** Uten: koden vises, men kan ikke endres. */
  onEditCode?: (code: string | undefined) => void
}) {
  const [utkast, setUtkast] = useState<string | null>(null)
  const kode = visningskode(control, status)
  const var_ = endretKode(control, status)

  if (!onEditCode) {
    return (
      <>
        <span className="panel-kode">{kode ?? KIND_LABEL[control.kind]}</span>
        {var_ && <span className="panel-rolle">var {var_}</span>}
      </>
    )
  }

  if (utkast === null) {
    return (
      <>
        <button
          className="panel-kode-knapp"
          onClick={() => setUtkast(kode ?? '')}
          title="Endre postkode"
          aria-label={`Endre postkode${kode ? `, nå ${kode}` : ''}`}
        >
          <span className="panel-kode">{kode ?? KIND_LABEL[control.kind]}</span>
          <Pencil className="blyant" aria-hidden="true" />
        </button>
        {var_ && <span className="panel-rolle">var {var_}</span>}
      </>
    )
  }

  const lagre = () => {
    const rein = utkast.trim()
    // Tom kode betyr «bruk det løypefila sier», ikke «post uten kode».
    onEditCode(rein && rein !== control.code ? rein : undefined)
    setUtkast(null)
  }

  return (
    <form
      className="kode-redigering"
      onSubmit={(e) => {
        e.preventDefault()
        lagre()
      }}
    >
      <input
        type="text"
        // Postkoder er nesten alltid tall, men bokstavkoder finnes, så vi
        // krever ikke tastatur for tall alene.
        inputMode="numeric"
        autoFocus
        value={utkast}
        aria-label="Postkode"
        onChange={(e) => setUtkast(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setUtkast(null)
        }}
      />
      <button type="submit" className="primar">
        Lagre
      </button>
      {status?.code && (
        <button
          type="button"
          onClick={() => {
            onEditCode(undefined)
            setUtkast(null)
          }}
        >
          Tilbakestill
        </button>
      )}
      <button type="button" onClick={() => setUtkast(null)} aria-label="Avbryt">
        <X aria-hidden="true" />
      </button>
    </form>
  )
}

/**
 * Hvem som sist rørte posten, og når.
 *
 * Ikke hvilken status den har: det står i stigen rett over, og et ord som
 * gjentas på linja under er en linje man slutter å lese. Har ingen rørt posten,
 * står det ingenting — «Planlagt» er alt sagt av at det første trinnet er
 * markert.
 */
function sisteEndring(status: ControlStatus | undefined): string | null {
  if (!status?.at) return null

  const når = new Date(status.at).toLocaleString('nb-NO', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  const hvem = status.by ? ` av ${status.by}` : ''
  const nøyaktighet = status.gps
    ? ` · GPS ±${Math.round(status.gps.accuracy)} m`
    : ''
  return `Sist endret ${når}${hvem}${nøyaktighet}`
}

/** Om et tastetrykk er ment for et skrivefelt og ikke en hurtigtast. */
function iSkrivefelt(mål: EventTarget | null): boolean {
  if (!(mål instanceof HTMLElement)) return false
  return (
    mål.isContentEditable ||
    mål.tagName === 'INPUT' ||
    mål.tagName === 'TEXTAREA' ||
    mål.tagName === 'SELECT'
  )
}

const KOLONNETASTER: readonly DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']

/**
 * Postbeskrivelsen som rutenett med IOF-symboler.
 *
 * Symbolene er selve språket i en postbeskrivelse — de leses raskere enn
 * tekst, og er like uansett hvilket land løperen kommer fra. Hver rute kan
 * trykkes for å bytte symbol.
 */
export function DescriptionGrid({
  descriptions,
  forslag,
  hurtigtaster,
  onChange,
}: {
  descriptions: DescriptionEntry[]
  /** Forslag fra kartgjenkjenningen rundt posten, 0–3 stykker. */
  forslag?: BeskrivelsesForslag[]
  /**
   * «full»: C–H åpner kolonne, Shift+C–H tømmer kolonne, 1–3 velger forslag
   * (postpanelet i Poster). «skift»: Shift+C–H åpner kolonne og 1–3 velger
   * forslag, så løypeleggerens egne bokstavtaster (C, D, E, F, G, H) får stå
   * i fred; en kolonne tømmes der i symbolvelgeren.
   */
  hurtigtaster?: 'full' | 'skift'
  onChange: (d: DescriptionEntry[]) => void
}) {
  const [redigerer, setRedigerer] = useState<DescriptionBox | null>(null)
  const boxes = BOX_ORDER.filter((b) => b !== 'all')
  const byBox = new Map(descriptions.map((d) => [d.box, d]))

  const oppdater = (box: DescriptionBox, ref: string | null) => {
    const rest = descriptions.filter((d) => d.box !== box)
    const neste = ref ? [...rest, { box, ref }] : rest
    onChange(neste.sort((a, b) => a.box.localeCompare(b.box)))
  }

  const tastRef = useRef<(e: KeyboardEvent) => void>(() => {})
  tastRef.current = (e: KeyboardEvent) => {
    if (!hurtigtaster || e.defaultPrevented || iSkrivefelt(e.target)) return
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (redigerer !== null || document.querySelector('.overlegg')) return

    if (!e.shiftKey && forslag && forslag.length > 0 && e.key >= '1' && e.key <= '3') {
      const valg = forslag[Number(e.key) - 1]
      if (valg) {
        e.preventDefault()
        onChange(valg.entries)
      }
      return
    }

    const bokstav = e.key.toUpperCase() as DescriptionBox
    if (!KOLONNETASTER.includes(bokstav)) return
    if (hurtigtaster === 'skift') {
      if (!e.shiftKey) return
      e.preventDefault()
      setRedigerer(bokstav)
      return
    }
    e.preventDefault()
    if (e.shiftKey) oppdater(bokstav, null)
    else setRedigerer(bokstav)
  }

  useEffect(() => {
    if (!hurtigtaster) return
    const lytter = (e: KeyboardEvent) => tastRef.current(e)
    window.addEventListener('keydown', lytter)
    return () => window.removeEventListener('keydown', lytter)
  }, [hurtigtaster])

  return (
    <>
      <div className="rutenett">
        {boxes.map((box) => {
          const entry = byBox.get(box)
          return (
            <div key={box} className="rutecelle">
              <button
                className="rute"
                onClick={() => setRedigerer(box)}
                title={`Kolonne ${box} — ${KOLONNE_NAVN[box]}${
                  hurtigtaster === 'full'
                    ? ` (${box}, Shift+${box} tøm)`
                    : hurtigtaster === 'skift'
                      ? ` (Shift+${box})`
                      : ''
                }`}
                aria-label={`${KOLONNE_NAVN[box]}, kolonne ${box}${
                  entry ? `: ${entry.ref}` : ', tom'
                }`}
              >
                {/* Bokstaven alene sier ingenting for den som ikke kan
                    beskrivelsesarket utenat, så kolonnens navn står under den. */}
                <span className="kolonne">
                  <span className="kolonne-bokstav">{box}</span>
                  <span className="kolonne-navn">{KOLONNE_KORT[box]}</span>
                </span>
                {entry ? (
                  <Symbol box={box} ref={entry.ref} size={30} />
                ) : (
                  <span className="tom">–</span>
                )}
              </button>
              {entry && (
                <button
                  type="button"
                  className="rute-tøm"
                  onClick={() => oppdater(box, null)}
                  aria-label={`Ta bort ${KOLONNE_NAVN[box].toLowerCase()} (${box})`}
                  title="Ta bort"
                >
                  <X aria-hidden="true" />
                </button>
              )}
            </div>
          )
        })}
      </div>

      {forslag && forslag.length > 0 && (
        <div className="kartforslag" role="group" aria-label="Forslag fra kartet">
          <span className="kartforslag-tittel">Forslag fra kartet</span>
          <div className="kartforslag-liste">
            {forslag.map((f, i) => {
              const valgt = erLikBeskrivelse(descriptions, f.entries)
              const tekst = describeControl(f.entries)
              return (
                <button
                  key={beskrivelseNøkkel(f.entries)}
                  type="button"
                  className={`kartforslag-knapp${valgt ? ' valgt' : ''}`}
                  aria-pressed={valgt}
                  onClick={() => onChange(f.entries)}
                >
                  {hurtigtaster && (
                    <kbd className="kartforslag-tast" aria-hidden="true">
                      {i + 1}
                    </kbd>
                  )}
                  <span className="kartforslag-symboler" aria-hidden="true">
                    {f.entries.map((e) => (
                      <Symbol key={`${e.box}-${e.ref}`} box={e.box} ref={e.ref} size={18} />
                    ))}
                  </span>
                  <span>{tekst}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {redigerer && (
        <SymbolPicker
          box={redigerer}
          value={byBox.get(redigerer)?.ref ?? null}
          onChange={(ref) => oppdater(redigerer, ref)}
          onClose={() => setRedigerer(null)}
        />
      )}
    </>
  )
}

/**
 * Hvor et sjekkpunkt kommer fra, når det ikke gjelder alle poster: taggen
 * eller posten alene. Den som ser et punkt hen ikke har sett før, skal kunne
 * lese hvorfor det står her.
 */
function Kilde({ oppgave }: { oppgave: Oppgave }) {
  if (oppgave.post) return <small className="kilde">Bare denne posten</small>
  if (oppgave.tagg) return <small className="kilde">{oppgave.tagg}</small>
  return null
}

/**
 * Taggene på posten, som brytere, og feltet for en ny.
 *
 * Alle kjente tagger står framme som knapper framfor i et nedtrekk: det er
 * de samme fem-seks som går igjen, og å se dem minner en på hva man burde
 * sjekke. En ny tagg skrives inn og settes på posten med én gang; da finnes
 * den, og står framme på de andre postene også.
 */
function Taggvalg({
  tagger,
  kjente,
  onTagg,
}: {
  tagger: string[]
  kjente: string[]
  onTagg?: (navn: string, på: boolean, ordnes?: boolean) => void
}) {
  const [ny, setNy] = useState<string | null>(null)
  const [ordnes, setOrdnes] = useState(false)
  if (!onTagg && tagger.length === 0) return null
  // Rekkefølgen fra de kjente, så knappene ikke hopper når en slås på.
  const vis = [...kjente, ...tagger.filter((t) => !harTagg(kjente, t))]

  const lagre = () => {
    const rein = rensTagg(ny ?? '')
    if (rein && onTagg) {
      if (ordnes) onTagg(rein, true, true)
      else onTagg(rein, true)
    }
    setNy(null)
    setOrdnes(false)
  }

  return (
    <div className="taggvalg">
      <h3>Tagger</h3>
      <div className="brikker" role="group" aria-label="Tagger på posten">
        {vis.map((t) => {
          const på = harTagg(tagger, t)
          if (!onTagg && !på) return null
          return (
            <button
              key={t}
              className={`taggknapp${på ? ' valgt' : ''}${erViktigTagg(t) ? ' viktig' : ''}`}
              aria-pressed={på}
              disabled={!onTagg}
              onClick={() => onTagg?.(t, !på)}
            >
              {t}
            </button>
          )
        })}
        {onTagg && ny === null && (
          <button className="taggknapp ny" onClick={() => setNy('')}>
            + Ny tagg
          </button>
        )}
      </div>
      {onTagg && ny !== null && (
        <div className="felt taggny">
          <input
            type="text"
            autoFocus
            aria-label="Navnet på den nye taggen"
            placeholder="For eksempel: må stripses til gjerde"
            value={ny}
            onChange={(e) => setNy(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') lagre()
              if (e.key === 'Escape') setNy(null)
            }}
          />
          <label className="taggny-ordnes">
            <input
              type="checkbox"
              checked={ordnes}
              onChange={(e) => setOrdnes(e.target.checked)}
            />
            Må ordnes før løpet
          </label>
          <button className="primar" disabled={!ny.trim()} onClick={lagre}>
            Legg til
          </button>
          <button onClick={() => setNy(null)}>Avbryt</button>
        </div>
      )}
      <p className="hjelp">
        Sjekkpunkter kan gjelde bare poster med en tagg. Det settes i «Trinn og
        sjekklister».
      </p>
    </div>
  )
}

/**
 * Sjekkpunktene som bare gjelder denne posten (`Oppgave.post`).
 *
 * Skrives her og ikke i oppsettet: det er her man står når man vet at akkurat
 * denne posten trenger noe ekstra. De møter den som tar posten til trinnet,
 * i den samme sjekklista som resten.
 */
function EgneSjekkpunkter({
  controlId,
  oppgaver,
  steg,
  foreslått,
  onNy,
  onFjern,
}: {
  controlId: string
  oppgaver: Oppgave[]
  steg: ControlState[]
  /** Trinnet et nytt punkt får om ingen velger noe annet: det som står for tur. */
  foreslått: ControlState
  onNy?: (trinn: ControlState, tekst: string) => void
  onFjern?: (id: string) => void
}) {
  const egne = oppgaver
    .filter((o) => !o.deletedAt && o.post === controlId)
    .sort((a, b) => STEG.indexOf(a.trinn) - STEG.indexOf(b.trinn) || a.n - b.n)
  const trinnvalg: ControlState[] = steg.filter((s) => s !== 'planlagt')
  const [utkast, setUtkast] = useState<string | null>(null)
  const [trinn, setTrinn] = useState<ControlState>(
    trinnvalg.includes(foreslått) ? foreslått : (trinnvalg[0] ?? 'utsatt'),
  )
  if (!onNy && egne.length === 0) return null

  const lagre = () => {
    const rein = utkast?.trim()
    if (rein && onNy) onNy(trinn, rein)
    setUtkast(null)
  }

  return (
    <div className="egne-sjekkpunkter">
      <h3>Sjekkpunkter for denne posten</h3>
      {egne.length > 0 && (
        <ul className="oppgaveliste">
          {egne.map((o) => (
            <li key={o.id} className="oppgaverad">
              <span className="oppgavetekst">
                {o.tekst}
                <small>{OPPGAVE_OVERSKRIFT[o.trinn] ?? STATE_LABEL[o.trinn]}</small>
              </span>
              {onFjern && (
                <button
                  className="oppgavefjern"
                  onClick={() => onFjern(o.id)}
                  aria-label={`Fjern sjekkpunktet «${o.tekst}»`}
                  title="Fjern"
                >
                  <X aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {onNy &&
        (utkast === null ? (
          <div className="knapperad">
            <button onClick={() => setUtkast('')}>+ Sjekkpunkt for denne posten</button>
          </div>
        ) : (
          <div className="felt">
            <label htmlFor={`eget-sjekkpunkt-${controlId}`}>Nytt sjekkpunkt</label>
            <textarea
              id={`eget-sjekkpunkt-${controlId}`}
              rows={2}
              autoFocus
              placeholder="For eksempel: flagget skal henge på nordsida av steinen"
              value={utkast}
              onChange={(e) => setUtkast(e.target.value)}
            />
            <select
              value={trinn}
              aria-label="Trinnet sjekkpunktet hører til"
              onChange={(e) => setTrinn(e.target.value as ControlState)}
            >
              {trinnvalg.map((s) => (
                <option key={s} value={s}>
                  {OPPGAVE_OVERSKRIFT[s] ?? STATE_LABEL[s]}
                </option>
              ))}
            </select>
            <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
              <button className="primar" disabled={!utkast.trim()} onClick={lagre}>
                Legg til
              </button>
              <button onClick={() => setUtkast(null)}>Avbryt</button>
            </div>
          </div>
        ))}
    </div>
  )
}
