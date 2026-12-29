import { ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight } from 'lucide-react'
import './PostoversiktDialog.css'
import { ArkHank } from './Ark'
import { Kvittering, Utvalgspanel, type Utvalgsfane } from './PostoversiktUtvalg'
import { Registersjekk } from './Registersjekk'
import { Taggmerker } from './Taggmerker'
import type { Postregister } from '../lib/postregister'
import { brukerEnheter, postmarkeringsnavn } from '../lib/postmarkering'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  csvBlob,
  lastNedFil,
  norskTid,
  oversiktFilnavn,
  pdfBlob,
} from '../lib/eksport'
import { KONTROLLTRINN, sammePersonTekst } from '../lib/annen'
import {
  angre,
  angrepunkt,
  kommetLenger,
  kvittering,
  masseendring,
  type Angrepunkt,
  type Masseendring,
  type Postendring,
} from '../lib/masseendring'
import type { Oppgave } from '../lib/oppgaver'
import {
  START_VISNING,
  erFiltrert,
  grunnlag,
  gruppert,
  harMerknad,
  sortert,
  taggoversikt,
  treff,
  utenFiltre,
  type Bruk,
  type Gruppering,
  type Merknad,
  type Oversiktsvisning,
  type Radgruppe,
  type Sorteringskolonne,
} from '../lib/oversiktsvisning'
import { erViktigTagg, gjøremålstagger, harTagg } from '../lib/tagger'
import { STATE_LABEL, oppgaveTekst, tellStatuser } from '../lib/status'
import { fordelingPerPerson, type Personfordeling } from '../lib/tildeling'
import {
  oppsummer,
  postoversikt,
  registersjekk,
  type OversiktRad,
  type OversiktArg,
} from '../lib/postoversikt'
import type { EventNaming } from '../lib/revisions'
import type { Control, ControlState } from '../lib/types'

/**
 * Hvilke kolonner tabellen viser.
 *
 * To spørsmål, to kolonnesett. «Hvor langt er vi kommet» vil ha beskrivelsen,
 * utstyret og siste endring; «hvem gjør hva» vil ha ett navn per trinn, under
 * hverandre, så en tom kolonne er svaret på at ingen har fått inntaket. Å vise
 * begge samtidig ville gitt en tabell som må rulles sidelengs uansett hvor bred
 * skjermen er — og en tabell man ruller sidelengs, er en tabell man ikke leser.
 */
export type Kolonnesett = 'framdrift' | 'ansvar'

/**
 * Det kartutsnittet trenger å vite, og veien tilbake til utvalget.
 *
 * Utsnittet er ikke bare et bilde: postene i det kan hukes av, og «disse åtte
 * til Jens» er lettere å peke ut i terrenget enn å finne igjen som åtte koder i
 * en liste sortert på kode.
 */
export interface ForhåndsvisningArg {
  /** Posten kartet skal stå på, eller null når ingen rad er trykket på. */
  markert: string | null
  /** Postene lista viser nå. Kartet viser de samme, så filtrene også er kartfiltre. */
  controls: Control[]
  /** Postene som er huket av, så kartet kan merke dem. */
  valgte: ReadonlySet<string>
  /**
   * Huker en post av, eller av igjen.
   *
   * Flytter ikke kartet. Å bygge et utvalg er å peke på flere poster etter
   * hverandre, og et kart som sentrerte seg på hver av dem ville dratt de neste
   * ut av synsfeltet mellom hvert trykk.
   */
  onVelg: (controlId: string) => void
}

export interface PostoversiktDialogProps extends OversiktArg {
  naming: EventNaming
  /** Postregisteret fra arrangørsystemet, når arrangementet har et. */
  register?: Postregister | null
  /**
   * Kontrolltrinnene arrangementet vil ha en annen på, se lib/annen.ts.
   *
   * Styrer bare om linja om samme person vises. Tallet regnes ut uansett — det
   * er et faktum om postene — men et arrangement som ikke har bedt om to par
   * øyne, skal ikke få en advarsel om at det ikke har det.
   */
  kontrollAvAnnen: ControlState[]
  /** Oppgavene laget gir hverandre på hvert trinn, se lib/oppgaver.ts. */
  oppgaver: Oppgave[]
  /** Trinnene arrangementet bruker, som er dem som kan fordeles. */
  steg: ControlState[]
  /** Navnene appen har sett, som forslag. Se `kjenteNavn` i lib/tildeling.ts. */
  kjenteNavn: string[]
  /**
   * Skriver endringene på postene, se lib/masseendring.ts. Også angringen av
   * dem går denne veien. Uten: oversikten kan bare leses.
   */
  onEndre?: (endringer: Postendring[]) => void
  /** Legger det samme notatet på hver av postene. */
  onNotat?: (controlIds: string[], tekst: string) => void
  /** Taggene som er kjent i arrangementet, som forslag. Se lib/tagger.ts. */
  kjenteTagger?: string[]
  /**
   * Arrangementet filtrene huskes for så lenge appen er åpen. Man går ut i
   * kartet og tilbake igjen, og skal da stå der man sto.
   */
  husk?: string
  onClose: () => void
  /** Åpner posten i kartet. Lukker dialogen på veien. */
  onSelect: (controlId: string) => void
  /**
   * Tegner kartutsnittet for posten som er markert i tabellen.
   *
   * En funksjon framfor et ferdig element, fordi det er tabellen som vet hvilken
   * rad som er markert — og et kart framfor et bilde, fordi den som lurer på
   * hvor post 34 står, som regel også vil se litt rundt den.
   *
   * Utelates den, faller lista tilbake til å være bare en liste: på en telefon
   * er det ikke plass til et kartvindu ved siden av tabellen, og et kart til i
   * minnet er heller ikke gratis. Da åpner et trykk på raden posten i
   * hovedkartet i stedet, som før.
   */
  forhåndsvisning?: (arg: ForhåndsvisningArg) => ReactNode
}

/** Det som huskes om visningen, se `husk`. */
interface HusketVisning {
  visning: Oversiktsvisning
  kolonner: Kolonnesett
  fane: Utvalgsfane
}

const husket = new Map<string, HusketVisning>()

const GRUPPERINGER: { id: Gruppering; navn: string }[] = [
  { id: 'ingen', navn: 'Ikke gruppert' },
  { id: 'status', navn: 'Etter status' },
  { id: 'løype', navn: 'Etter løype' },
  { id: 'tagg', navn: 'Etter tagg' },
  { id: 'ansvar', navn: 'Etter hvem som har neste trinn' },
]

/**
 * Alle postene på én skjerm, med kodene under hverandre.
 *
 * Dette er lista man trenger når man ikke er i skogen: når enhetene skal
 * programmeres, når bilen skal pakkes, når arbeidet skal fordeles, og når noen
 * spør hvor langt laget er kommet. Kartet svarer på én post om gangen — her
 * ligger de ved siden av hverandre, sortert på kode, og da er to like koder
 * umulige å overse.
 *
 * Lista tar hele skjermen. Den er ikke en beskjed man lukker igjen, men et
 * arbeidsbord. Ovenfra og ned: filtrene, som svarer på «hvilke poster»
 * (lib/oversiktsvisning.ts), tabellen med kartutsnittet ved siden av, og
 * nederst det man kan gjøre med postene som er huket av
 * (PostoversiktUtvalg.tsx, lib/masseendring.ts).
 *
 * Tallene øverst er knapper: «Trenger bukk 3/12» er både svaret på hvor mange
 * som gjenstår, og veien til de tolv postene.
 *
 * Den kan tas med ut av appen på to måter, fordi det er to ulike behov: et
 * regneark til den som skal regne videre, og en PDF til den som vil ha lista
 * på papir i bilen. Begge følger filtrene.
 */
export function PostoversiktDialog({
  event,
  statuses,
  annotations,
  controls,
  naming,
  register,
  postmarkering,
  kontrollAvAnnen,
  oppgaver,
  steg,
  kjenteNavn,
  onEndre,
  onNotat,
  kjenteTagger = [],
  husk,
  signatur,
  onClose,
  onSelect,
  forhåndsvisning,
}: PostoversiktDialogProps) {
  const rader = useMemo(
    () =>
      postoversikt({
        event, statuses, annotations, controls, signatur, steg, oppgaver, register, postmarkering,
      }),
    [event, statuses, annotations, controls, signatur, steg, oppgaver, register, postmarkering],
  )
  /** Et merkebånd er ikke en enhet: da er det ingen å telle eller pakke. */
  const medEnheter = brukerEnheter(postmarkering)
  // Alle postene i arrangementet, også når lista viser et utvalg: en ledig
  // kode er en ingen løype bruker.
  const sjekk = useMemo(
    () => (register ? registersjekk(register, event.controls, statuses) : null),
    [register, event, statuses],
  )
  const løypenavn = useMemo(() => [...new Set(event.courses.map((c) => c.name))], [event])

  // --- Visningen: filtrene, grupperingen og kolonnene ---

  const [visning, setVisning] = useState<Oversiktsvisning>(() => {
    const fra = husk ? husket.get(husk)?.visning : undefined
    if (!fra) return START_VISNING
    // Løypa kan ha fått nytt navn siden sist, og da ville lista stått tom.
    return { ...fra, løype: fra.løype && løypenavn.includes(fra.løype) ? fra.løype : null }
  })
  const [kolonner, setKolonner] = useState<Kolonnesett>(
    () => (husk && husket.get(husk)?.kolonner) || 'framdrift',
  )
  const [fane, setFane] = useState<Utvalgsfane>(
    () => (husk && husket.get(husk)?.fane) || 'status',
  )
  useEffect(() => {
    if (husk) husket.set(husk, { visning, kolonner, fane })
  }, [husk, visning, kolonner, fane])

  const vis = (endring: Partial<Oversiktsvisning>) => setVisning((v) => ({ ...v, ...endring }))
  const filtrert = erFiltrert(visning)
  /** Nedtrekkene på telefon, og hvor mange av dem som er i bruk. */
  const [visFlere, setVisFlere] = useState(false)
  const iNedtrekk = [
    visning.løype,
    visning.person,
    visning.bruk !== 'i-bruk',
    visning.grupper !== 'ingen',
  ].filter(Boolean).length

  const iListe = useMemo(() => grunnlag(rader, visning.bruk), [rader, visning.bruk])
  const antallUbrukt = useMemo(() => grunnlag(rader, 'ubrukt').length, [rader])
  const passer = useMemo(
    () => treff(rader, visning, undefined, kontrollAvAnnen),
    [rader, visning, kontrollAvAnnen],
  )
  const sum = useMemo(() => oppsummer(passer), [passer])
  const fordeling = useMemo(
    () => fordelingPerPerson(statuses.values(), steg, new Set(iListe.map((r) => r.controlId))),
    [statuses, steg, iListe],
  )

  // --- Utvalget ---

  /**
   * Postene som er huket av til en felles handling.
   *
   * Utvalget lever bare mens dialogen er åpen. Det er et håndgrep — «disse åtte
   * til Jens» — ikke en tilstand noen skal komme tilbake til.
   */
  const [valgt, setValgt] = useState<ReadonlySet<string>>(new Set())
  const valgteRader = useMemo(
    () => rader.filter((r) => valgt.has(r.controlId)),
    [rader, valgt],
  )

  /**
   * Radene som står i tabellen: de filtrene slipper gjennom, og de som er huket
   * av.
   *
   * En post som er valgt, blir stående selv om den ikke lenger passer med
   * filteret. Ellers ville tolv planlagte poster forsvunnet i det de ble satt
   * ut, midt i arbeidet med dem — og en endring ville gjeldt poster man ikke ser.
   */
  const synlige = useMemo(() => {
    const treffId = new Set(passer.map((r) => r.controlId))
    return rader.filter((r) => treffId.has(r.controlId) || valgt.has(r.controlId))
  }, [rader, passer, valgt])
  const utenfor = synlige.length - passer.length

  const grupper = useMemo(
    () => gruppert(sortert(synlige, visning), visning.grupper, løypenavn),
    [synlige, visning, løypenavn],
  )
  const [lukket, setLukket] = useState<ReadonlySet<string>>(new Set())
  const erGruppert = visning.grupper !== 'ingen'
  const alleLukket = grupper.every((g) => lukket.has(g.nøkkel))

  /** Radene slik de står nedover, til skift-trykket. En post kan stå i flere grupper. */
  const nedover = grupper.flatMap((g) =>
    lukket.has(g.nøkkel) ? [] : g.rader.map((r) => ({ id: r.controlId, sted: `${g.nøkkel}|${r.controlId}` })),
  )

  /** Postene i kartutsnittet er de samme som i lista. */
  const kartposter = useMemo(() => {
    const med = new Set(synlige.map((r) => r.controlId))
    return (controls ?? event.controls).filter((c) => med.has(c.id))
  }, [synlige, controls, event])

  /**
   * Raden som vises i kartutsnittet.
   *
   * Skilt fra avkryssingene med vilje: å se på en post og å velge den ut til en
   * felles handling er to ulike ting, og den som blar nedover lista for å finne
   * ut hvor postene ligger, skal ikke bygge opp et utvalg på veien.
   */
  const [markert, setMarkert] = useState<string | null>(null)
  const markertRad = rader.find((r) => r.controlId === markert) ?? null

  /**
   * Løypekolonnen: et tall som kan slås ut til navn.
   *
   * Løypenavnene er det breieste i tabellen — en post i fem løyper skyver alt
   * annet ut av skjermen — og som regel er det bare tallet man er ute etter:
   * en post i fire løyper er fire løpere som mister posten om den er borte, og
   * en post i null er en post som ikke er i bruk. Navnene er svaret på et
   * oppfølgingsspørsmål, og står derfor bak ett trykk: på cella for én post, på
   * pila i overskriften for alle.
   */
  const [alleLøyper, setAlleLøyper] = useState(false)
  const [åpneLøyper, setÅpneLøyper] = useState<ReadonlySet<string>>(new Set())

  const vendAlleLøyper = () => {
    setAlleLøyper((v) => !v)
    // Pila er svaret for hele tabellen. Blir den slått av, skal ikke tre rader
    // man åpnet på veien bli stående igjen som en halv tilstand.
    setÅpneLøyper(new Set())
  }

  /**
   * Raden forrige avkryssing traff, som feste for et skift-trykk.
   *
   * «Du tar 31 til 38» er ett drag i lista, ikke åtte trykk. Uten festet måtte
   * hvert intervall hukes av post for post — som er nettopp det fordelingen
   * skulle spare en for.
   */
  const feste = useRef<string | null>(null)
  /**
   * Om skift var nede da avkryssingen ble trykket.
   *
   * Leses av i `onChange`, som ikke får med seg tastene. Trykket kommer først
   * og endringen etterpå, så refen er satt når den leses — og et tastetrykk på
   * mellomromstasten sender også et trykk, uten skift, som er riktig svar der.
   */
  const skift = useRef(false)

  const velgRad = (id: string, sted: string) => {
    // Intervallet regnes ut her, ikke inne i oppdateringen: `feste` flyttes til
    // den nye raden med en gang, og React kjører oppdateringen først når det
    // tegnes på nytt — da hadde festet allerede vært denne raden, og
    // intervallet blitt ett eneste trinn langt.
    const fra = nedover.findIndex((r) => r.sted === feste.current)
    const til = nedover.findIndex((r) => r.sted === sted)
    const utvid = skift.current && fra >= 0 && fra !== til
    feste.current = sted

    // Hele intervallet får den tilstanden raden man trykket på skulle fått, så
    // et skift-trykk aldri fjerner noe man nettopp krysset av.
    const rørt = utvid
      ? nedover.slice(Math.min(fra, til), Math.max(fra, til) + 1).map((r) => r.id)
      : [id]
    settValgt(rørt, !valgt.has(id))
  }

  const settValgt = (ider: string[], på: boolean) =>
    setValgt((f) => {
      const neste = new Set(f)
      for (const id of ider) {
        if (på) neste.add(id)
        else neste.delete(id)
      }
      return neste
    })

  /**
   * Huker én post av fra kartutsnittet.
   *
   * Går utenom `velgRad`: der ligger skift-intervallet, som hører til en liste
   * man drar nedover. I kartet peker man på poster som ligger i nærheten av
   * hverandre i terrenget, ikke i lista, og et intervall mellom to koder ville
   * tatt med alt imellom.
   */
  const vendFraKart = (id: string) => settValgt([id], !valgt.has(id))

  const alleValgt = passer.length > 0 && passer.every((r) => valgt.has(r.controlId))
  const vendAlle = () => {
    if (alleValgt) tømUtvalg()
    else settValgt(passer.map((r) => r.controlId), true)
    feste.current = null
  }

  const tømUtvalg = () => {
    setValgt(new Set())
    feste.current = null
  }

  // --- Endringene ---

  /** Det siste som ble gjort, og det som skal til for å ta det tilbake. */
  const [siste, setSiste] = useState<{ tekst: string; punkt?: Angrepunkt } | null>(null)

  const endre = (endring: Masseendring, controlIds: string[] = [...valgt]) => {
    if (!onEndre || controlIds.length === 0) return
    const endringer = masseendring(controlIds, endring, {
      statuses,
      steg,
      oppgaver,
      signatur,
      nå: new Date().toISOString(),
    })
    if (endringer.length > 0) onEndre(endringer)
    setSiste({
      tekst: kvittering(endring, endringer.length, controlIds.length),
      punkt: endringer.length > 0 ? angrepunkt(endringer, statuses) : undefined,
    })
  }

  const angreSiste = () => {
    if (!onEndre || !siste?.punkt) return
    const tilbake = angre(siste.punkt, statuses)
    if (tilbake.length > 0) onEndre(tilbake)
    const antall = tilbake.length === 1 ? '1 post' : `${tilbake.length} poster`
    const videre = siste.punkt.length - tilbake.length
    setSiste({
      tekst:
        `Angret på ${antall}.` +
        (videre > 0 ? ` ${videre} er endret siden, og står som de er.` : ''),
    })
  }

  const settOrdnet = onEndre
    ? (controlId: string, navn: string, på: boolean) =>
        endre({ slag: 'ordnet', navn, på }, [controlId])
    : undefined

  /**
   * Et trykk på en rad.
   *
   * Med kartutsnittet ved siden av betyr trykket «vis meg denne» — det er det
   * man er ute etter når lista og kartet står side om side. Uten utsnittet er
   * det ingen annen måte å se posten på enn å gå til hovedkartet, og da gjør
   * trykket det, som før.
   */
  const trykkRad = (id: string) => {
    if (forhåndsvisning) setMarkert(id)
    else onSelect(id)
  }

  // Knappene står også i eksportpanelet. Her har man tabellen foran seg, og å
  // måtte lukke den for å laste den ned ville vært en omvei. Fila har det lista
  // viser: «postene som trenger bukk» er en pakkeliste.
  const iFila = sortert(passer, visning)
  const lastNed = (blob: Blob, endelse: string) => {
    lastNedFil(blob, oversiktFilnavn(naming, endelse))
  }

  const fordelbare = steg.filter((s) => s !== 'planlagt')
  /** Et løp der ingenting er fordelt, trenger ingen kolonne for det. */
  const medNeste = fordeling.length > 0
  const medNotat = synlige.some((r) => r.åpne > 0 || r.notat.length > 0)
  const antallKolonner =
    kolonner === 'framdrift'
      ? 8 + Number(medEnheter) + Number(medNeste) + Number(medNotat)
      : 5 + fordelbare.length

  const overskrift = (kolonne: Sorteringskolonne, navn: string) => (
    <Sorteringsknapp
      navn={navn}
      retning={visning.sorter === kolonne ? (visning.synkende ? 'synkende' : 'stigende') : null}
      onTrykk={() =>
        vis(
          visning.sorter === kolonne
            ? { synkende: !visning.synkende }
            : // Det siste som er endret og de mest brukte postene er det man leter etter.
              { sorter: kolonne, synkende: kolonne === 'endret' || kolonne === 'løyper' },
        )
      }
    />
  )
  const sortering = (kolonne: Sorteringskolonne) =>
    visning.sorter !== kolonne ? undefined : visning.synkende ? 'descending' : 'ascending'

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog oversiktsflate"
        role="dialog"
        aria-label="Postoversikt"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onClose} />
        <div className="oversikt-topp">
          <h2>Postoversikt</h2>
          <p className="hjelp">
            {filtrert ? `Viser ${sum.poster} av ${iListe.length} poster` : `${sum.poster} poster`} ·{' '}
            {sum.utsatt} satt ut ·{' '}
            {medEnheter &&
              `${sum.enheter} stemplingsenheter${postmarkering ? ` (${postmarkeringsnavn(postmarkering)})` : ''} · `}
            {sum.stativ} med stativ eller fot
            {sum.gjøremål > 0 ? ` · ${sum.ordnet} av ${sum.gjøremål} gjøremål ordnet` : ''}
            {sum.åpne > 0 ? ` · ${sum.åpne} åpne kommentarer` : ''}
          </p>
        </div>

        {/* Kodene mot klubbens postenheter: stort for en enhet med avvik, smått
            for koder utenfor registeret, og de ledige kodene som forslag. Se
            lib/postregister.ts. */}
        {register && sjekk && <Registersjekk register={register} sjekk={sjekk} />}

        <div className={visFlere ? 'oversikt-verktøy flere' : 'oversikt-verktøy'}>
          <input
            type="search"
            aria-label="Søk i postene"
            placeholder="Søk, eller koder: 31-38, 45"
            value={visning.søk}
            onChange={(e) => vis({ søk: e.target.value })}
          />
          {/* Bare på telefon, der nedtrekkene ellers ville tatt halve skjermen. */}
          <button
            className="oversikt-flere"
            aria-expanded={visFlere}
            onClick={() => setVisFlere((v) => !v)}
          >
            Filter{iNedtrekk > 0 && ` (${iNedtrekk})`}
            <ChevronDown className="i-tekst" aria-hidden="true" />
          </button>
          {løypenavn.length > 1 && (
            <select
              aria-label="Løype"
              value={visning.løype ?? ''}
              onChange={(e) => vis({ løype: e.target.value || null })}
            >
              <option value="">Alle løyper</option>
              {løypenavn.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          )}
          {(fordeling.length > 0 || visning.person) && (
            <select
              aria-label="Hvem har postene"
              value={visning.person ?? ''}
              onChange={(e) => vis({ person: e.target.value || null })}
            >
              <option value="">Alle personer</option>
              {visning.person && !fordeling.some((p) => p.navn === visning.person) && (
                <option value={visning.person}>{visning.person}</option>
              )}
              {fordeling.map((p) => (
                <option key={p.navn} value={p.navn}>
                  {p.navn} ({p.poster.length})
                </option>
              ))}
            </select>
          )}
          {/* Løypefiler har ofte poster ingen løype bruker. De skal ikke
              settes ut, og står derfor for seg. */}
          {(antallUbrukt > 0 || visning.bruk !== 'i-bruk') && (
            <select
              aria-label="Poster i bruk"
              value={visning.bruk}
              onChange={(e) => vis({ bruk: e.target.value as Bruk })}
            >
              <option value="i-bruk">Poster i løypene ({rader.length - antallUbrukt})</option>
              <option value="ubrukt">Ikke i noen løype ({antallUbrukt})</option>
              <option value="alle">Alle i løypefila ({rader.length})</option>
            </select>
          )}
          <select
            aria-label="Gruppering"
            value={visning.grupper}
            onChange={(e) => {
              vis({ grupper: e.target.value as Gruppering })
              setLukket(new Set())
              feste.current = null
            }}
          >
            {GRUPPERINGER.map((g) => (
              <option key={g.id} value={g.id}>
                {g.navn}
              </option>
            ))}
          </select>
          {/* Kolonnene byttes framfor å legges ved siden av hverandre, se
              `Kolonnesett`. */}
          <div className="kolonnevalg" role="group" aria-label="Kolonner">
            <button
              className={kolonner === 'framdrift' ? 'valgt' : ''}
              aria-pressed={kolonner === 'framdrift'}
              onClick={() => setKolonner('framdrift')}
            >
              Framdrift
            </button>
            <button
              className={kolonner === 'ansvar' ? 'valgt' : ''}
              aria-pressed={kolonner === 'ansvar'}
              onClick={() => setKolonner('ansvar')}
            >
              Oppgaver
            </button>
          </div>
        </div>

        <div className="filtre">
          <Statusfilter
            rader={treff(rader, visning, 'status', kontrollAvAnnen)}
            steg={steg}
            valgt={visning.status}
            onValgt={(status) => vis({ status })}
          />
          <Taggfilter
            rader={treff(rader, visning, 'tagg', kontrollAvAnnen)}
            valgt={visning.tagg}
            onValgt={(tagg) => vis({ tagg })}
          />
          <Merknadsfilter
            rader={treff(rader, visning, 'merknad', kontrollAvAnnen)}
            kontrollAvAnnen={kontrollAvAnnen}
            fordelt={fordeling.length > 0}
            valgt={visning.merknad}
            onValgt={(merknad) => vis({ merknad })}
          />
          <div className="oversikt-handling">
            {passer.length > 0 && onEndre && (
              <button className="liten" onClick={vendAlle}>
                {alleValgt ? 'Velg ingen' : `Velg alle ${passer.length}`}
              </button>
            )}
            {filtrert && (
              <button className="liten" onClick={() => setVisning(utenFiltre)}>
                Nullstill filtrene
              </button>
            )}
            {erGruppert && grupper.length > 1 && (
              <button
                className="liten"
                onClick={() =>
                  setLukket(alleLukket ? new Set() : new Set(grupper.map((g) => g.nøkkel)))
                }
              >
                {alleLukket ? 'Vis postene' : 'Bare gruppene'}
              </button>
            )}
          </div>
        </div>

        {/* Hvem som har fått hva, per person. Et trykk på navnet viser bare
            postene deres. Se `fordelingPerPerson` i lib/tildeling.ts. */}
        {kolonner === 'ansvar' && (
          <Fordeling
            fordeling={fordeling}
            valgt={visning.person}
            onVelg={(navn) => vis({ person: visning.person === navn ? null : navn })}
          />
        )}

        <div className="oversiktsrom">
          <div className="tabellrom">
            <table className={`oversikt ${kolonner}`}>
              <thead>
                <tr>
                  <th>
                    {onEndre && (
                      <input
                        type="checkbox"
                        checked={alleValgt}
                        // Halvfylt når bare noen er valgt: den som ser boksen
                        // skal kunne lese av at utvalget ikke er tomt.
                        ref={(el) => {
                          if (el) el.indeterminate = valgt.size > 0 && !alleValgt
                        }}
                        onChange={vendAlle}
                        aria-label="Velg alle poster"
                      />
                    )}
                  </th>
                  <th aria-sort={sortering('kode')}>{overskrift('kode', 'Kode')}</th>
                  <th aria-sort={sortering('status')}>{overskrift('status', 'Status')}</th>
                  {kolonner === 'framdrift' && (
                    <>
                      <th>Tagger</th>
                      <th>Beskrivelse</th>
                      {medNotat && <th className="notat">Kommentarer og notat</th>}
                    </>
                  )}
                  <th aria-sort={sortering('løyper')} className="løyper">
                    {overskrift('løyper', 'Løyper')}
                    {/* Pila slår ut navnene på alle postene på én gang, for
                        den som skal lese gjennom fordelingen mellom løypene. */}
                    <button
                      className="kolonneknapp"
                      aria-expanded={alleLøyper}
                      aria-label="Vis navnene på løypene"
                      onClick={vendAlleLøyper}
                    >
                      {alleLøyper ? (
                        <ChevronDown className="i-tekst" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="i-tekst" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  {kolonner === 'framdrift' ? (
                    <>
                      {medEnheter && <th className="tall">Enheter</th>}
                      <th>Stativ</th>
                      {medNeste && <th>Neste</th>}
                      <th aria-sort={sortering('endret')}>{overskrift('endret', 'Sist endret')}</th>
                    </>
                  ) : (
                    <>
                      {fordelbare.map((s) => (
                        <th key={s} className="oppgavekolonne">
                          {oppgaveTekst(s)}
                        </th>
                      ))}
                      <th aria-sort={sortering('endret')}>{overskrift('endret', 'Sist endret')}</th>
                    </>
                  )}
                </tr>
              </thead>
              {grupper.map((gruppe) => {
                const åpen = !lukket.has(gruppe.nøkkel)
                return (
                  <tbody key={gruppe.nøkkel}>
                    {erGruppert && (
                      <Gruppehode
                        gruppe={gruppe}
                        åpen={åpen}
                        kolonner={antallKolonner}
                        valgt={valgt}
                        onVend={() =>
                          setLukket((f) => {
                            const neste = new Set(f)
                            if (åpen) neste.add(gruppe.nøkkel)
                            else neste.delete(gruppe.nøkkel)
                            return neste
                          })
                        }
                        onVelg={
                          onEndre &&
                          ((på) => settValgt(gruppe.rader.map((r) => r.controlId), på))
                        }
                      />
                    )}
                    {åpen &&
                      gruppe.rader.map((rad) => (
                        <tr
                          key={rad.controlId}
                          onClick={() => trykkRad(rad.controlId)}
                          // Med kartutsnittet ved siden av tar et enkelttrykk raden
                          // dit; veien helt ut i hovedkartet er da dobbelttrykket.
                          onDoubleClick={() => onSelect(rad.controlId)}
                          className={[
                            rad.duplikat ? 'duplikat' : '',
                            rad.register ? `register-${rad.register}` : '',
                            rad.mine.length > 0 ? 'min' : '',
                            valgt.has(rad.controlId) ? 'valgt' : '',
                            markert === rad.controlId ? 'markert' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                        >
                          {/* Avkryssingen tar ikke med seg trykket videre: å velge en
                              rad for en felles handling og å se på posten er to ulike
                              ting. Raden tar fortsatt imot trykk ellers — den er
                              bred, og det er den flaten en finger sikter på. */}
                          <td className="velg" onClick={(e) => e.stopPropagation()}>
                            {onEndre && (
                              <input
                                type="checkbox"
                                checked={valgt.has(rad.controlId)}
                                onClick={(e) => {
                                  skift.current = e.shiftKey
                                }}
                                onChange={() =>
                                  velgRad(rad.controlId, `${gruppe.nøkkel}|${rad.controlId}`)
                                }
                                aria-label={`Velg post ${rad.kode}`}
                              />
                            )}
                          </td>
                          <Kodecelle rad={rad} onTrykk={() => trykkRad(rad.controlId)} />
                          <td className="status">
                            <span className={`prikk ${rad.state}`} aria-hidden="true" />
                            {rad.statusTekst}
                          </td>
                          {kolonner === 'framdrift' && (
                            <>
                              <td className="tagger">
                                <Taggmerker
                                  liten
                                  tagger={rad.tagger}
                                  gjøremål={rad.gjøremål}
                                  onOrdnet={
                                    settOrdnet &&
                                    ((navn, på) => settOrdnet(rad.controlId, navn, på))
                                  }
                                />
                              </td>
                              <td className="beskrivelse">{rad.beskrivelse}</td>
                              {medNotat && (
                                <td className="notat">
                                  {[rad.åpne > 0 ? `${rad.åpne} åpne` : '', ...rad.notat]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </td>
                              )}
                            </>
                          )}
                          <LøypeCelle
                            rad={rad}
                            vis={alleLøyper || åpneLøyper.has(rad.controlId)}
                            onVend={() =>
                              setÅpneLøyper((f) => {
                                const neste = new Set(f)
                                if (!neste.delete(rad.controlId)) neste.add(rad.controlId)
                                return neste
                              })
                            }
                          />
                          {kolonner === 'framdrift' ? (
                            <>
                              {medEnheter && (
                                <td className="tall enheter" data-navn="Enheter">
                                  {rad.enheter}
                                </td>
                              )}
                              <td className="stativ">{rad.stativ ? 'Ja' : ''}</td>
                              {medNeste && (
                                <td className={rad.neste && rad.mine.includes(rad.neste.trinn) ? 'neste din' : 'neste'}>
                                  {rad.neste?.navn &&
                                    `${oppgaveTekst(rad.neste.trinn)}: ${rad.neste.navn}`}
                                </td>
                              )}
                              <td className="endret">{sistEndret(rad)}</td>
                            </>
                          ) : (
                            <>
                              {/* Én kolonne per trinn. En tom celle er også et svar:
                                  det er den ingen har fått ennå. */}
                              {fordelbare.map((s) => {
                                const hvem = rad.ansvar.find((a) => a.trinn === s)
                                return (
                                  <td
                                    key={s}
                                    data-navn={oppgaveTekst(s)}
                                    className={rad.mine.includes(s) ? 'oppgave din' : 'oppgave'}
                                  >
                                    {hvem?.navn ?? ''}
                                  </td>
                                )
                              })}
                              <td className="endret">{sistEndret(rad)}</td>
                            </>
                          )}
                        </tr>
                      ))}
                  </tbody>
                )
              })}
            </table>

            {synlige.length === 0 && (
              <p className="hjelp">
                {iListe.length === 0 && !filtrert
                  ? 'Ingen poster i arrangementet.'
                  : 'Ingen poster passer med filtrene.'}
              </p>
            )}
          </div>

          {forhåndsvisning && (
            <aside className="forhandsvisning" aria-label="Valgt post">
              <Postkort
                rad={markertRad}
                onSelect={onSelect}
                steg={fordelbare}
                medEnheter={medEnheter}
                onOrdnet={settOrdnet}
              />
              <div className="forhandsvisning-kart">
                {forhåndsvisning({
                  markert,
                  controls: kartposter,
                  valgte: valgt,
                  onVelg: vendFraKart,
                })}
              </div>
            </aside>
          )}
        </div>

        {/* Arbeidet med et utvalg gjøres her, ikke i postpanelet: her ligger
            hele lista foran en, og «disse åtte ble satt ut i går» eller «du tar
            31–38» er ett håndgrep framfor åtte. */}
        {onEndre && (valgteRader.length > 0 || siste) && (
          <div className="utvalgsfelt">
            {siste && (
              <Kvittering
                tekst={siste.tekst}
                onAngre={siste.punkt && angreSiste}
                onLukk={() => setSiste(null)}
              />
            )}
            {valgteRader.length > 0 && (
              <Utvalgspanel
                valgte={valgteRader}
                utenfor={utenfor}
                steg={steg}
                medEnheter={medEnheter}
                kjenteTagger={kjenteTagger}
                gjøremål={gjøremålstagger(statuses.values())}
                kjenteNavn={kjenteNavn}
                fane={fane}
                onFane={setFane}
                kommetLenger={(state) => kommetLenger(valgt, state, statuses)}
                onEndre={endre}
                onNotat={
                  onNotat &&
                  ((tekst) => {
                    onNotat([...valgt], tekst)
                    setSiste({
                      tekst: `Notatet er lagt på ${valgt.size === 1 ? '1 post' : `${valgt.size} poster`}.`,
                    })
                  })
                }
                onNullstill={tømUtvalg}
              />
            )}
          </div>
        )}

        <div className="knapperad fyll">
          <button
            className="primar"
            onClick={() => lastNed(csvBlob(iFila), '.csv')}
          >
            Last ned regneark{filtrert && ` (${iFila.length})`}
          </button>
          <button onClick={() => lastNed(pdfBlob(iFila, naming), '.pdf')}>
            Last ned PDF{filtrert && ` (${iFila.length})`}
          </button>
          <button onClick={onClose}>Lukk</button>
        </div>
      </div>
    </div>
  )
}

/** En overskrift som sorterer: et trykk velger kolonnen, det neste snur den. */
function Sorteringsknapp({
  navn,
  retning,
  onTrykk,
}: {
  navn: string
  retning: 'stigende' | 'synkende' | null
  onTrykk: () => void
}) {
  const Pil = retning === 'synkende' ? ArrowDown : ArrowUp
  return (
    <button className="kolonneknapp" title={`Sorter på ${navn.toLowerCase()}`} onClick={onTrykk}>
      {navn}
      {retning && <Pil className="i-tekst" aria-hidden="true" />}
    </button>
  )
}

/** En filterknapp øverst: navnet, og hvor mange poster den gir. */
function Filterbrikke({
  på,
  klasse = '',
  title,
  onTrykk,
  children,
}: {
  på: boolean
  klasse?: string
  title?: string
  onTrykk: () => void
  children: ReactNode
}) {
  return (
    <button
      className={`filterbrikke ${klasse}${på ? ' valgt' : ''}`}
      aria-pressed={på}
      title={title}
      onClick={onTrykk}
    >
      {children}
    </button>
  )
}

/**
 * Hvor postene står på stigen, som en søyle og som filter.
 *
 * Søylen er svaret på «hvor langt er dere?» før noen har lest et tall. Flere
 * statuser kan være valgt samtidig: planlagt og sjekket er til sammen det som
 * ikke er satt ut.
 */
function Statusfilter({
  rader,
  steg,
  valgt,
  onValgt,
}: {
  rader: OversiktRad[]
  steg: ControlState[]
  valgt: ControlState[]
  onValgt: (status: ControlState[]) => void
}) {
  const tall = tellStatuser(rader.map((r) => r.state))
  // Et trinn som er slått av, kan ha poster fra før det ble det.
  const vises = (Object.keys(tall) as ControlState[]).filter(
    (s) => tall[s] > 0 || valgt.includes(s) || (steg.includes(s) && s !== 'planlagt'),
  )
  return (
    <div className="statusfilter">
      <div className="statussøyle" aria-hidden="true">
        {vises.map((s) => (
          <span key={s} className={`prikk ${s}`} style={{ flexGrow: tall[s] }} />
        ))}
      </div>
      <div className="filterrad" role="group" aria-label="Vis status">
        {vises.map((s) => (
          <Filterbrikke
            key={s}
            klasse={tall[s] === 0 ? 'tom' : ''}
            på={valgt.includes(s)}
            onTrykk={() =>
              onValgt(valgt.includes(s) ? valgt.filter((x) => x !== s) : [...valgt, s])
            }
          >
            <span className={`prikk ${s}`} aria-hidden="true" />
            {STATE_LABEL[s]} <b>{tall[s]}</b>
          </Filterbrikke>
        ))}
      </div>
    </div>
  )
}

/**
 * Taggene i bruk, med gjøremålene først: «Trenger bukk 3/12» er tre ordnet av
 * tolv. Se lib/tagger.ts.
 */
function Taggfilter({
  rader,
  valgt,
  onValgt,
}: {
  rader: OversiktRad[]
  valgt: string | null
  onValgt: (tagg: string | null) => void
}) {
  const tagger = taggoversikt(rader)
  if (valgt && !harTagg(tagger.map((t) => t.navn), valgt)) tagger.push({ navn: valgt, antall: 0 })
  const bolker = [
    { navn: 'Må ordnes', tagger: tagger.filter((t) => t.ordnet !== undefined) },
    { navn: 'Tagger', tagger: tagger.filter((t) => t.ordnet === undefined) },
  ].filter((b) => b.tagger.length > 0)
  if (bolker.length === 0) return null

  return (
    <div className="filterrad" role="group" aria-label="Vis tagg">
      {bolker.map((b) => (
        <Fragment key={b.navn}>
          <span className="filternavn">{b.navn}</span>
          {b.tagger.map((t) => {
            const på = harTagg([t.navn], valgt ?? '')
            const ferdig = t.ordnet !== undefined && t.ordnet === t.antall
            return (
              <Filterbrikke
                key={t.navn}
                på={på}
                klasse={ferdig ? 'ordnet' : erViktigTagg(t.navn) ? 'viktig' : ''}
                title={
                  t.ordnet === undefined
                    ? undefined
                    : `${t.ordnet} av ${t.antall} er ordnet`
                }
                onTrykk={() => onValgt(på ? null : t.navn)}
              >
                {ferdig && <Check className="i-tekst" aria-hidden="true" />}
                {t.navn} <b>{t.ordnet === undefined ? t.antall : `${t.ordnet}/${t.antall}`}</b>
              </Filterbrikke>
            )
          })}
        </Fragment>
      ))}
    </div>
  )
}

/**
 * Det som er verdt å se på kvelden før løpet, mens det ennå er tid til å sende
 * noen ut: gjøremål som gjenstår, to like koder, poster ingen andre har sett.
 *
 * Hver linje står bare når det er noe der, og er veien til postene det gjelder.
 */
function Merknadsfilter({
  rader,
  kontrollAvAnnen,
  fordelt,
  valgt,
  onValgt,
}: {
  rader: OversiktRad[]
  /** Et arrangement som ikke har bedt om to par øyne, får ingen advarsel om det. */
  kontrollAvAnnen: ControlState[]
  /** Noe er fordelt i arrangementet. Ellers er «ingen har fått den» sant for alle. */
  fordelt: boolean
  valgt: Merknad | null
  onValgt: (merknad: Merknad | null) => void
}) {
  const antall = (m: Merknad) => rader.filter((r) => harMerknad(r, m, kontrollAvAnnen)).length
  const poster = (n: number) => (n === 1 ? '1 post' : `${n} poster`)

  const linjer: { id: Merknad; klasse?: string; tekst: string }[] = []
  const legg = (id: Merknad, tekst: (n: number) => string, klasse?: string) => {
    const n = antall(id)
    if (n > 0 || valgt === id) linjer.push({ id, tekst: tekst(n), klasse })
  }

  // Samme kode to steder er ikke en smakssak: løperen stempler den ene og får
  // den andre godkjent. Kodene står i teksten, så man slipper å lete.
  legg(
    'duplikat',
    () => `Samme kode brukes av flere poster: ${oppsummer(rader).duplikater.join(', ')}`,
    'fare',
  )
  legg('register', (n) => `${poster(n)} med en enhet som ikke er klar`, 'fare')
  legg('ordnes', (n) => `${poster(n)} har noe som må ordnes`, 'obs')
  // Poster som ikke har hatt to par øyne på seg, se lib/annen.ts.
  const sammeTrinn = KONTROLLTRINN.filter(
    (t) => kontrollAvAnnen.includes(t) && rader.some((r) => r.sammePerson.includes(t)),
  )
  legg(
    'samme-person',
    () =>
      sammeTrinn
        .map((t) => sammePersonTekst(t, rader.filter((r) => r.sammePerson.includes(t)).length))
        .join(' '),
    'obs',
  )
  legg(
    'sjekkpunkt',
    (n) => `${poster(n)} er tatt videre med sjekkpunkter som ikke er huket av.`,
    'obs',
  )
  legg('kommentar', (n) => `${poster(n)} med åpne kommentarer`)
  if (fordelt || valgt === 'ufordelt') {
    legg('ufordelt', (n) => `${poster(n)} der ingen har fått neste trinn`)
  }
  legg('mine', (n) => `${poster(n)} venter på deg`)

  if (linjer.length === 0) return null
  return (
    <div className="filterrad" role="group" aria-label="Verdt å se på">
      <span className="filternavn">Se på</span>
      {linjer.map(({ id, tekst, klasse }) => (
        <Filterbrikke
          key={id}
          klasse={klasse}
          på={valgt === id}
          onTrykk={() => onValgt(valgt === id ? null : id)}
        >
          {tekst}
        </Filterbrikke>
      ))}
    </div>
  )
}

/** Overskriften for en gruppe, med framdriften og boksen som velger hele. */
function Gruppehode({
  gruppe,
  åpen,
  kolonner,
  valgt,
  onVend,
  onVelg,
}: {
  gruppe: Radgruppe
  åpen: boolean
  kolonner: number
  valgt: ReadonlySet<string>
  onVend: () => void
  onVelg?: (på: boolean) => void
}) {
  const antall = gruppe.rader.length
  const huket = gruppe.rader.filter((r) => valgt.has(r.controlId)).length
  const igjen = gruppe.rader.filter((r) => harMerknad(r, 'ordnes')).length
  return (
    <tr className="gruppehode">
      <td className="velg">
        {onVelg && (
          <input
            type="checkbox"
            checked={huket === antall}
            ref={(el) => {
              if (el) el.indeterminate = huket > 0 && huket < antall
            }}
            onChange={() => onVelg(huket < antall)}
            aria-label={`Velg alle under ${gruppe.navn}`}
          />
        )}
      </td>
      <th colSpan={kolonner - 1} scope="colgroup">
        <button className="gruppeknapp" aria-expanded={åpen} onClick={onVend}>
          {åpen ? (
            <ChevronDown className="i-tekst" aria-hidden="true" />
          ) : (
            <ChevronRight className="i-tekst" aria-hidden="true" />
          )}
          {gruppe.navn}
          <small>
            {antall === 1 ? '1 post' : `${antall} poster`} · {gruppe.utsatt} satt ut
            {igjen > 0 && ` · ${igjen} må ordnes`}
          </small>
        </button>
      </th>
    </tr>
  )
}

/**
 * Koden er en knapp, ikke bare en celle med et trykk på raden: uten den ville
 * lista vært umulig å komme gjennom med tastatur eller skjermleser. Raden tar
 * imot trykket også, for den som sikter med en finger.
 */
function Kodecelle({ rad, onTrykk }: { rad: OversiktRad; onTrykk: () => void }) {
  return (
    <th scope="row">
      <button
        className="lenkeknapp"
        onClick={(e) => {
          e.stopPropagation()
          onTrykk()
        }}
      >
        {rad.kode}
      </button>
      {rad.varKode && <small className="panel-rolle"> var {rad.varKode}</small>}
      {/* Avviket står i raden også, ikke bare i advarselen over: det er her
          man leter når enhetene skal pakkes. */}
      {rad.register === 'avvik' && <small className="registermerke"> avvik</small>}
      {rad.register === 'opptatt' && <small className="panel-rolle"> opptatt</small>}
      {rad.register === 'ukjent' && (
        <small className="panel-rolle" title="Koden står ikke i klubbens postregister">
          {' '}
          ikke i registeret
        </small>
      )}
    </th>
  )
}

/**
 * Løypene posten er med i: tallet, eller navnene bak ett trykk.
 *
 * Trykket blir stående i cella. Å be om å få se løypenavnene er ikke å be om å
 * få se posten, og raden skal ikke flytte kartutsnittet under en som bare
 * lurte på hvilke løyper post 34 var med i.
 */
function LøypeCelle({
  rad,
  vis,
  onVend,
}: {
  rad: OversiktRad
  vis: boolean
  onVend: () => void
}) {
  const antall = rad.løyper.length

  // En post ingen løype bruker har ingenting å slå ut. Tallet står der likevel:
  // null er et svar man vil se, ikke en tom celle man lurer på.
  if (antall === 0) return <td className="løyper tall">0</td>

  return (
    <td className="løyper" onClick={(e) => e.stopPropagation()}>
      <button
        className="lenkeknapp"
        aria-expanded={vis}
        aria-label={
          vis
            ? `Løyper for post ${rad.kode}: ${rad.løyper.join(', ')}`
            : `Post ${rad.kode} er med i ${
                antall === 1 ? '1 løype' : `${antall} løyper`
              }`
        }
        onClick={onVend}
      >
        {vis ? rad.løyper.join(', ') : antall}
      </button>
    </td>
  )
}

/** Hvem som gjorde det siste, og når. Samme celle i begge kolonnesettene. */
function sistEndret(rad: OversiktRad): string {
  return [rad.av, rad.når ? norskTid(rad.når) : ''].filter(Boolean).join(' ')
}

/**
 * Posten som er markert, skrevet ut over kartutsnittet.
 *
 * Tabellen viser ett kolonnesett om gangen, og kortet viser hele posten: det
 * er her man ser beskrivelsen, fordelingen og de åpne kommentarene samtidig,
 * uten å måtte bytte kolonner fram og tilbake.
 */
function Postkort({
  rad,
  steg,
  medEnheter,
  onSelect,
  onOrdnet,
}: {
  rad: OversiktRad | null
  steg: ControlState[]
  medEnheter: boolean
  onSelect: (controlId: string) => void
  onOrdnet?: (controlId: string, navn: string, ordnet: boolean) => void
}) {
  if (!rad) {
    return (
      <p className="hjelp">
        Trykk på en rad for å se hvor posten står, eller på postene i kartet for
        å huke dem av. Dobbelttrykk på raden åpner posten i hovedkartet.
      </p>
    )
  }

  return (
    <div className="postkort">
      <div className="postkort-topp">
        <h3>
          {rad.kode}
          {rad.varKode && <small className="panel-rolle"> var {rad.varKode}</small>}
        </h3>
        <button className="lenkeknapp" onClick={() => onSelect(rad.controlId)}>
          Åpne i kartet
        </button>
      </div>

      <p className="postkort-status">
        <span className={`prikk ${rad.state}`} aria-hidden="true" />
        {rad.statusTekst}
        {rad.av && ` · ${sistEndret(rad)}`}
      </p>

      <Taggmerker
        tagger={rad.tagger}
        gjøremål={rad.gjøremål}
        onOrdnet={onOrdnet && ((navn, ordnet) => onOrdnet(rad.controlId, navn, ordnet))}
      />
      {rad.beskrivelse && <p>{rad.beskrivelse}</p>}
      {rad.løyper.length > 0 && (
        <p className="hjelp">{rad.løyper.join(', ')}</p>
      )}
      {(medEnheter || rad.stativ) && (
        <p className="hjelp">
          {[
            medEnheter && (rad.enheter === 1 ? '1 enhet' : `${rad.enheter} enheter`),
            rad.stativ && 'stativ eller fot',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      {/* Hele fordelingen, også trinnene ingen har fått: spørsmålet «hvem tar
          inntaket» skal kunne besvares med «ingen ennå». */}
      <dl className="postkort-ansvar">
        {steg.map((s) => {
          const hvem = rad.ansvar.find((a) => a.trinn === s)
          return (
            <div key={s} className={rad.mine.includes(s) ? 'din' : ''}>
              <dt>{oppgaveTekst(s)}</dt>
              <dd>{hvem?.navn ?? '—'}</dd>
            </div>
          )
        })}
      </dl>

      {rad.åpne > 0 && (
        <p className="krav-annen">
          {rad.åpne === 1 ? '1 åpen kommentar' : `${rad.åpne} åpne kommentarer`}
        </p>
      )}
      {rad.notat.map((n, i) => (
        <p key={i} className="hjelp">
          {n}
        </p>
      ))}
    </div>
  )
}

/**
 * Hvem som har hva: én linje per person, med trinnene og hvor mange som står
 * igjen.
 *
 * Står bare når noe er fordelt. Et lite løp fordeler ingenting, og da skal
 * oversikten se ut som før.
 */
function Fordeling({
  fordeling,
  valgt,
  onVelg,
}: {
  fordeling: Personfordeling[]
  /** Den lista er snevret inn til. */
  valgt: string | null
  onVelg: (navn: string) => void
}) {
  if (fordeling.length === 0) return null

  return (
    <section className="fordeling" aria-label="Hvem har hva">
      <h3>Hvem har hva</h3>
      <ul>
        {fordeling.map((person) => (
          <li key={person.navn}>
            <button
              className="lenkeknapp"
              title={`Vis bare postene til ${person.navn}`}
              aria-pressed={valgt === person.navn}
              onClick={() => onVelg(person.navn)}
            >
              {person.navn}
            </button>
            <span className="fordeling-trinn">
              {person.trinn
                .map(
                  ({ trinn, antall, igjen }) =>
                    `${oppgaveTekst(trinn)}: ${antall}` +
                    (igjen === 0 ? ' (ferdig)' : igjen < antall ? ` (${igjen} igjen)` : ''),
                )
                .join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
