import { ChevronDown, ChevronRight } from 'lucide-react'
import './PostoversiktDialog.css'
import { ArkHank } from './Ark'
import { Registersjekk } from './Registersjekk'
import type { Postregister } from '../lib/postregister'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  csvBlob,
  lastNedFil,
  norskTid,
  oversiktFilnavn,
  pdfBlob,
} from '../lib/eksport'
import { KONTROLLTRINN, sammePersonTekst } from '../lib/annen'
import { posterMedGjenstående, type Oppgave } from '../lib/oppgaver'
import { erViktigTagg, posterPerTagg, rensTagg } from '../lib/tagger'
import { STATE_LABEL, oppgaveTekst } from '../lib/status'
import { fordelingPerPerson, type Personfordeling } from '../lib/tildeling'
import {
  oppsummer,
  postoversikt,
  registersjekk,
  type OversiktRad,
  type OversiktArg,
} from '../lib/postoversikt'
import type { EventNaming } from '../lib/revisions'
import type { ControlState, ControlStatus, EventData } from '../lib/types'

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
  /** Gir et trinn på hver av postene til noen, eller frigir det. Uten: kan bare leses. */
  onTildel?: (controlIds: string[], trinn: ControlState, navn?: string) => void
  /** Setter samme status på hver av postene. Uten: kan bare leses. */
  onSettStatus?: (controlIds: string[], state: ControlState) => void
  /** Taggene som er kjent i arrangementet, som forslag. Se lib/tagger.ts. */
  kjenteTagger?: string[]
  /** Setter en tagg på hver av postene, eller tar den av. Uten: taggene kan bare leses. */
  onTagg?: (controlIds: string[], navn: string, på: boolean) => void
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
 * arbeidsbord: her hukes åtte poster av og gis til Jens, her settes status på
 * en hel runde som ble gjort uten telefon i hånda, og her ser man raden ved
 * siden av kartutsnittet den handler om.
 *
 * Den kan tas med ut av appen på to måter, fordi det er to ulike behov: et
 * regneark til den som skal regne videre, og en PDF til den som vil ha lista
 * på papir i bilen.
 */
export function PostoversiktDialog({
  event,
  statuses,
  annotations,
  controls,
  naming,
  register,
  kontrollAvAnnen,
  oppgaver,
  steg,
  kjenteNavn,
  onTildel,
  onSettStatus,
  kjenteTagger = [],
  onTagg,
  signatur,
  onClose,
  onSelect,
  forhåndsvisning,
}: PostoversiktDialogProps) {
  const rader = useMemo(
    () =>
      postoversikt({ event, statuses, annotations, controls, signatur, steg, register }),
    [event, statuses, annotations, controls, signatur, steg, register],
  )
  // Alle postene i arrangementet, også når lista viser et utvalg: en ledig
  // kode er en ingen løype bruker.
  const sjekk = useMemo(
    () => (register ? registersjekk(register, event.controls, statuses) : null),
    [register, event, statuses],
  )
  const sum = useMemo(() => oppsummer(rader), [rader])
  const fordeling = useMemo(
    () =>
      fordelingPerPerson(
        statuses.values(),
        steg,
        new Set(rader.map((r) => r.controlId)),
      ),
    [statuses, steg, rader],
  )

  /**
   * Postene som er huket av til en felles handling.
   *
   * Utvalget lever bare mens dialogen er åpen. Det er et håndgrep — «disse åtte
   * til Jens» — ikke en tilstand noen skal komme tilbake til.
   */
  const [valgt, setValgt] = useState<ReadonlySet<string>>(new Set())
  const fordelbare = steg.filter((s) => s !== 'planlagt')
  const [trinn, setTrinn] = useState<ControlState>(
    () => fordelbare.at(-1) ?? 'utsatt',
  )
  const [navn, setNavn] = useState('')
  const [nyStatus, setNyStatus] = useState<ControlState>(
    () => fordelbare.at(-1) ?? 'utsatt',
  )
  const [kolonner, setKolonner] = useState<Kolonnesett>('framdrift')
  const [taggnavn, setTaggnavn] = useState('')
  const taggbruk = useMemo(
    () => posterPerTagg(statuses.values(), new Set(rader.map((r) => r.controlId))),
    [statuses, rader],
  )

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

  const vendLøyper = (id: string) =>
    setÅpneLøyper((f) => {
      const neste = new Set(f)
      if (neste.has(id)) neste.delete(id)
      else neste.add(id)
      return neste
    })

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

  const velgRad = (id: string) => {
    // Intervallet regnes ut her, ikke inne i oppdateringen: `feste` flyttes til
    // den nye raden med en gang, og React kjører oppdateringen først når det
    // tegnes på nytt — da hadde festet allerede vært denne raden, og
    // intervallet blitt ett eneste trinn langt.
    const fra = rader.findIndex((r) => r.controlId === feste.current)
    const til = rader.findIndex((r) => r.controlId === id)
    const utvid = skift.current && fra >= 0 && fra !== til
    feste.current = id

    setValgt((f) => {
      const neste = new Set(f)
      if (utvid) {
        // Hele intervallet får den tilstanden raden man trykket på skulle
        // fått, så et skift-trykk aldri fjerner noe man nettopp krysset av.
        const på = !neste.has(id)
        for (const r of rader.slice(Math.min(fra, til), Math.max(fra, til) + 1)) {
          if (på) neste.add(r.controlId)
          else neste.delete(r.controlId)
        }
      } else if (neste.has(id)) neste.delete(id)
      else neste.add(id)
      return neste
    })
  }

  /**
   * Huker én post av fra kartutsnittet.
   *
   * Går utenom `velgRad`: der ligger skift-intervallet, som hører til en liste
   * man drar nedover. I kartet peker man på poster som ligger i nærheten av
   * hverandre i terrenget, ikke i lista, og et intervall mellom to koder ville
   * tatt med alt imellom.
   */
  const vendFraKart = (id: string) => {
    feste.current = id
    setValgt((f) => {
      const neste = new Set(f)
      if (neste.has(id)) neste.delete(id)
      else neste.add(id)
      return neste
    })
  }

  const alleValgt = rader.length > 0 && valgt.size === rader.length
  const vendAlle = () => {
    setValgt(alleValgt ? new Set() : new Set(rader.map((r) => r.controlId)))
    feste.current = null
  }

  const tømUtvalg = () => {
    setValgt(new Set())
    feste.current = null
  }

  const fordel = (til?: string) => {
    if (valgt.size === 0 || !onTildel) return
    onTildel([...valgt], trinn, til)
    tømUtvalg()
    setNavn('')
  }

  const tagg = (på: boolean) => {
    const navn = rensTagg(taggnavn)
    if (valgt.size === 0 || !navn || !onTagg) return
    onTagg([...valgt], navn, på)
    setTaggnavn('')
  }

  const settStatus = () => {
    if (valgt.size === 0 || !onSettStatus) return
    onSettStatus([...valgt], nyStatus)
    tømUtvalg()
  }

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
  // måtte lukke den for å laste den ned ville vært en omvei.
  const lastNed = (blob: Blob, endelse: string) => {
    lastNedFil(blob, oversiktFilnavn(naming, endelse))
  }

  return (
    <div className="overlegg" onClick={onClose}>
      <div
        className="dialog oversiktsflate"
        role="dialog"
        aria-label="Postoversikt"
        onClick={(e) => e.stopPropagation()}
      >
        <ArkHank onClose={onClose} />
        <h2>Postoversikt</h2>

        <p className="hjelp">
          {sum.poster} poster · {sum.utsatt} satt ut · {sum.enheter}{' '}
          stemplingsenheter · {sum.stativ} med stativ eller fot
          {sum.åpne > 0 ? ` · ${sum.åpne} åpne kommentarer` : ''}
        </p>

        {/* Samme kode to steder er ikke en smakssak: løperen stempler den ene
            og får den andre godkjent. Det står derfor som en advarsel, ikke
            som en kolonne man må lete i. */}
        {sum.duplikater.length > 0 && (
          <p className="feil">
            Samme kode brukes av flere poster: {sum.duplikater.join(', ')}
          </p>
        )}

        {/* Kodene mot klubbens postenheter: stort for en enhet med avvik, smått
            for koder utenfor registeret, og de ledige kodene som forslag. Se
            lib/postregister.ts. */}
        {register && sjekk && <Registersjekk register={register} sjekk={sjekk} />}

        {/* Poster som ikke har hatt to par øyne på seg. Står her framfor i
            postpanelet fordi det er her det kan gjøres noe med det: kvelden før
            løpet er det ennå tid til å sende noen ut, mens den som står ved
            posten ikke kan gjøre noe med at det var hen selv som satte den ut.
            Se lib/annen.ts. */}
        {KONTROLLTRINN.filter((t) => kontrollAvAnnen.includes(t)).map((t) => {
          const antall = rader.filter((r) => r.sammePerson.includes(t)).length
          return antall > 0 ? (
            <p key={t} className="krav-annen">
              {sammePersonTekst(t, antall)}
            </p>
          ) : null
        })}

        {/* Poster som er tatt videre med oppgaver stående igjen. Samme grunn
            som linja over: her er det ennå tid til å gjøre noe med det. Se
            lib/oppgaver.ts. */}
        <OppgaveLinje oppgaver={oppgaver} statuses={statuses} event={event} />

        {/* Hvem som har fått hva, per person. Et trykk på navnet velger ut
            postene deres: da ses de i kartutsnittet, og de kan gis til en
            annen eller frigis med verktøylinja under. Se
            `fordelingPerPerson` i lib/tildeling.ts. */}
        <Fordeling
          fordeling={fordeling}
          onVelg={(person) => {
            setValgt(new Set(person.poster))
            feste.current = null
            setKolonner('ansvar')
          }}
        />

        {/* Taggene som er i bruk, med antallet. Et trykk velger ut postene
            med taggen: da ses de i kartet, og «alle meldepostene» kan gis til
            én person eller tas av samlet. Se lib/tagger.ts. */}
        {taggbruk.length > 0 && (
          <section className="taggbruk" aria-label="Tagger">
            <h3>Tagger</h3>
            <ul className="taggrad">
              {taggbruk.map((t) => (
                <li key={t.navn}>
                  <button
                    className={erViktigTagg(t.navn) ? 'tagg viktig' : 'tagg'}
                    title={`Velg ut postene med taggen «${t.navn}»`}
                    onClick={() => {
                      setValgt(new Set(t.poster))
                      feste.current = null
                      setTaggnavn(t.navn)
                    }}
                  >
                    {t.navn} · {t.poster.length}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Kolonnene byttes framfor å legges ved siden av hverandre, se
            `Kolonnesett`. Knappene står over tabellen, der de gjelder. */}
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

        {/* Arbeidet med et utvalg gjøres her, ikke i postpanelet: her ligger
            hele lista foran en, og «disse åtte ble satt ut i går» eller «du tar
            31–38» er ett håndgrep framfor åtte. Linja dukker opp først når noe
            er huket av — en verktøylinje som alltid står der, er en linje man
            leser forbi. Se lib/tildeling.ts.

            De to gruppene gjør helt ulike ting med de samme postene, og har
            derfor hver sin overskrift som sier hva. Uten dem er to nedtrekk med
            de samme trinnavnene i ikke til å skille fra hverandre.

            Statusen står først. Den er det man kommer hit for oftest — en runde
            er gjort, og lista skal si det — mens fordelingen gjøres én gang før
            løpet. */}
        {valgt.size > 0 && (
          <div className="fordel-linje">
            <div className="fordel-topp">
              <span className="fordel-tall">
                {valgt.size === 1
                  ? '1 post valgt'
                  : `${valgt.size} poster valgt`}
              </span>
              <button className="liten" onClick={tømUtvalg}>
                Nullstill utvalget
              </button>
            </div>

            {/* Statusen settes på hele utvalget på én gang. Det er runden som
                faktisk skjer: fire poster ble hentet inn samtidig, og å måtte
                åpne hver av dem i kartet for å si det er fire omveier. */}
            {onSettStatus && (
              <fieldset className="fordel-gruppe">
                <legend>Sett status på postene</legend>
                <select
                  value={nyStatus}
                  onChange={(e) => setNyStatus(e.target.value as ControlState)}
                  aria-label="Status"
                >
                  {['problem', ...steg].map((s) => (
                    <option key={s} value={s}>
                      {STATE_LABEL[s as ControlState]}
                    </option>
                  ))}
                </select>
                <button className="primar" onClick={settStatus}>
                  Sett status
                </button>
              </fieldset>
            )}

            {/* «Hardt underlag» på seks poster er ett håndgrep her, framfor
                seks turer innom postpanelet. */}
            {onTagg && (
              <fieldset className="fordel-gruppe">
                <legend>Tagg postene</legend>
                <input
                  type="text"
                  list="oversikt-tagger"
                  value={taggnavn}
                  placeholder="Tagg"
                  onChange={(e) => setTaggnavn(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && tagg(true)}
                  aria-label="Taggen"
                />
                <datalist id="oversikt-tagger">
                  {kjenteTagger.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <button
                  className="primar"
                  disabled={!taggnavn.trim()}
                  onClick={() => tagg(true)}
                >
                  Sett på
                </button>
                <button disabled={!taggnavn.trim()} onClick={() => tagg(false)}>
                  Ta av
                </button>
              </fieldset>
            )}

            {onTildel && (
              <fieldset className="fordel-gruppe">
                <legend>Gi en oppgave til noen</legend>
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
                  list="oversikt-navn"
                  value={navn}
                  placeholder="Navn"
                  onChange={(e) => setNavn(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === 'Enter' && navn.trim() && fordel(navn.trim())
                  }
                  aria-label="Hvem"
                />
                <datalist id="oversikt-navn">
                  {kjenteNavn.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
                <button
                  className="primar"
                  disabled={!navn.trim()}
                  onClick={() => fordel(navn.trim())}
                >
                  Gi oppgaven
                </button>
                {/* Å frigi er like ofte det man vil: en fordeling som viste seg
                    feil, skal kunne tas tilbake uten å måtte gjettes bort. */}
                <button onClick={() => fordel(undefined)}>Frigi</button>
              </fieldset>
            )}
          </div>
        )}

        {/* På en telefon står statusen langt til høyre, og skyggen ved kanten
            drukner i teksten som kuttes der. */}
        <p className="hjelp oversikt-rullehint">
          {kolonner === 'framdrift' ? 'Status, enheter og stativ' : 'Flere kolonner'} står til
          høyre — dra tabellen sidelengs.
        </p>
        <div className="oversiktsrom">
          <div className="tabellrom">
            <table className="oversikt">
              <thead>
                <tr>
                  <th>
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
                  </th>
                  <th>Kode</th>
                  <th>
                    {/* Pila slår ut navnene på alle postene på én gang, for
                        den som skal lese gjennom fordelingen mellom løypene. */}
                    <button
                      className="kolonneknapp"
                      aria-expanded={alleLøyper}
                      onClick={vendAlleLøyper}
                    >
                      Løyper{' '}
                      {alleLøyper ? (
                        <ChevronDown className="i-tekst" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="i-tekst" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  {kolonner === 'framdrift' ? (
                    <>
                      <th>Beskrivelse</th>
                      <th>Status</th>
                      <th className="tall">Enheter</th>
                      <th>Stativ</th>
                      <th>Oppgaver</th>
                      <th>Sist endret</th>
                      <th>Kommentarer og notat</th>
                    </>
                  ) : (
                    <>
                      <th>Status</th>
                      {fordelbare.map((s) => (
                        <th key={s} className="oppgavekolonne">
                          {oppgaveTekst(s)}
                        </th>
                      ))}
                      <th>Sist endret</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {rader.map((rad) => (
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
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={valgt.has(rad.controlId)}
                        onClick={(e) => {
                          skift.current = e.shiftKey
                        }}
                        onChange={() => velgRad(rad.controlId)}
                        aria-label={`Velg post ${rad.kode}`}
                      />
                    </td>
                    {/* Koden er en knapp, ikke bare en celle med et trykk på
                        raden: uten den ville lista vært umulig å komme gjennom
                        med tastatur eller skjermleser. Raden tar imot trykket
                        også, for den som sikter med en finger. */}
                    <th scope="row">
                      <button
                        className="lenkeknapp"
                        onClick={(e) => {
                          e.stopPropagation()
                          trykkRad(rad.controlId)
                        }}
                      >
                        {rad.kode}
                      </button>
                      {rad.varKode && (
                        <small className="panel-rolle"> var {rad.varKode}</small>
                      )}
                      {/* Avviket står i raden også, ikke bare i advarselen
                          over: det er her man leter når enhetene skal pakkes. */}
                      {rad.register === 'avvik' && (
                        <small className="registermerke"> avvik</small>
                      )}
                      {rad.register === 'opptatt' && (
                        <small className="panel-rolle"> opptatt</small>
                      )}
                      {rad.register === 'ukjent' && (
                        <small className="panel-rolle" title="Koden står ikke i klubbens postregister">
                          {' '}
                          ikke i registeret
                        </small>
                      )}
                      {rad.tagger.length > 0 && (
                        <span className="taggrad liten">
                          {rad.tagger.map((t) => (
                            <span key={t} className={erViktigTagg(t) ? 'tagg viktig' : 'tagg'}>
                              {t}
                            </span>
                          ))}
                        </span>
                      )}
                    </th>
                    <LøypeCelle
                      rad={rad}
                      vis={alleLøyper || åpneLøyper.has(rad.controlId)}
                      onVend={() => vendLøyper(rad.controlId)}
                    />
                    {kolonner === 'framdrift' ? (
                      <>
                        <td className="beskrivelse">{rad.beskrivelse}</td>
                        <td>
                          <span
                            className={`prikk ${rad.state}`}
                            aria-hidden="true"
                          />
                          {rad.statusTekst}
                        </td>
                        <td className="tall">{rad.enheter}</td>
                        <td>{rad.stativ ? 'Ja' : ''}</td>
                        <td>
                          {rad.ansvar.map(({ trinn: t, navn: hvem }) => (
                            <span
                              key={t}
                              className={`ansvar-par${
                                rad.mine.includes(t) ? ' din' : ''
                              }`}
                            >
                              {oppgaveTekst(t)}: {hvem}
                            </span>
                          ))}
                        </td>
                        <td>{sistEndret(rad)}</td>
                        <td>
                          {[rad.åpne > 0 ? `${rad.åpne} åpne` : '', ...rad.notat]
                            .filter(Boolean)
                            .join(' · ')}
                        </td>
                      </>
                    ) : (
                      <>
                        <td>
                          <span
                            className={`prikk ${rad.state}`}
                            aria-hidden="true"
                          />
                          {rad.statusTekst}
                        </td>
                        {/* Én kolonne per trinn. En tom celle er også et svar:
                            det er den ingen har fått ennå. */}
                        {fordelbare.map((s) => {
                          const hvem = rad.ansvar.find((a) => a.trinn === s)
                          return (
                            <td
                              key={s}
                              className={rad.mine.includes(s) ? 'din' : ''}
                            >
                              {hvem?.navn ?? ''}
                            </td>
                          )
                        })}
                        <td>{sistEndret(rad)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {rader.length === 0 && (
              <p className="hjelp">Ingen poster i arrangementet.</p>
            )}
          </div>

          {forhåndsvisning && (
            <aside className="forhandsvisning" aria-label="Valgt post">
              <Postkort rad={markertRad} onSelect={onSelect} steg={fordelbare} />
              <div className="forhandsvisning-kart">
                {forhåndsvisning({
                  markert,
                  valgte: valgt,
                  onVelg: vendFraKart,
                })}
              </div>
            </aside>
          )}
        </div>

        <div className="knapperad fyll">
          <button
            className="primar"
            onClick={() => lastNed(csvBlob(rader), '.csv')}
          >
            Last ned regneark
          </button>
          <button onClick={() => lastNed(pdfBlob(rader, naming), '.pdf')}>
            Last ned PDF
          </button>
          <button onClick={onClose}>Lukk</button>
        </div>
      </div>
    </div>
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
  onSelect,
}: {
  rad: OversiktRad | null
  steg: ControlState[]
  onSelect: (controlId: string) => void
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

      {rad.tagger.length > 0 && (
        <p className="taggrad">
          {rad.tagger.map((t) => (
            <span key={t} className={erViktigTagg(t) ? 'tagg viktig' : 'tagg'}>
              {t}
            </span>
          ))}
        </p>
      )}
      {rad.beskrivelse && <p>{rad.beskrivelse}</p>}
      {rad.løyper.length > 0 && (
        <p className="hjelp">{rad.løyper.join(', ')}</p>
      )}
      <p className="hjelp">
        {rad.enheter === 1 ? '1 enhet' : `${rad.enheter} enheter`}
        {rad.stativ ? ' · stativ eller fot' : ''}
      </p>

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
 * Linja om sjekkpunkter som ikke er huket av.
 *
 * Bare poster som faktisk er tatt til trinnet telles: en post som ikke er
 * kontrollert ennå har ikke glemt kontrollørens oppgaver, den venter bare på
 * kontrolløren. Se `posterMedGjenstående` i lib/oppgaver.ts.
 */
function OppgaveLinje({
  oppgaver,
  statuses,
  event,
}: {
  oppgaver: Oppgave[]
  statuses: Map<string, ControlStatus>
  event: EventData
}) {
  // Slaget til hver post: et punkt som bare gjelder start, mangler ikke på resten.
  const slag = new Map(event.controls.map((c) => [c.id, c.kind]))
  const antall = posterMedGjenstående(oppgaver, [...statuses.values()], (id) =>
    slag.get(id),
  )
  if (antall === 0) return null

  return (
    <p className="krav-oppgaver">
      {antall === 1
        ? '1 post er tatt videre med sjekkpunkter som ikke er huket av.'
        : `${antall} poster er tatt videre med sjekkpunkter som ikke er huket av.`}
    </p>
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
  onVelg,
}: {
  fordeling: Personfordeling[]
  onVelg: (person: Personfordeling) => void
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
              title={`Velg ut postene til ${person.navn}`}
              onClick={() => onVelg(person)}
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
