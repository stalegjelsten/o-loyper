import { memo, useMemo, useState } from 'react'
import { describeControl } from '../lib/iof'
import { beskrivPost } from '../lib/merking'
import { endretKode, kortKode, sorterEtterAvstand } from '../lib/control'
import { nummerIListe } from '../lib/etikett'
import {
  STATE_LABEL,
  framdrift,
  synligeStatuser,
  tellStatuser,
} from '../lib/status'
import { erMin, klarForMeg, mineTrinn } from '../lib/tildeling'
import { ROLLER, klarForRollen, lesRolle, rolleinfo, rolletrinn, type Rolle } from '../lib/rolle'
import { erNotat, erÅpen, preview, type Annotation } from '../lib/annotations'
import { erViktigTagg, gjøremålPå, gjøremålstagger, taggerPå } from '../lib/tagger'
import type { Control, ControlState, ControlStatus, EventData } from '../lib/types'

export interface ControlListProps {
  controls: Control[]
  /** Arrangementet, så merking og avstand til mål kan stå i beskrivelsen. */
  event?: EventData
  statuses: Map<string, ControlStatus>
  /** Løpenumrene i løypa: flere når løypa er innom posten flere ganger, eller er gaflet. */
  sequence: ReadonlyMap<string, readonly number[]>
  /** Trinnene arrangementet bruker, i rekkefølge. Se lib/status.ts. */
  steg: ControlState[]
  /** Alle kommentarer og notat i arrangementet, til merkene på hver rad. */
  annotations: Annotation[]
  onSelect: (id: string) => void
  /** Åpner valget av hvilke trinn arrangementet bruker. */
  onTilpassSteg: () => void
  /** Åpner oversikten over alle postene. */
  onOversikt: () => void
  /** Avstand i meter fra egen posisjon, når kartet er kalibrert. */
  distanceTo?: (control: Control) => number | null
  /** Din egen signatur, som tildelingene sammenliknes med. */
  signatur?: string
  /** Rollen din i laget, til filteret for det rollen skal gjøre. */
  rolle?: Rolle
  /**
   * Velger rollen din. Rollen hører til den som holder telefonen, og velges
   * her, der filteret den gir, står. Mangler, står det ikke noe valg.
   */
  onVelgRolle?: (rolle: Rolle | undefined) => void
}

export const ControlList = memo(function ControlList({
  controls,
  event,
  statuses,
  sequence,
  steg,
  annotations,
  onSelect,
  onTilpassSteg,
  onOversikt,
  distanceTo,
  signatur,
  rolle,
  onVelgRolle,
}: ControlListProps) {
  const stateOf = (c: Control): ControlState =>
    statuses.get(c.id)?.state ?? 'planlagt'

  /**
   * Postene som venter på deg, se lib/tildeling.ts.
   *
   * Regnes ut for hele løypa, ikke bare for det som vises: knappen skal si hvor
   * mange dine det er før man trykker, og et tall som endret seg av å slå på
   * filteret ville vært meningsløst.
   */
  const mine = controls.filter((c) => erMin(statuses.get(c.id), signatur, steg))
  /**
   * Postene som står klare for rollen din, se lib/rolle.ts.
   *
   * Et eget filter ved siden av «Mine», ikke blandet inn i det: tildelingen er
   * et løfte om bestemte poster, rollen er en tommelfingerregel om alle. En
   * prøveløper skal kunne se forskjell på «disse åtte er mine» og «disse tolv
   * er klare for prøveløping».
   */
  const forRollen = controls.filter((c) =>
    klarForRollen(statuses.get(c.id), rolle, steg, signatur),
  )
  /**
   * Hva lista viser.
   *
   * `auto` er utgangspunktet: har du fått poster, er det dem du ser. Den som er
   * sendt ut for å sette ut post 31–38, skal ikke måtte lete dem fram blant
   * seksti andre — det er hele poenget med å fordele arbeidet. Har du ikke fått
   * noe, er lista som før, med alle postene. «Alle» er ett trykk unna, for det
   * hender man går forbi en post som ikke er ens egen og vil se på den.
   */
  const [filter, setFilter] = useState<'auto' | 'alle' | 'mine' | 'rolle'>('auto')
  // Filteret slår seg av av seg selv når det ikke er noe igjen. Ellers ville
  // prøveløperen som ble ferdig med den siste posten sin, sittet igjen med en
  // tom liste og ingen åpenbar vei tilbake — med hansker på, i skogen.
  const påMine = (filter === 'mine' || filter === 'auto') && mine.length > 0
  const påRolle = filter === 'rolle' && forRollen.length > 0
  const synlige = påMine ? mine : påRolle ? forRollen : controls
  const rollensNavn = rolleinfo(rolle)?.navn
  // En rolle uten trinn i dette arrangementet — merker på et løp uten merking —
  // har ingenting å filtrere på, og knappen ville bare vist null.
  const rolleHarTrinn = rolletrinn(rolle, steg).length > 0

  const counts = tellStatuser(synlige.map(stateOf))
  const trinn = framdrift(counts, steg)

  /** Lappene per post, slått opp én gang framfor for hver rad. */
  const lapper = useMemo(() => {
    const map = new Map<string, Annotation[]>()
    for (const a of annotations) {
      if (!a.controlId) continue
      const liste = map.get(a.controlId)
      if (liste) liste.push(a)
      else map.set(a.controlId, [a])
    }
    return map
  }, [annotations])

  /** Avstand per post regnet ut én gang (unngår dobbeltregning ved sortering + visning). */
  const avstander = useMemo(() => {
    if (!distanceTo) return null
    const map = new Map<string, number | null>()
    for (const c of synlige) map.set(c.id, distanceTo(c))
    return map
  }, [synlige, distanceTo])
  const avstandFraCache = avstander ? (c: Control) => avstander.get(c.id) ?? null : undefined

  const gjøremål = useMemo(() => gjøremålstagger(statuses.values()), [statuses])
  /**
   * Det man må vite om posten før man går: meldepost, postvakt, og det som må
   * ordnes og ikke er det. Resten av taggene står på posten.
   */
  const viktige = (status: ControlStatus | undefined) => [
    ...taggerPå(status).filter(erViktigTagg),
    ...gjøremålPå(status, gjøremål).flatMap((g) => (g.ordnet ? [] : g.navn)),
  ]

  return (
    <div className="liste">
      {/*
          Framdriften, som søyler.

          Hvert trinn teller alle postene som har kommet minst så langt, ikke
          bare dem som står akkurat der — se `antallNådd` i lib/status.ts.
          Spørsmålet er hvor mye av arbeidet som er gjort, ikke hvor postene
          tilfeldigvis står i køen i dette øyeblikket.

          Over dette sto det før fire tavler med tall: ikke satt ut, satt ut,
          problem og totalt. De svarte på det samme som søylene rett under, med
          andre ord og i en annen form, og to oppstillinger av samme tall rett
          over hverandre er verre enn én — man leser begge for å finne ut om de
          sier noe forskjellig. Tallene er ikke borte: totalen står i hver
          brøk, det som gjenstår er totalen minus «satt ut», og problem har fått
          sin egen søyle når det finnes noe der.
      */}
      <div className="framdrift">
        <div className="framdrift-topp">
          <h2 className="gruppe-tittel" style={{ margin: 0 }}>
            Framdrift
          </h2>
          <span className="framdrift-lenker">
            {/* Bare når du faktisk har fått noe. Et filter for null poster er
                en knapp som stiller et spørsmål den vet svaret på — og på et
                løp der ingenting er fordelt, skal ingen se den. */}
            {mine.length > 0 && (
              <button
                className={`liten${påMine ? ' pa' : ''}`}
                aria-pressed={påMine}
                onClick={() => setFilter(påMine ? 'alle' : 'mine')}
              >
                Mine ({mine.length})
              </button>
            )}
            {/* Rollefilteret står så lenge rollen har noe i dette løpet, også
                når det er null igjen: da er det svaret på «er jeg ferdig?». */}
            {rollensNavn && rolleHarTrinn && (
              <button
                className={`liten${påRolle ? ' pa' : ''}`}
                aria-pressed={påRolle}
                disabled={forRollen.length === 0}
                title={
                  forRollen.length === 0
                    ? `Ingen poster venter på en ${rollensNavn.toLowerCase()} nå`
                    : `Bare postene som står klare for en ${rollensNavn.toLowerCase()}`
                }
                onClick={() => setFilter(påRolle ? 'alle' : 'rolle')}
              >
                {rollensNavn} ({forRollen.length})
              </button>
            )}
            {onVelgRolle && (
              <select
                className="liten rollevalg"
                aria-label="Rollen din i klubben"
                title="Rollen din i klubben: postlista får et filter for det rollen skal gjøre"
                value={rolle ?? ''}
                onChange={(e) => onVelgRolle(lesRolle(e.target.value))}
              >
                <option value="">{rolle ? 'Ingen rolle' : 'Velg rolle'}</option>
                {ROLLER.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.navn}
                  </option>
                ))}
              </select>
            )}
            <button className="lenkeknapp" onClick={onOversikt}>
              Postoversikt
            </button>
            <button className="lenkeknapp" onClick={onTilpassSteg}>
              Trinn og sjekklister
            </button>
          </span>
        </div>
        {trinn.map(({ state, nådd, total, andel }) => (
          <FramdriftRad
            key={state}
            state={state}
            nådd={nådd}
            total={total}
            andel={andel}
          />
        ))}
        {/* Problem står nederst og bare når det er noe der. Det er ikke et trinn
            på veien — se STEG i lib/status.ts — men det er tallet man vil se
            før man drar ut, og uten en linje her ville det bare vært å finne
            ved å rulle ned til gruppa i lista. */}
        {counts.problem > 0 && (
          <FramdriftRad
            state="problem"
            nådd={counts.problem}
            total={synlige.length}
            andel={synlige.length > 0 ? counts.problem / synlige.length : 0}
          />
        )}
        {/* Står så lenge lista er snevret inn til dine poster. Uten den ser en
            liste med åtte poster ut som et løp med åtte poster, og den som
            lurer på hvor resten ble av, skal få svaret og veien tilbake på
            samme sted. */}
        {påMine && (
          <p className="hjelp mine-filter">
            Viser de {mine.length} postene du har fått, av {controls.length}.{' '}
            <button className="liten" onClick={() => setFilter('alle')}>
              Vis alle
            </button>
          </p>
        )}
      </div>

      {/* Gruppene følger stigen i lib/status.ts, med problem øverst. Den som
          skal ut i skogen leser lista ovenfra: det som haster, så det som
          gjenstår, så det som er gjort.

          Innenfor hver gruppe står nærmeste post først når GPS-en har fiks.
          Sorteringen gjøres per gruppe framfor over hele lista, fordi
          spørsmålet i skogen er «hvilken av dem jeg ikke har satt ut er
          nærmest» — ikke «hvilken post er nærmest», som like gjerne kan være
          en man var innom for en time siden. */}
      {synligeStatuser(counts, steg).map((state) => {
        const rows = sorterEtterAvstand(
          synlige.filter((c) => stateOf(c) === state),
          avstandFraCache,
        )
        if (rows.length === 0) return null
        return (
          <section key={state}>
            <h2 className="gruppe-tittel">
              {STATE_LABEL[state]} ({rows.length})
            </h2>
            {rows.map((control) => {
              const distance = avstander?.get(control.id) ?? null
              const numre = sequence.get(control.id)
              const status = statuses.get(control.id)
              const gammelKode = endretKode(control, status)
              const beskrivelser = status?.descriptions ?? control.descriptions
              // Dine trinn på denne posten, og om det første av dem kan gjøres
              // nå. En prøveløper kan ikke prøveløpe en post ingen har satt ut,
              // og da skal raden si det framfor å se ut som en oppgave.
              const dine = mineTrinn(status, signatur, steg)
              const klar = klarForMeg(status, signatur, steg)
              return (
                <button
                  key={control.id}
                  className={`rad${dine.length > 0 ? ' min' : ''}`}
                  onClick={() => onSelect(control.id)}
                >
                  <span className={`prikk ${state}`} aria-hidden="true" />
                  <span className="kode">
                    {kortKode(control, status)}
                  </span>
                  <span className="tekst">
                    {event
                      ? beskrivPost(event, control, beskrivelser)
                      : describeControl(beskrivelser, control.kind)}
                    <small>
                      {numre?.length && control.kind === 'normal'
                        ? `${nummerIListe(numre)}. post`
                        : ''}
                      {/* En endret kode er verdt å se i lista: det er den
                          eneste måten å oppdage at to poster har byttet. */}
                      {gammelKode ? ` · kode endret fra ${gammelKode}` : ''}
                      {viktige(status).map((t) => ` · ${t}`)}
                      {lappetekst(lapper.get(control.id) ?? [])}
                    </small>
                    {dine.length > 0 && (
                      <small className="din-linje">
                        <span className="din-merke">din</span>{' '}
                        {STATE_LABEL[dine[0]].toLowerCase()}
                        {!klar && ' — venter på trinnet før'}
                      </small>
                    )}
                  </span>
                  {distance !== null && (
                    <span
                      className="panel-rolle"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatDistance(distance)}
                    </span>
                  )}
                </button>
              )
            })}
          </section>
        )
      })}

      {controls.length === 0 && (
        <p className="hjelp">Ingen poster i denne løypa.</p>
      )}
    </div>
  )
})

/** Én søyle i framdriften: navnet, hvor langt den er fylt, og brøken. */
function FramdriftRad({
  state,
  nådd,
  total,
  andel,
}: {
  state: ControlState
  nådd: number
  total: number
  andel: number
}) {
  return (
    <div className="framdrift-rad">
      <span className="framdrift-navn">{STATE_LABEL[state]}</span>
      <span
        className="framdrift-bar"
        role="img"
        aria-label={`${STATE_LABEL[state]}: ${nådd} av ${total}`}
      >
        <span
          className={`framdrift-fyll ${state}`}
          style={{ width: `${Math.round(andel * 100)}%` }}
        />
      </span>
      <span className="framdrift-tall">
        {nådd}/{total}
      </span>
    </div>
  )
}

/**
 * Det lappene på en post har å si, i én linje.
 *
 * En uløst kommentar er en oppgave, og skal telles: den som leser lista skal se
 * hvor det står noe ubesvart uten å åpne hver post. Et notat er ikke en oppgave,
 * og telles ikke — men det står her likevel, i sin fulle korthet, for det er
 * gjerne nettopp det man trenger å vite før man går: «hengt litt lavt».
 */
function lappetekst(lapper: Annotation[]): string {
  const åpne = lapper.filter(erÅpen).length
  const notat = lapper.filter(erNotat)

  const deler: string[] = []
  if (åpne > 0) {
    deler.push(åpne === 1 ? '1 åpen kommentar' : `${åpne} åpne kommentarer`)
  }
  for (const n of notat) deler.push(preview(n.text, 40))
  return deler.length > 0 ? ` · ${deler.join(' · ')}` : ''
}

function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`
}
