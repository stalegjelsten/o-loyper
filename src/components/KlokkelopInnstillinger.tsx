import { useEffect, useState } from 'react'
import {
  DAGER_MAKS,
  type Klokkeløp,
  type Løpsendring,
  MAKS_LØPSTITTEL,
  OPPLASTINGER,
  type Opplasting,
  senesteUtløp,
  visesFra,
} from '../lib/klokkelop'
import type { Klokkeløpendring } from '../lib/server'
import {
  type Bibliotekvalg,
  iBiblioteket,
  MAKS_BIBLIOTEKBESKRIVELSE,
  sluttAvDagen,
  somDato,
} from '../lib/bibliotek'
import type { Løperlister } from '../lib/loperliste'
import { Gaflingstildeling } from './Gaflingstildeling'

const RADIUSER = [10, 15, 20, 25, 30]

/** Hva hvert valg for opplasting betyr, under velgeren. */
const OPPLASTINGSHJELP: Record<Opplasting, string> = {
  klubb:
    'På resultatsida kan de som er logget inn i appen, laste opp spor (GPX eller FIT), for seg selv eller andre løpere.',
  eventor:
    'Også løpere fra andre klubber kan laste opp, med brukeren sin i Eventor. Gjelder når tjenesten har Eventor-innlogging.',
  alle: 'Hvem som helst med koden kan laste opp spor på resultatsida, uten å logge inn.',
}

/** Et tidspunkt i ms som verdi i et `datetime-local`-felt, i lokal tid. */
export function somLokalTid(ms: number): string {
  const d = new Date(ms)
  const to = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${to(d.getMonth() + 1)}-${to(d.getDate())}T${to(d.getHours())}:${to(d.getMinutes())}`
}

/** Verdien i et `datetime-local`-felt som ms, eller `null` når det er tomt eller ugyldig. */
export function fraLokalTid(verdi: string): number | null {
  if (!verdi) return null
  const ms = new Date(verdi).getTime()
  return Number.isFinite(ms) ? ms : null
}

// --- Feltene et nytt løp og et som er laget, har felles --------------------------

interface Feltprops<T> {
  id: string
  verdi: T
  disabled?: boolean
  onVelg: (verdi: T) => void
}

/** Hvor nær posten klokka må være for å stemple. */
export function Radiusfelt({ id, verdi, disabled, onVelg }: Feltprops<number>) {
  const valg = RADIUSER.includes(verdi) ? RADIUSER : [...RADIUSER, verdi].sort((a, b) => a - b)
  return (
    <div className="felt">
      <label htmlFor={id}>Stempler innenfor</label>
      <select id={id} value={verdi} disabled={disabled} onChange={(e) => onVelg(Number(e.target.value))}>
        {valg.map((r) => (
          <option key={r} value={r}>
            {r} meter
          </option>
        ))}
      </select>
      <p className="hjelp">
        GPS-en på klokka bommer gjerne 5–15 meter i skog. For tett gir poster som ikke stempler; for
        vidt stempler før du er der.
      </p>
    </div>
  )
}

/** Om løperne kan se vei og kart på klokka. */
export function Hjelpfelt({ id, verdi, disabled, onVelg }: Feltprops<boolean>) {
  return (
    <div className="felt">
      <label className="avkryss">
        <input
          id={id}
          type="checkbox"
          checked={verdi}
          disabled={disabled}
          onChange={(e) => onVelg(e.target.checked)}
        />
        Løperne kan få hjelp på klokka
      </label>
      <p className="hjelp">
        «Vis vei» (pil og avstand) og kartet i menyen på klokka. Strekkene der løperen så på dem,
        merkes med † og teller ikke når beste strekk regnes ut.
      </p>
    </div>
  )
}

export function Offentligfelt({ id, verdi, disabled, onVelg }: Feltprops<boolean>) {
  return (
    <div className="felt">
      <label className="avkryss">
        <input
          id={id}
          type="checkbox"
          checked={verdi}
          disabled={disabled}
          onChange={(e) => onVelg(e.target.checked)}
        />
        Resultatene og sporene er offentlige
      </label>
      <p className="hjelp">
        Offentlige: resultatsida kan ses av alle med koden med en gang, og sporene fra tidspunktet
        for kartet og sporene. Først da står løpet i løpsarkivet for dem som ikke er logget inn,
        siden koden der gir postene. Ellers, som er standard for et nytt løp, bare av dem som er
        logget inn. Resultatene og sporene er personopplysninger om løperne: gjør løpet offentlig
        bare når de vet det. Løperne kan også holde sitt eget løp privat på klokka: da kommer
        verken tidene eller sporet hit.
      </p>
    </div>
  )
}

export function Opplastingsfelt({ id, verdi, disabled, onVelg }: Feltprops<Opplasting>) {
  return (
    <div className="felt">
      <label htmlFor={id}>Hvem kan laste opp spor</label>
      <select id={id} value={verdi} disabled={disabled} onChange={(e) => onVelg(e.target.value as Opplasting)}>
        {OPPLASTINGER.map((o) => (
          <option key={o.verdi} value={o.verdi}>
            {o.navn}
          </option>
        ))}
      </select>
      <p className="hjelp">{OPPLASTINGSHJELP[verdi]}</p>
    </div>
  )
}

// --- Innstillingene ---------------------------------------------------------------

/** Alt som kan endres ved et løp som er laget. Resultatene står for seg i dialogen. */
export function KlokkelopInnstillinger({
  løp,
  jobber,
  løperlister,
  onEndre,
}: {
  løp: Klokkeløp
  jobber: boolean
  /** Løperlistene i arrangementet, til å hente tildelingen fra. */
  løperlister?: Løperlister
  /** Lagrer endringen. Svarer om det gikk. */
  onEndre: (endring: Klokkeløpendring) => Promise<boolean>
}) {
  return (
    <div className="klokkelop-innstillinger">
      <Løpsfelt løp={løp} jobber={jobber} onEndre={onEndre} />
      {løp.løyper.some((l) => l.gafling) && (
        <section>
          <h4>Hvem løper hva</h4>
          <Gaflingstildeling løp={løp} løperlister={løperlister} onSett={(tildeling) => onEndre({ tildeling })} />
        </section>
      )}
      <section>
        <h4>Hvem ser hva</h4>
        <Offentligfelt
          id={`offentlig-${løp.id}`}
          verdi={løp.offentlig !== false}
          disabled={jobber}
          onVelg={(offentlig) => void onEndre({ offentlig })}
        />
        <Visningsfelt løp={løp} jobber={jobber} onSett={(visningFra) => void onEndre({ visningFra })} />
        <Opplastingsfelt
          id={`opplasting-${løp.id}`}
          verdi={løp.opplasting ?? 'klubb'}
          disabled={jobber}
          onVelg={(opplasting) => void onEndre({ opplasting })}
        />
      </section>
      <section>
        <h4>Treningsbiblioteket</h4>
        <Bibliotekfelt løp={løp} jobber={jobber} onSett={(bibliotek) => void onEndre({ bibliotek })} />
      </section>
    </div>
  )
}

/**
 * Navnet, radiusen, når koden går ut og hjelpen på klokka. Feltene viser det
 * løpet har til noe er skrevet, så resultatene som hentes mens dialogen står
 * åpen, ikke tar bort det som er halvferdig.
 */
function Løpsfelt({
  løp,
  jobber,
  onEndre,
}: {
  løp: Klokkeløp
  jobber: boolean
  onEndre: (endring: Klokkeløpendring) => Promise<boolean>
}) {
  const [utkast, setUtkast] = useState<{ tittel?: string; radius?: number; utløper?: string; hjelp?: boolean }>({})
  const nå = Date.now()
  const tittel = utkast.tittel ?? løp.tittel
  const radius = utkast.radius ?? løp.radius
  const hjelp = utkast.hjelp ?? løp.hjelp
  const utløper = utkast.utløper ?? somLokalTid(løp.utløper)
  const iBibl = iBiblioteket(løp.bibliotek, nå)
  const åpent = løp.utløper > nå

  const endring: Løpsendring = {}
  if (tittel.trim() !== løp.tittel) endring.tittel = tittel.trim()
  if (radius !== løp.radius) endring.radius = radius
  if (hjelp !== løp.hjelp) endring.hjelp = hjelp
  const tid = fraLokalTid(utløper)
  // Feltet har bare minuttene: det samme minuttet er ingen endring.
  if (!iBibl && tid !== null && utløper !== somLokalTid(løp.utløper)) endring.utløper = tid
  const forSent = endring.utløper !== undefined && endring.utløper > senesteUtløp(nå)
  const endret = Object.keys(endring).length > 0
  const gyldig = tittel.trim().length > 0 && (iBibl || tid !== null) && !forSent
  // Uten et eget tidspunkt følger kartet og sporene koden (`visesFra`).
  const følgerKoden = løp.visningFra == null && !løp.bibliotek

  return (
    <form
      aria-label={`Innstillinger for ${løp.tittel}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (!endret || !gyldig || jobber) return
        void onEndre(endring).then((ok) => ok && setUtkast({}))
      }}
    >
      <div className="felt">
        <label htmlFor={`tittel-${løp.id}`}>Navn</label>
        <input
          id={`tittel-${løp.id}`}
          type="text"
          value={tittel}
          maxLength={MAKS_LØPSTITTEL}
          onChange={(e) => setUtkast({ ...utkast, tittel: e.target.value })}
        />
      </div>
      {iBibl ? (
        <p className="hjelp">Koden virker så lenge løpet ligger i treningsbiblioteket.</p>
      ) : (
        <div className="felt">
          <label htmlFor={`utløper-${løp.id}`}>Koden virker til</label>
          <div className="knapperad">
            <input
              id={`utløper-${løp.id}`}
              type="datetime-local"
              value={utløper}
              max={somLokalTid(senesteUtløp(nå))}
              onChange={(e) => setUtkast({ ...utkast, utløper: e.target.value })}
            />
            {åpent && (
              <button
                type="button"
                disabled={jobber}
                onClick={() => {
                  const spørsmål = `Stenge koden til «${løp.tittel}» nå? Ingen flere kan bli med, men de som er ute, kan løpe ferdig.`
                  const kartet = følgerKoden ? ' Kartet og sporene kan ses fra det samme øyeblikket.' : ''
                  if (!confirm(spørsmål + kartet)) return
                  void onEndre({ utløper: Date.now() }).then(
                    (ok) => ok && setUtkast(({ utløper: _u, ...rest }) => rest),
                  )
                }}
              >
                Steng nå
              </button>
            )}
          </div>
          <p className="hjelp">
            {forSent
              ? `Koden kan virke i høyst ${DAGER_MAKS} dager fra i dag. Skal løpet stå lenger, legger du det i treningsbiblioteket.`
              : åpent
                ? 'Etterpå kan ingen flere bli med, men de som er ute, kan løpe ferdig og sende tidene.'
                : 'Koden er gått ut. Velg et senere tidspunkt for å åpne løpet igjen, med den samme koden.'}
            {følgerKoden && !forSent
              ? åpent
                ? ' Kartet og sporene kan ses fra det samme tidspunktet.'
                : ' Kartet og sporene stenges da til det nye tidspunktet.'
              : ''}
          </p>
        </div>
      )}
      <Radiusfelt
        id={`radius-${løp.id}`}
        verdi={radius}
        onVelg={(r) => setUtkast({ ...utkast, radius: r })}
      />
      <Hjelpfelt id={`hjelp-${løp.id}`} verdi={hjelp} onVelg={(h) => setUtkast({ ...utkast, hjelp: h })} />
      {endring.radius !== undefined && (
        <p className="hjelp">
          Klokkene får den nye radiusen når løperen velger løype. Det klokkene alt har stemplet, står,
          men postene som er funnet i sporene, og tidene fra opplastede filer regnes om.
        </p>
      )}
      {endring.hjelp !== undefined && (
        <p className="hjelp">
          En klokke som alt er med i løpet, får det nye valget om hjelp når løperen taster koden på nytt.
        </p>
      )}
      <div className="knapperad">
        <button className="primar" type="submit" disabled={jobber || !endret || !gyldig}>
          Lagre endringene
        </button>
        {Object.keys(utkast).length > 0 && (
          <button type="button" disabled={jobber} onClick={() => setUtkast({})}>
            Angre
          </button>
        )}
      </div>
    </form>
  )
}

/** Når kartet og sporene kan ses av alle med koden, og knapper for å flytte det. */
function Visningsfelt({
  løp,
  jobber,
  onSett,
}: {
  løp: Klokkeløp
  jobber: boolean
  onSett: (visningFra: number | null) => void
}) {
  const [verdi, setVerdi] = useState(somLokalTid(visesFra(løp)))
  useEffect(() => setVerdi(somLokalTid(visesFra(løp))), [løp.visningFra, løp.utløper, løp.bibliotek]) // eslint-disable-line react-hooks/exhaustive-deps
  const åpent = visesFra(løp) <= Date.now()
  return (
    <div className="felt">
      <label htmlFor={`visning-${løp.id}`}>Kartet og sporene kan ses fra</label>
      <div className="knapperad">
        <input
          id={`visning-${løp.id}`}
          type="datetime-local"
          value={verdi}
          onChange={(e) => setVerdi(e.target.value)}
        />
        <button
          disabled={jobber || fraLokalTid(verdi) === null || verdi === somLokalTid(visesFra(løp))}
          onClick={() => onSett(fraLokalTid(verdi))}
        >
          Lagre
        </button>
        {!åpent && (
          <button disabled={jobber} onClick={() => onSett(Date.now())}>
            Åpne nå
          </button>
        )}
      </div>
      <p className="hjelp">
        {åpent
          ? 'Åpent: «Se sporene» på resultatsida viser løypene i kartet og spiller av sporene. Flytt tidspunktet fram for å stenge igjen.'
          : 'Før det viser resultatsida bare resultatlista.'}
      </p>
    </div>
  )
}

/**
 * Treningsbiblioteket (lib/bibliotek.ts): å legge løpet ut for klubben, med
 * en beskrivelse, eller ta det ut igjen.
 */
function Bibliotekfelt({
  løp,
  jobber,
  onSett,
}: {
  løp: Pick<Klokkeløp, 'id' | 'bibliotek'>
  jobber: boolean
  onSett: (bibliotek: Bibliotekvalg | null) => void
}) {
  const [tekst, setTekst] = useState(løp.bibliotek?.beskrivelse ?? '')
  const [dato, setDato] = useState(somDato(løp.bibliotek?.til))
  useEffect(() => setTekst(løp.bibliotek?.beskrivelse ?? ''), [løp.bibliotek?.beskrivelse])
  useEffect(() => setDato(somDato(løp.bibliotek?.til)), [løp.bibliotek?.til])
  const inne = Boolean(løp.bibliotek)
  const til = sluttAvDagen(dato)
  const passert = til !== null && til <= Date.now()
  const uendret =
    tekst.trim() === (løp.bibliotek?.beskrivelse ?? '') && (til ?? null) === (løp.bibliotek?.til ?? null)
  const ute = inne && !iBiblioteket(løp.bibliotek, Date.now())
  return (
    <div className="felt">
      <label htmlFor={`bibliotek-${løp.id}`}>Beskrivelse</label>
      <textarea
        id={`bibliotek-${løp.id}`}
        rows={3}
        maxLength={MAKS_BIBLIOTEKBESKRIVELSE}
        value={tekst}
        placeholder="Hvor starten er, hva treningen øver på, om noe i terrenget er verdt å vite …"
        onChange={(e) => setTekst(e.target.value)}
      />
      <label htmlFor={`bibliotek-til-${løp.id}`}>Sluttdato (valgfritt)</label>
      <div className="knapperad">
        <input
          id={`bibliotek-til-${løp.id}`}
          type="date"
          value={dato}
          min={somDato(Date.now())}
          onChange={(e) => setDato(e.target.value)}
        />
        {dato && (
          <button type="button" disabled={jobber} onClick={() => setDato('')}>
            Uten sluttdato
          </button>
        )}
      </div>
      <div className="knapperad">
        {inne ? (
          <>
            <button
              disabled={jobber || uendret || passert}
              onClick={() => onSett({ beskrivelse: tekst, til })}
            >
              Lagre
            </button>
            <button disabled={jobber} onClick={() => onSett(null)}>
              Ta ut av biblioteket
            </button>
          </>
        ) : (
          <button
            className="primar"
            disabled={jobber || passert}
            onClick={() => onSett({ beskrivelse: tekst, til })}
          >
            Legg i treningsbiblioteket
          </button>
        )}
      </div>
      <p className="hjelp">
        {passert
          ? 'Sluttdatoen er passert. Velg en senere dato, eller ingen.'
          : ute
            ? 'Sluttdatoen er passert: treningen står ikke lenger i biblioteket, og koden slipper ingen inn. Velg en ny dato og lagre for å legge den ut igjen.'
            : inne
              ? `Klubben ser treningen under «Treningsbiblioteket» på startsida, skriver ut løypene og løper med koden når det passer. Koden går ikke ut ${
                  løp.bibliotek?.til ? `før sluttdatoen; etter den forsvinner treningen fra biblioteket` : 'så lenge treningen ligger der'
                }.`
              : 'Legg løpet ut for klubben: alle som er logget inn, ser det på startsida, skriver ut løypene og løper med koden når det passer. Koden går da ikke ut, og resultatene og sporene blir bare for innloggede. Med en sluttdato forsvinner treningen fra biblioteket og koden stenger etter den dagen; uten står den til du tar den ut.'}
      </p>
    </div>
  )
}
