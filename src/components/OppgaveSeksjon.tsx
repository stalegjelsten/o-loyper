import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  GJELDER,
  GJELDER_NAVN,
  OPPGAVETRINN,
  OPPGAVE_EIER,
  forTrinn,
  forslagFor,
  type Avgrensning,
  type Gjelder,
  type Oppgave,
} from '../lib/oppgaver'
import type { Postmarkering } from '../lib/postmarkering'
import { FORSLAG_TAGGER, harTagg, rensTagg } from '../lib/tagger'
import { STATE_LABEL } from '../lib/status'
import type { ControlState } from '../lib/types'

export interface OppgaveSeksjonProps {
  oppgaver: Oppgave[]
  /** Trinnene arrangementet bruker, se lib/status.ts. */
  steg: ControlState[]
  /** Hva som står ute på postene, som avgjør forslagene. Se lib/postmarkering.ts. */
  postmarkering?: Postmarkering | null
  onNy: (trinn: ControlState, tekst: string) => void
  onEndre: (oppgave: Oppgave, tekst: string) => void
  /** Avgrenser sjekkpunktet til et slag post eller en tagg; tomt er alle. */
  onGjelder?: (oppgave: Oppgave, avgrensning: Avgrensning) => void
  /** Taggene som er kjent i arrangementet, se lib/tagger.ts. */
  kjenteTagger?: string[]
  onFjern: (id: string) => void
  /** Trinnet som skal rulles fram, når man kommer fra trinnet i lista over. */
  fokus?: ControlState | null
}

/**
 * Oppgavene laget gir hverandre, skrevet ned én gang per arrangement.
 *
 * Dette er stedet løypeleggeren sier det hen ellers ville sagt i en melding
 * kvelden før: at løpet går på Emitag så batteriet må leses av, at flagget må
 * henge så det ses fra stien, at bukkene er lånt og står ustøtt. Skrevet her
 * møter beskjeden den som faktisk gjør arbeidet, på hver eneste post, med en
 * rute å huke av i — se `Sjekkliste` i components/ControlSheet.tsx.
 *
 * Oppgavene står under trinnet de hører til, og trinnet er skrevet som en
 * person framfor som en status: «Kontrolløren skal». Det er lettere å komme på
 * hva prøveløperen bør se etter enn hva som hører hjemme under ordet
 * «prøveløpt» — og det er den forskjellen som avgjør om lista blir fylt ut.
 */
export function OppgaveSeksjon({
  oppgaver,
  steg,
  postmarkering,
  onNy,
  onEndre,
  onGjelder,
  kjenteTagger = [...FORSLAG_TAGGER],
  onFjern,
  fokus,
}: OppgaveSeksjonProps) {
  // Punktene som gjelder én bestemt post, står i postpanelet der de ble
  // skrevet. Her ville de vært seksti lister med ett punkt hver.
  const felles = oppgaver.filter((o) => !o.post)
  const forPoster = oppgaver.filter((o) => o.post && !o.deletedAt).length
  // Trinn arrangementet har, og dessuten trinn som alt har oppgaver: en oppgave
  // på et trinn som siden ble slått av, må fortsatt kunne fjernes. Var den
  // usynlig, ville den ligget og ventet på dagen noen slår trinnet på igjen.
  const trinn = OPPGAVETRINN.filter(
    (t) => steg.includes(t) || forTrinn(felles, t).length > 0,
  )

  return (
    <>
      <p className="hjelp">
        Skriv ned det du ellers ville sagt i en melding kvelden før.
        Sjekkpunktene møter den som gjør oppgaven, på hver post, med en rute å
        huke av i.
      </p>

      <ul className="oppgavetrinn">
        {trinn.map((t) => (
          <TrinnBolk
            key={t}
            trinn={t}
            oppgaver={forTrinn(felles, t)}
            kjenteTagger={kjenteTagger}
            av={!steg.includes(t)}
            fokus={fokus === t}
            postmarkering={postmarkering}
            onNy={onNy}
            onEndre={onEndre}
            onGjelder={onGjelder}
            onFjern={onFjern}
          />
        ))}
      </ul>

      <p className="hjelp">
        Sjekklistene deles med klubben, som trinnene: den som legger løypa skal
        kunne be kontrolløren og prøveløperen om noe. «Gjelder» avgrenser et
        punkt til poster, start, mål eller postene med en tagg (som «Hardt
        underlag» eller «Meldepost»). Taggene settes på postene i postpanelet,
        under «Mer om posten», eller på flere samtidig i postoversikten. Det
        som gjelder én bestemt post, legger du til samme sted i postpanelet.
      </p>
      {forPoster > 0 && (
        <p className="hjelp">
          {forPoster === 1
            ? '1 sjekkpunkt gjelder en enkelt post, og står i postpanelet.'
            : `${forPoster} sjekkpunkter gjelder enkeltposter, og står i postpanelet.`}
        </p>
      )}
    </>
  )
}

/** Én oppgave med sjekkpunktene sine, forslagene og feltet for et nytt. */
function TrinnBolk({
  trinn,
  oppgaver,
  av,
  fokus,
  postmarkering,
  onNy,
  onEndre,
  onGjelder,
  kjenteTagger,
  onFjern,
}: {
  trinn: ControlState
  oppgaver: Oppgave[]
  kjenteTagger: string[]
  /** Trinnet er slått av for arrangementet, men har oppgaver liggende. */
  av: boolean
  fokus: boolean
  postmarkering?: Postmarkering | null
  onNy: (trinn: ControlState, tekst: string) => void
  onEndre: (oppgave: Oppgave, tekst: string) => void
  onGjelder?: (oppgave: Oppgave, avgrensning: Avgrensning) => void
  onFjern: (id: string) => void
}) {
  const [utkast, setUtkast] = useState<string | null>(null)
  const bolk = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (fokus) bolk.current?.scrollIntoView?.({ block: 'start' })
  }, [fokus])

  const lagre = () => {
    const rein = utkast?.trim()
    if (rein) onNy(trinn, rein)
    setUtkast(null)
  }

  // Forslag som allerede står i lista er ikke forslag lenger. Uten dette ville
  // et trykk på det samme forslaget gitt to like linjer å huke av.
  const brukt = new Set(oppgaver.map((o) => o.tekst))
  const forslag = forslagFor(trinn, postmarkering).filter((f) => !brukt.has(f))

  return (
    <li ref={bolk} className={av ? 'av' : ''}>
      <h4>
        {OPPGAVE_EIER[trinn] ?? `${STATE_LABEL[trinn]}:`}
        {av && (
          <small className="fast">
            Trinnet er slått av for dette arrangementet.
          </small>
        )}
      </h4>

      {oppgaver.length > 0 && (
        <ul className="oppgaveliste">
          {oppgaver.map((o) => (
            <Rad
              key={o.id}
              oppgave={o}
              onEndre={(tekst) => onEndre(o, tekst)}
              kjenteTagger={kjenteTagger}
              onGjelder={onGjelder ? (g) => onGjelder(o, g) : undefined}
              onFjern={() => onFjern(o.id)}
            />
          ))}
        </ul>
      )}

      {utkast === null ? (
        <div className="knapperad">
          <button onClick={() => setUtkast('')}>+ Nytt sjekkpunkt</button>
        </div>
      ) : (
        <div className="felt">
          <label htmlFor={`ny-oppgave-${trinn}`}>Nytt sjekkpunkt</label>
          <textarea
            id={`ny-oppgave-${trinn}`}
            rows={2}
            autoFocus
            placeholder="For eksempel: les av batterinivået på postenheten"
            value={utkast}
            onChange={(e) => setUtkast(e.target.value)}
          />
          <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
            <button className="primar" disabled={!utkast.trim()} onClick={lagre}>
              Legg til
            </button>
            <button onClick={() => setUtkast(null)}>Avbryt</button>
          </div>
        </div>
      )}

      {/* Et tomt felt med en pluss-knapp er en liste ingen fyller ut. Den som
          setter opp løpet vet godt hva kontrolløren bør se etter, men kommer
          ikke på det stående foran et tomt felt — se `forslagFor` i lib/oppgaver.ts. */}
      {forslag.length > 0 && (
        <div className="forslag">
          <span className="hjelp">Vanlige:</span>
          {forslag.map((f) => (
            <button key={f} className="forslagsknapp" onClick={() => onNy(trinn, f)}>
              + {f}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}

/**
 * Én oppgave i lista, som kan skrives om eller fjernes.
 *
 * Teksten redigeres på stedet framfor i en dialog: en oppgave er én setning,
 * og den rettes gjerne rett etter at den ble skrevet — «postbukk» skulle vært
 * «postbukk og flagg». En dialog for det ville vært to trykk for et komma.
 */
function Rad({
  oppgave,
  kjenteTagger,
  onEndre,
  onGjelder,
  onFjern,
}: {
  oppgave: Oppgave
  kjenteTagger: string[]
  onEndre: (tekst: string) => void
  onGjelder?: (avgrensning: Avgrensning) => void
  onFjern: () => void
}) {
  const [utkast, setUtkast] = useState<string | null>(null)
  /** Navnet på en ny tagg, mens det skrives. */
  const [nyTagg, setNyTagg] = useState<string | null>(null)
  // Taggen punktet viser til, også om ingen post har den ennå.
  const tagger =
    oppgave.tagg && !harTagg(kjenteTagger, oppgave.tagg)
      ? [...kjenteTagger, oppgave.tagg]
      : kjenteTagger
  const verdi = oppgave.tagg
    ? `tagg:${tagger.find((t) => harTagg([t], oppgave.tagg!)) ?? oppgave.tagg}`
    : (oppgave.gjelder ?? 'alle')

  const velg = (v: string) => {
    if (!onGjelder) return
    if (v === 'ny-tagg') setNyTagg('')
    else if (v.startsWith('tagg:')) onGjelder({ tagg: v.slice(5) })
    else onGjelder(v === 'alle' ? {} : { gjelder: v as Gjelder })
  }

  const lagreTagg = () => {
    const rein = rensTagg(nyTagg ?? '')
    if (rein && onGjelder) onGjelder({ tagg: rein })
    setNyTagg(null)
  }

  const lagre = () => {
    const rein = utkast?.trim()
    if (rein && rein !== oppgave.tekst) onEndre(rein)
    setUtkast(null)
  }

  if (utkast !== null) {
    return (
      <li>
        <div className="felt">
          <textarea
            rows={2}
            autoFocus
            aria-label="Teksten på sjekkpunktet"
            value={utkast}
            onChange={(e) => setUtkast(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setUtkast(null)
            }}
          />
          <div className="knapperad" style={{ marginTop: 'var(--rom-2)' }}>
            <button className="primar" disabled={!utkast.trim()} onClick={lagre}>
              Lagre
            </button>
            <button onClick={() => setUtkast(null)}>Avbryt</button>
          </div>
        </div>
      </li>
    )
  }

  return (
    <li className="oppgaverad">
      <button
        className="oppgavetekst"
        onClick={() => setUtkast(oppgave.tekst)}
        aria-label={`Endre sjekkpunktet «${oppgave.tekst}»`}
      >
        {oppgave.tekst}
        {oppgave.by && <small>Skrevet av {oppgave.by}</small>}
      </button>
      {/* Slaget post punktet gjelder: «postbukken står stødig» har ingen
          mening på start. Se `Oppgave.gjelder` i lib/oppgaver.ts. */}
      {onGjelder && (
        <select
          className="oppgavegjelder"
          value={verdi}
          aria-label={`Gjelder for sjekkpunktet «${oppgave.tekst}»`}
          title="Hvilke poster sjekkpunktet gjelder"
          onChange={(e) => velg(e.target.value)}
        >
          <option value="alle">{GJELDER_NAVN.alle}</option>
          {GJELDER.map((g) => (
            <option key={g} value={g}>
              {GJELDER_NAVN[g]}
            </option>
          ))}
          {/* Postene med en tagg: «Bruk bormaskin» bare der det er hardt
              underlag. Se `Oppgave.tagg`. */}
          <optgroup label="Poster med taggen">
            {tagger.map((t) => (
              <option key={t} value={`tagg:${t}`}>
                {t}
              </option>
            ))}
            <option value="ny-tagg">Ny tagg …</option>
          </optgroup>
        </select>
      )}
      {nyTagg !== null && (
        <span className="taggny">
          <input
            type="text"
            autoFocus
            aria-label="Navnet på den nye taggen"
            placeholder="Navnet på taggen"
            value={nyTagg}
            onChange={(e) => setNyTagg(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') lagreTagg()
              if (e.key === 'Escape') setNyTagg(null)
            }}
          />
          <button className="primar" disabled={!nyTagg.trim()} onClick={lagreTagg}>
            OK
          </button>
        </span>
      )}
      <button
        className="oppgavefjern"
        onClick={onFjern}
        aria-label={`Fjern sjekkpunktet «${oppgave.tekst}»`}
        title="Fjern"
      >
        <X aria-hidden="true" />
      </button>
    </li>
  )
}
