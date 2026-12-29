import { ChevronRight, X } from 'lucide-react'
import { type PointerEvent, type ReactNode, useEffect, useMemo, useState } from 'react'
import {
  type Avspillingsspor,
  type Avspillingsvalg,
  kortnavnene,
  ulikeFarger,
  utsnittMedEnder,
  varighet,
} from '../lib/avspilling'
import {
  duell,
  type Duell,
  duellflyt,
  duellstreker,
  LIKT_S,
  vedLikStyrke,
  årsaker,
  type Duellflyt,
} from '../lib/sporduell'
import type { Kartduell, Kartpek, Sporkartlag } from '../lib/sporkartlag'
import {
  type Celle,
  funnene,
  glippen,
  kurver,
  type Sammenligning,
  type Sammenligningsstrekk,
  sammenlign,
  stedVed,
  summer,
  tidVed,
  veinavn,
} from '../lib/sporsammenligning'
import { Løypegraf } from './Loypegraf'

export interface SporsammenligningProps {
  /** Sporene i utvalget, hele løpet: de beste tidene og nivåene regnes av alle. */
  spor: readonly Avspillingsspor[]
  /** Løypa (`løypaTil`) strekkene hentes fra. */
  løype: string
  valg: Avspillingsvalg
  onValg: (valg: Avspillingsvalg) => void
  /** Til et strekk, eller hele løpet (`null`). */
  onStrekk: (i: number | null) => void
  postplass?: ReadonlyMap<string, { x: number; y: number }>
  /** Det som legges i kartet: steder det pekes på, og «To og to». */
  kartlag?: Sporkartlag
}

/** Flere løpere enn dette i grafen kan ikke skilles fra hverandre. */
export const MAKS_VALGTE = 8
/** Så mange er med til å begynne med. */
const VALGTE_FØRST = 5
/** Så mye (andel) bak den beste ligger grensene mellom tonene i tabellen. */
const TONER = [0.05, 0.15, 0.3, 0.5]

const tid = (s: number) => varighet(Math.round(s) * 1000)
const fortegn = (s: number) => `${Math.round(s) > 0 ? '+' : Math.round(s) < 0 ? '−' : ''}${tid(Math.abs(s))}`
const sekunder = (s: number) => (Math.round(s) < 60 ? `${Math.round(s)} s` : tid(s))
const meter = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`)
const tempo = (fart: number) => (fart > 0.15 ? tid(1000 / fart) : '–')
const prosent = (f: number) => `${Math.round(Math.max(0, f) * 100)} %`

/**
 * Løperne som er med når «Sammenlign» åpnes: den kartet følger, og så de
 * raskeste i løypa. For «To og to» de to første av dem.
 */
export function førsteValgte(spor: readonly Avspillingsspor[], løype: string, følg?: string | null): string[] {
  const s = sammenlign(spor, løype)
  if (!s) return []
  // Flest strekk først, og så den raskeste i forhold til de andre.
  const rekke = [...s.deltakere.values()]
    .map((d) => ({
      id: d.spor.id,
      strekk: s.strekk.filter((st) => st.celler.has(d.spor.id)).length,
      tid: s.strekk.reduce((sum, st) => sum + (st.celler.get(d.spor.id)?.tid ?? 0), 0),
    }))
    .filter((d) => d.strekk > 0)
    .sort((a, b) => Number(b.id === følg) - Number(a.id === følg) || b.strekk - a.strekk || a.tid - b.tid)
  return rekke.slice(0, VALGTE_FØRST).map((d) => d.id)
}

/**
 * Sammenligningen av løperne, i ruta ved siden av kartet i avspillingen:
 * flere løpere («Sammenlign») eller to mot hverandre («To og to»), over hele
 * løpet eller på ett strekk. Regnestykkene står i lib/sporsammenligning.ts og
 * lib/sporduell.ts.
 */
export function Sporsammenligning({
  spor,
  løype,
  valg,
  onValg,
  onStrekk,
  postplass,
  kartlag,
}: SporsammenligningProps) {
  const s = useMemo(() => sammenlign(spor, løype, postplass), [spor, løype, postplass])
  const korte = useMemo(() => kortnavnene(spor), [spor])
  // Det ruta har lagt i kartet, tas bort når den lukkes.
  useEffect(
    () => () => {
      kartlag?.settPek([])
      kartlag?.settDuell(null)
    },
    [kartlag],
  )
  if (!s) {
    return <p className="avspilling-tom">Sporene har ingen tider ved postene å sammenligne.</p>
  }
  const felles = { s, korte, valg, onValg, onStrekk, kartlag }
  return valg.panel === 'duell' ? <ToOgTo {...felles} /> : <Flere {...felles} />
}

interface Delprops {
  s: Sammenligning
  korte: ReadonlyMap<string, string>
  valg: Avspillingsvalg
  onValg: (valg: Avspillingsvalg) => void
  onStrekk: (i: number | null) => void
  kartlag?: Sporkartlag
}

/** Prikken i løperens farge foran navnet. */
const Prikk = ({ farge }: { farge?: string }) => (
  <i className="sammenlign-prikk" style={{ background: farge }} aria-hidden="true" />
)

/** Alle løperne som er med på minst ett strekk, i rekkefølgen de står i lista. */
const deltakerne = (s: Sammenligning) =>
  [...s.deltakere.values()].map((d) => d.spor).filter((sp) => s.strekk.some((st) => st.celler.has(sp.id)))

// --- Flere løpere ---------------------------------------------------------------

function Flere({ s, korte, valg, onValg, onStrekk, kartlag }: Delprops) {
  const alle = useMemo(() => deltakerne(s), [s])
  const valgte = useMemo(
    () => (valg.valgte ?? []).filter((id) => alle.some((a) => a.id === id)),
    [valg.valgte, alle],
  )
  const farger = useMemo(() => ulikeFarger(alle, valgte), [alle, valgte])
  const [viser, setViser] = useState<'bak' | 'fart'>('bak')
  const [mot, setMot] = useState('')
  const navn = (id: string) => s.deltakere.get(id)!.spor.navn
  const strekk = valg.strekk ? (s.strekk.find((st) => st.i === valg.strekk!.i) ?? null) : null
  const total = useMemo(() => summer(s, valgte), [s, valgte])

  const liste = strekk ? [strekk.i] : total.felles
  const iGrafen = strekk ? valgte.filter((id) => strekk.celler.has(id)) : valgte
  const motHvem = mot && iGrafen.includes(mot) ? mot : null
  const k = useMemo(
    () => (liste.length > 0 && iGrafen.length > 0 ? kurver(s, iGrafen, liste, motHvem) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s, liste.join(), iGrafen.join(), motHvem],
  )
  const pek = (steg: number | null) => {
    if (steg === null || !k) return kartlag?.settPek([])
    const { i, f } = k.sted[steg]
    const st = s.strekk.find((q) => q.i === i)!
    kartlag?.settPek(
      iGrafen.map((id): Kartpek => {
        const { løp, spor } = s.deltakere.get(id)!
        const c = st.celler.get(id)!
        return { ...stedVed(spor, løp, c.t0 + tidILøpet(s, id, c, f)), farge: farger.get(id)! }
      }),
    )
  }
  /** Framhever biten av sporet der løperen tapte mest på strekket. */
  const visGlipp = (st: Sammenligningsstrekk, id: string) => {
    const g = glippen(s, st, id)
    if (!g || g.tap < 5) return kartlag?.settPek([])
    const { løp, spor } = s.deltakere.get(id)!
    kartlag?.settPek([], utsnittMedEnder(spor.punkter, løp.nullpunkt + g.t0 * 1000, løp.nullpunkt + g.t1 * 1000))
  }
  const overRad = (st: Sammenligningsstrekk, id: string) => ({
    onPointerEnter: () => visGlipp(st, id),
    // En finger løftes med en gang: da står biten til neste trykk.
    onPointerLeave: (e: PointerEvent) => e.pointerType !== 'touch' && kartlag?.settPek([]),
  })
  // Biten som er framhevet, hører til strekket og visningen den ble vist i.
  useEffect(() => () => kartlag?.settPek([]), [kartlag, valg.strekk?.løype, valg.strekk?.i])
  const graf = k && iGrafen.length > 1 && (
    <section>
      <div className="sammenlign-grafvalg">
        <div className="avspilling-modus" role="group" aria-label="Grafen viser">
          <button aria-pressed={viser === 'bak'} onClick={() => setViser('bak')}>
            Tid bak
          </button>
          <button aria-pressed={viser === 'fart'} onClick={() => setViser('fart')}>
            Fart
          </button>
        </div>
        {viser === 'bak' ? (
          <label>
            mot{' '}
            <select value={motHvem ?? ''} onChange={(e) => setMot(e.target.value)} aria-label="Tiden bak regnes mot">
              <option value="">{strekk ? 'den raskeste' : 'beste strekktider'}</option>
              {iGrafen.map((id) => (
                <option key={id} value={id}>
                  {navn(id)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <small>km/t</small>
        )}
      </div>
      <Løypegraf
        tittel={viser === 'bak' ? 'Tiden bak langs løypa' : 'Farten langs løypa'}
        x={k.x}
        poster={postene(k.poster, liste, s)}
        nedover={viser === 'bak'}
        fraNull={viser === 'bak'}
        format={viser === 'bak' ? fortegnUtenPluss : (v) => `${Math.round(v * 10) / 10}`.replace('.', ',')}
        serier={iGrafen.map((id) => ({
          id,
          navn: navn(id),
          kort: korte.get(id) ?? '',
          farge: farger.get(id)!,
          verdier: viser === 'bak' ? k.bak.get(id)! : k.fart.get(id)!.map((v) => v * 3.6),
        }))}
        onPek={pek}
      />
    </section>
  )
  const ledige = alle.filter((a) => !valgte.includes(a.id))

  return (
    <div className="sammenlign">
      <div className="sammenlign-valgte" role="group" aria-label="Løperne som sammenlignes">
        {valgte.map((id) => (
          <button
            key={id}
            onClick={() => onValg({ ...valg, valgte: valgte.filter((x) => x !== id) })}
            aria-label={`Ta bort ${navn(id)}`}
            title="Ta bort"
          >
            <Prikk farge={farger.get(id)} />
            {navn(id)}
            <X aria-hidden="true" />
          </button>
        ))}
        {ledige.length > 0 && valgte.length < MAKS_VALGTE && (
          <select
            value=""
            aria-label="Legg til en løper"
            onChange={(e) => onValg({ ...valg, valgte: [...valgte, e.target.value] })}
          >
            <option value="">+ Løper</option>
            {ledige.map((a) => (
              <option key={a.id} value={a.id}>
                {a.navn}
              </option>
            ))}
          </select>
        )}
      </div>

      {valgte.length === 0 ? (
        <p className="avspilling-tom">Velg løperne du vil sammenligne.</p>
      ) : strekk ? (
        <EttStrekk {...{ s, strekk, valgte, farger, navn, overRad, graf }} />
      ) : (
        <HeleLøpet {...{ s, valgte, farger, navn, korte, total, onStrekk, overRad, graf }} />
      )}

    </div>
  )
}

/** Sekunder ut på strekket når løperen er kommet andelen `f` av veien sin. */
function tidILøpet(s: Sammenligning, id: string, c: Celle, f: number): number {
  const { løp } = s.deltakere.get(id)!
  return tidVed(løp, c, f) - c.t0
}

const fortegnUtenPluss = (s: number) => (Math.round(s) < 0 ? fortegn(s) : tid(s))

/** Strekene for postene i grafen, med koden på posten når strekket går mellom to kjente. */
function postene(steder: readonly number[], liste: readonly number[], s: Sammenligning) {
  return steder.map((x, n) => {
    const strekk = s.strekk.find((st) => st.i === (n < liste.length ? liste[n] : liste[n - 1]))
    const [fra, til] = strekk?.navn.split(' → ') ?? ['', '']
    const navn = n < liste.length ? fra : til
    return { x, navn: navn === 'Start' ? 'S' : navn === 'Mål' ? 'M' : navn }
  })
}

const tone = (c: Celle, beste: number) =>
  c.av < 2 || c.bak <= 0 ? '' : `tone-${1 + TONER.filter((g) => c.bak / beste >= g).length}`

function HeleLøpet({
  s,
  valgte,
  farger,
  navn,
  korte,
  total,
  onStrekk,
  overRad,
  graf,
}: {
  s: Sammenligning
  graf: ReactNode
  valgte: readonly string[]
  farger: ReadonlyMap<string, string>
  navn: (id: string) => string
  korte: ReadonlyMap<string, string>
  total: ReturnType<typeof summer>
  onStrekk: (i: number) => void
  overRad: (st: Sammenligningsstrekk, id: string) => object
}) {
  const funn = useMemo(() => funnene(s, valgte), [s, valgte])
  const rekke = [...valgte].sort((a, b) => total.sum.get(a)!.tid - total.sum.get(b)!.tid)
  return (
    <>
      {total.felles.length > 0 ? (
        <div className="sammenlign-rull">
          <table className="avspilling-tabell">
            <thead>
              <tr>
                <th scope="col">Løper</th>
                <th scope="col">Tid</th>
                <th scope="col" title="Hvor langt løperen løp, og hvor mye lenger enn rett linje mellom postene">Løpt</th>
                <th scope="col" title="Minutter per kilometer løpt">Tempo</th>
                <th scope="col" title="Anslått: tiden ut over det løperen vanligvis bruker mot de beste">Tidstap</th>
              </tr>
            </thead>
            <tbody>
              {rekke.map((id) => {
                const r = total.sum.get(id)!
                return (
                  <tr key={id}>
                    <th scope="row">
                      <Prikk farge={farger.get(id)} />
                      {navn(id)}
                    </th>
                    <td>
                      <b>{tid(r.tid)}</b>
                      <small>{r.bak > 0 ? fortegn(r.bak) : 'best'}</small>
                    </td>
                    <td>
                      {meter(r.lengde)}
                      <small>+{prosent(r.omvei)}</small>
                    </td>
                    <td>{tempo(r.fart)}</td>
                    <td>{r.tap ? tid(r.tap) : '–'}</td>
                  </tr>
                )
              })}
              <tr className="sammenlign-ideal">
                <th scope="row" title="Den beste tiden på hvert strekk, lagt sammen, av alle i utvalget">Beste strekktider</th>
                <td>
                  <b>{tid(total.ideal)}</b>
                </td>
                <td colSpan={3} />
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p className="avspilling-tom">
          Ingen strekk er løpt av alle som er valgt. Ta bort en løper for å få tider for hele løpet.
        </p>
      )}
      {total.felles.length > 0 && total.felles.length < s.strekk.length && (
        <p className="sammenlign-merknad">
          Regnet over de {total.felles.length} av {s.strekk.length} strekkene alle har løpt.
        </p>
      )}
      {graf}

      {funn.length > 0 && (
        <section>
          <h3>Her ble det avgjort</h3>
          <ul className="sammenlign-funn">
            {funn.map((f) => {
              const st = s.strekk.find((q) => q.i === f.strekk)!
              const vei = (n: string) => st.veier.find((v) => v.navn === n)!
              const g = f.slag === 'tap' ? glippen(s, st, f.id) : null
              const egen = f.slag === 'tap' ? st.veier.find((v) => v.ider.includes(f.id)) : undefined
              return (
                <li key={`${f.slag}${f.strekk}`}>
                  <button onClick={() => onStrekk(f.strekk)} {...(f.slag === 'tap' ? overRad(st, f.id) : {})}>
                    <b>{st.navn}</b>
                    <span>
                      {f.slag === 'tap'
                        ? `${navn(f.id)} tapte rundt ${tid(f.sek)}`
                        : `Vegvalg ${f.best} (${veinavn(vei(f.best).side)}) var rundt ${tid(f.sek)} raskere enn ${f.dårligst} (${veinavn(vei(f.dårligst).side)})`}
                      {(g || egen) && (
                        <small>
                          {[g && g.tap >= 5 ? hvorPåStrekket(g) : '', egen ? `vegvalg ${egen.navn}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                    </span>
                    <ChevronRight aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section>
        <h3>Alle strekkene</h3>
        <div className="sammenlign-rull">
          <table className="avspilling-tabell sammenlign-strekk">
            <thead>
              <tr>
                <th scope="col">Strekk</th>
                {valgte.map((id) => (
                  <th key={id} scope="col" title={navn(id)}>
                    <Prikk farge={farger.get(id)} />
                    {korte.get(id)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.strekk.map((st) => (
                <tr key={st.i}>
                  <th scope="row">
                    <button onClick={() => onStrekk(st.i)}>{st.navn}</button>
                    <small>
                      {meter(st.rett)}
                      {st.veier.length > 1 && ` · ${st.veier.length} vegvalg`}
                    </small>
                  </th>
                  {valgte.map((id) => {
                    const c = st.celler.get(id)
                    if (!c) return <td key={id}>–</td>
                    const v = st.veier.find((q) => q.ider.includes(id))
                    return (
                      <td key={id} className={tone(c, st.beste!)} {...overRad(st, id)}>
                        {c.bak > 0 ? tid(c.tid) : <b>{tid(c.tid)}</b>}
                        <small>
                          {c.av < 2 ? '' : c.bak > 0 ? fortegn(c.bak) : 'best'}
                          {v && ` ${v.navn}`}
                        </small>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="sammenlign-merknad">
          Jo mørkere rute, jo lenger bak den beste i utvalget. A, B og C er vegvalgene.
        </p>
      </section>
    </>
  )
}

function hvorPåStrekket(g: { f0: number; f1: number }): string {
  if (g.f1 < 0.4) return 'mest tidlig på strekket'
  if (g.f0 > 0.6) return 'mest inn mot posten'
  return g.f1 - g.f0 < 0.5 ? 'mest midt på strekket' : 'jevnt over strekket'
}

function EttStrekk({
  s,
  strekk,
  valgte,
  farger,
  navn,
  overRad,
  graf,
}: {
  s: Sammenligning
  graf: ReactNode
  strekk: Sammenligningsstrekk
  valgte: readonly string[]
  farger: ReadonlyMap<string, string>
  navn: (id: string) => string
  overRad: (st: Sammenligningsstrekk, id: string) => object
}) {
  const rekke = valgte
    .filter((id) => strekk.celler.has(id))
    .sort((a, b) => strekk.celler.get(a)!.tid - strekk.celler.get(b)!.tid)
  if (rekke.length === 0) return <p className="avspilling-tom">Ingen av dem som er valgt, har tider på dette strekket.</p>
  const flereVeier = strekk.veier.length > 1
  return (
    <>
      {flereVeier && (
        <section>
          <h3>Vegvalgene</h3>
          <ul className="sammenlign-veier">
            {strekk.veier.map((v) => (
              <li key={v.navn} className={strekk.tydelig && strekk.best === v.navn ? 'best' : undefined}>
                <b>{v.navn}</b>
                <span>
                  {veinavn(v.side)}
                  <small>
                    {v.ider.length} {v.ider.length === 1 ? 'løper' : 'løpere'}, beste {tid(v.beste / 1000)}
                  </small>
                </span>
                {strekk.tydelig && <em>{v.kostet === 0 ? 'best' : fortegn(v.kostet!)}</em>}
              </li>
            ))}
          </ul>
          <p className="sammenlign-merknad">
            {strekk.best === null
              ? 'Det er for få felles strekk til å ta hensyn til hvor sterke løperne er ellers.'
              : strekk.tydelig
                ? 'Forskjellen er regnet som om løperne var like sterke. Med få løpere, eller en bom, er den bare et anslag.'
                : 'Vegvalgene var omtrent like gode når det tas hensyn til hvor sterke løperne er ellers.'}
          </p>
        </section>
      )}
      <div className="sammenlign-rull">
        <table className="avspilling-tabell">
          <thead>
            <tr>
              <th scope="col">Løper</th>
              {flereVeier && <th scope="col" title="Vegvalget, A, B eller C som over">Valg</th>}
              <th scope="col">Tid</th>
              <th scope="col" title="Hvor langt løperen løp, og hvor mye lenger enn rett linje">Løpt</th>
              <th scope="col" title="Minutter per kilometer løpt">Tempo</th>
              <th scope="col" title="Anslått: tiden ut over det løperen vanligvis bruker mot de beste">Tidstap</th>
            </tr>
          </thead>
          <tbody>
            {rekke.map((id) => {
              const c = strekk.celler.get(id)!
              return (
                <tr key={id} {...overRad(strekk, id)}>
                  <th scope="row">
                    <Prikk farge={farger.get(id)} />
                    {navn(id)}
                  </th>
                  {flereVeier && <td>{strekk.veier.find((v) => v.ider.includes(id))?.navn ?? '–'}</td>}
                  <td className={tone(c, strekk.beste!)}>
                    <b>{tid(c.tid)}</b>
                    <small>
                      {c.plass}. av {c.av}
                      {c.bak > 0 && ` ${fortegn(c.bak)}`}
                    </small>
                  </td>
                  <td>
                    {meter(c.lengde)}
                    <small>+{prosent(c.omvei)}</small>
                  </td>
                  <td>{tempo(c.fart)}</td>
                  <td>{c.tap ? tid(c.tap) : '–'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="sammenlign-merknad">
        Pek på en løper for å se i gult hvor hen tapte mest på den raskeste ({navn(strekk.raskest!)}
        {s.deltakere.size > valgte.length ? ', av alle i utvalget' : ''}).
      </p>
      {graf}
    </>
  )
}

// --- To mot hverandre -----------------------------------------------------------

/** Et strekk begge løp: positivt `vunnet` er sekunder A vant. */
interface Duellstrekk {
  st: Sammenligningsstrekk
  ca: Celle
  cb: Celle
  d: Duell
  flyt: Duellflyt
  vunnet: number
}

function ToOgTo({ s, valg, onValg, onStrekk, kartlag }: Delprops) {
  const alle = useMemo(() => deltakerne(s), [s])
  const [a, b] = useMemo((): [string | undefined, string | undefined] => {
    const finnes = (id?: string) => (alle.some((q) => q.id === id) ? id : undefined)
    const første = finnes(valg.duell?.[0]) ?? alle.find((q) => q.id !== valg.duell?.[1])?.id
    const andre = finnes(valg.duell?.[1])
    return [første, andre && andre !== første ? andre : alle.find((q) => q.id !== første)?.id]
  }, [alle, valg.duell])
  // Kartet viser de to: er en av dem byttet ut her, må det få vite det.
  useEffect(() => {
    if (a && b && (valg.duell?.[0] !== a || valg.duell?.[1] !== b)) onValg({ ...valg, duell: [a, b] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a, b])
  const farger = useMemo(() => ulikeFarger(alle, a && b ? [a, b] : []), [alle, a, b])

  const strekkene = useMemo((): Duellstrekk[] => {
    if (!a || !b) return []
    const [da, db] = [s.deltakere.get(a)!, s.deltakere.get(b)!]
    return s.strekk.flatMap((st) => {
      const [ca, cb] = [st.celler.get(a), st.celler.get(b)]
      if (!ca || !cb) return []
      const d = duell(da.løp, ca, db.løp, cb)
      return [{ st, ca, cb, d, flyt: duellflyt(d, ca, cb), vunnet: cb.tid - ca.tid }]
    })
  }, [s, a, b])
  const ett = valg.strekk ? (strekkene.find((q) => q.st.i === valg.strekk!.i) ?? null) : null
  const vises = useMemo(() => (valg.strekk ? (ett ? [ett] : []) : strekkene), [valg.strekk, ett, strekkene])

  const iKartet = useMemo(
    () => (a && b ? kartduell(s, a, b, vises, Boolean(valg.strekk), farger) : null),
    [s, a, b, vises, valg.strekk, farger],
  )
  useEffect(() => kartlag?.settDuell(iKartet), [kartlag, iKartet])

  /** Ledelsen langs strekkene, med tiden hver av dem hadde brukt der. */
  const ledelse = useMemo(() => {
    const vekt = vises.map((q) => Math.max(30, q.st.rett))
    const alt = vekt.reduce((x, y) => x + y, 0)
    const ut = {
      x: [] as number[],
      v: [] as number[],
      sted: [] as { q: Duellstrekk; ta: number; tb: number; ba: number; bb: number }[],
      poster: [0],
    }
    let gjort = 0
    let foran = 0
    let [brukA, brukB] = [0, 0]
    vises.forEach((q, n) => {
      const steg = Math.max(16, Math.round((300 * vekt[n]) / alt))
      for (let j = n ? 1 : 0; j <= steg; j++) {
        const p = q.d.ved(j / steg)
        ut.x.push((gjort + (vekt[n] * j) / steg) / alt)
        ut.v.push(foran + p.ledelse)
        ut.sted.push({ q, ta: p.ta, tb: p.tb, ba: brukA + p.ta - q.ca.t0, bb: brukB + p.tb - q.cb.t0 })
      }
      gjort += vekt[n]
      foran += q.vunnet
      brukA += q.ca.tid
      brukB += q.cb.tid
      ut.poster.push(gjort / alt)
    })
    return ut
  }, [vises])

  if (!a || !b) return <p className="avspilling-tom">Det må være to løpere med tider ved postene.</p>
  const navn = (id: string) => s.deltakere.get(id)!.spor.navn
  const fornavn = (id: string) => navn(id).split(' ')[0]
  const hvem = (v: number) => (v > 0 ? a : b)
  const samlet = (id: 'ca' | 'cb') => ({
    tid: vises.reduce((x, q) => x + q[id].tid, 0),
    lengde: vises.reduce((x, q) => x + q[id].lengde, 0),
  })
  const [A, B] = [samlet('ca'), samlet('cb')]
  const vunnet = B.tid - A.tid

  const pek = (steg: number | null) => {
    if (steg === null) return kartlag?.settPek([])
    // Begge i det øyeblikket den første av dem var på stedet.
    const her = ledelse.sted[steg]
    const nå = Math.min(her.ba, her.bb)
    const sted = (id: string, t: 'ta' | 'tb', brukt: 'ba' | 'bb'): Kartpek => {
      let j = steg
      while (j > 0 && ledelse.sted[j][brukt] > nå) j--
      const { spor, løp } = s.deltakere.get(id)!
      return { ...stedVed(spor, løp, ledelse.sted[j][t] + Math.max(0, nå - ledelse.sted[j][brukt])), farge: farger.get(id)! }
    }
    kartlag?.settPek([sted(a, 'ta', 'ba'), sted(b, 'tb', 'bb')])
  }

  const velger = (side: 0 | 1, id: string, sum: typeof A, vant: boolean) => (
    <div className={vant ? 'sammenlign-side vant' : 'sammenlign-side'}>
      <span>
        <Prikk farge={farger.get(id)} />
        <select
          value={id}
          aria-label={side ? 'Løper til høyre' : 'Løper til venstre'}
          onChange={(e) => {
            const ny = e.target.value
            const annen = side ? a : b
            // Velges den andre, bytter de side.
            onValg({ ...valg, duell: ny === annen ? [b, a] : side ? [a, ny] : [ny, b] })
          }}
        >
          {alle.map((q) => (
            <option key={q.id} value={q.id}>
              {q.navn}
            </option>
          ))}
        </select>
      </span>
      <b>{tid(sum.tid)}</b>
      <small>
        {meter(sum.lengde)} · {tempo(sum.lengde / sum.tid)}/km
      </small>
    </div>
  )
  const stolper = (
    rader: { navn: string; under?: string; vunnet: number; grense?: number }[],
    onRad?: (n: number) => void,
  ) => {
    const mest = Math.max(10, ...rader.map((r) => Math.abs(r.vunnet)))
    return (
      <ul className="sammenlign-stolper">
        {rader.map((r, n) => {
          const likt = Math.abs(r.vunnet) < (r.grense ?? LIKT_S)
          const id = hvem(r.vunnet)
          const inni: ReactNode = (
            <>
              <span>
                {r.navn}
                {r.under && <small>{r.under}</small>}
              </span>
              <span className="sammenlign-stolpe" aria-hidden="true">
                <i
                  className={r.vunnet > 0 ? 'venstre' : 'høyre'}
                  style={{
                    width: `${(Math.abs(r.vunnet) / mest) * 50}%`,
                    background: likt ? 'var(--kant)' : farger.get(id),
                  }}
                />
              </span>
              <span className="sammenlign-vant">
                {likt ? 'likt' : <b>{sekunder(Math.abs(r.vunnet))}</b>}
                {!likt && <small>{fornavn(id)}</small>}
              </span>
            </>
          )
          return <li key={n}>{onRad ? <button onClick={() => onRad(n)}>{inni}</button> : <div>{inni}</div>}</li>
        })}
      </ul>
    )
  }
  const veitekst = (la: number, lb: number, ulik: boolean) => {
    const d = Math.abs(lb - la)
    const kortest = fornavn(lb > la ? a : b)
    if (!ulik) return d < 20 ? 'samme vei' : `nesten samme vei, ${kortest} ${meter(d)} kortere`
    return d < 10 ? 'ulik vei, like lang' : `ulik vei, ${kortest} ${meter(d)} kortere`
  }
  const hvorfor = årsaker(A, B)
  const pace = (x: typeof A) => (x.lengde > 0 ? (1000 * x.tid) / x.lengde : 0)

  const [sa, sb] = [s.deltakere.get(a)!.styrke, s.deltakere.get(b)!.styrke]
  const ulike = vises.filter((q) => {
    const va = q.st.veier.find((v) => v.ider.includes(a))
    return va !== undefined && !va.ider.includes(b)
  })
  const lik = sa !== null && sb !== null ? ulike.map((q) => ({ q, ...vedLikStyrke(q.d.stykker, sa, sb) })) : null
  const valgsum = (lik ?? []).reduce((x, q) => x + q.valget, 0)
  const valgtydelig = lik !== null && (lik.length === 1 ? lik[0].tydelig : Math.abs(valgsum) >= 5)

  return (
    <div className="sammenlign">
      <div className="sammenlign-duell">
        {velger(0, a, A, vunnet > 0.5)}
        {velger(1, b, B, vunnet < -0.5)}
      </div>
      {vises.length === 0 ? (
        <p className="avspilling-tom">
          {valg.strekk ? 'De to har ikke begge tider på dette strekket.' : 'De to har ingen strekk felles.'}
        </p>
      ) : (
        <>
          {!valg.strekk && strekkene.length < s.strekk.length && (
            <p className="sammenlign-merknad">
              Regnet over de {strekkene.length} av {s.strekk.length} strekkene begge har løpt.
            </p>
          )}
          <section>
            <h3>
              {Math.round(vunnet) === 0
                ? 'De brukte like lang tid'
                : `${navn(hvem(vunnet))} ${sekunder(Math.abs(vunnet))} raskere`}
            </h3>
            {stolper([
              {
                navn: 'Veien',
                under:
                  Math.round(Math.abs(B.lengde - A.lengde)) > 0
                    ? `${fornavn(hvem(B.lengde - A.lengde))} løp ${meter(Math.abs(B.lengde - A.lengde))} kortere`
                    : 'like langt',
                vunnet: hvorfor.vei,
                grense: 0.5,
              },
              {
                navn: 'Farten',
                under:
                  Math.round(Math.abs(pace(A) - pace(B))) > 0
                    ? `${fornavn(hvem(hvorfor.fart))} løp ${sekunder(Math.abs(pace(A) - pace(B)))} per km raskere`
                    : 'like fort',
                vunnet: hvorfor.fart,
                grense: 0.5,
              },
            ])}
          </section>

          {ulike.length > 0 && (
            <section>
              <h3>Vegvalget med lik styrke</h3>
              {lik === null ? (
                <p className="sammenlign-merknad">
                  Kan ikke regnes: det må være minst tre løpere med tider på halvparten av strekkene.
                </p>
              ) : (
                <>
                  <p className="sammenlign-dom">
                    {!valgtydelig
                      ? 'Vegvalgene var omtrent like gode.'
                      : `${fornavn(hvem(valgsum))} valgte best: verdt rundt ${sekunder(Math.abs(valgsum))}${lik.length > 1 ? ` på ${lik.length} strekk` : ''}.`}
                  </p>
                  {ett
                    ? stolper([
                        {
                          navn: 'Vegvalget',
                          under: 'der de løp ulik vei',
                          vunnet: lik[0].valget,
                          grense: lik[0].tydelig ? 0 : Infinity,
                        },
                        { navn: 'Resten', under: 'fart, stopp og bom på samme vei', vunnet: lik[0].resten },
                      ])
                    : stolper(
                        lik.map((q) => ({
                          navn: q.q.st.navn,
                          under:
                            Math.round(q.q.vunnet) === 0
                              ? 'like lang tid på strekket'
                              : `${fornavn(hvem(q.q.vunnet))} ${sekunder(Math.abs(q.q.vunnet))} raskere på strekket`,
                          vunnet: q.valget,
                          grense: q.tydelig ? 0 : Infinity,
                        })),
                        (n) => onStrekk(lik[n].q.st.i),
                      )}
                  <p className="sammenlign-merknad">
                    Tidene er regnet om som om begge var like sterke, etter hvor raske de er på sitt beste i løpet. En bom
                    der de løp ulik vei, regnes med i vegvalget.
                  </p>
                </>
              )}
            </section>
          )}

          <section>
            <h3>Hvem som ledet</h3>
            <Løypegraf
              tittel="Hvem som ledet langs løypa"
              x={ledelse.x}
              poster={postene(ledelse.poster, vises.map((q) => q.st.i), s)}
              format={(v) => tid(Math.abs(v))}
              flate={{
                over: farger.get(a)!,
                under: farger.get(b)!,
                navnOver: `${fornavn(a)} foran`,
                navnUnder: `${fornavn(b)} foran`,
              }}
              serier={[{ id: 'ledelse', navn: 'Ledelsen', kort: '', farge: farger.get(a)!, verdier: ledelse.v }]}
              tekst={(j) =>
                Math.abs(ledelse.v[j]) < 0.5
                  ? 'Likt'
                  : `${fornavn(hvem(ledelse.v[j]))} ${sekunder(Math.abs(ledelse.v[j]))} foran`
              }
              onPek={pek}
            />
          </section>

          {ett ? (
            ett.d.stykker.length > 1 && (
              <section>
                <h3>Forskjellen underveis</h3>
                {stolper(
                  ett.d.stykker.map((q, n) => ({
                    navn: `Del ${n + 1}`,
                    under: veitekst(q.a.lengde, q.b.lengde, q.ulik),
                    vunnet: q.vunnet,
                  })),
                )}
              </section>
            )
          ) : (
            <section>
              <h3>Forskjellen på hvert strekk</h3>
              {stolper(
                strekkene.map((q) => ({
                  navn: q.st.navn,
                  under: veitekst(q.ca.lengde, q.cb.lengde, ulike.includes(q)),
                  vunnet: q.vunnet,
                })),
                (n) => onStrekk(strekkene[n].st.i),
              )}
            </section>
          )}
          <p className="sammenlign-merknad">
            {ett
              ? 'Strekene i kartet går mellom der de to var like lenge etter at de skilte lag, i fargen til den som er raskest akkurat der. Der de løp samme vei, er det ingen streker. Sporet til den raskeste er tykkere.'
              : 'Tallene i kartet er hvor mye raskere den ene var på strekket. Trykk på et strekk for å se hvor det skjedde.'}
          </p>
        </>
      )}
    </div>
  )
}

/** Omtrent så mange streker på et strekk, så de ikke blir et teppe. */
const STREKER = 45

/** Det «To og to» legger i kartet: lappene på strekkene, og på ett strekk også strekene og det brede sporet. */
function kartduell(
  s: Sammenligning,
  a: string,
  b: string,
  strekkene: readonly Duellstrekk[],
  ettStrekk: boolean,
  farger: ReadonlyMap<string, string>,
): Kartduell {
  const [da, db] = [s.deltakere.get(a)!, s.deltakere.get(b)!]
  const ut: Kartduell = { streker: [], spor: [], lapper: [] }
  const farge = (v: number) => farger.get(v > 0 ? a : b)!
  const mest: number[] = []
  const lapp = (vunnet: number, ta: number, tb: number, hvor: string) => {
    if (Math.abs(vunnet) < LIKT_S) return
    const [p, q] = [stedVed(da.spor, da.løp, ta), stedVed(db.spor, db.løp, tb)]
    ut.lapper.push({
      x: (p.x + q.x) / 2,
      y: (p.y + q.y) / 2,
      tekst: sekunder(Math.abs(vunnet)),
      tittel: `${(vunnet > 0 ? da : db).spor.navn} ${sekunder(Math.abs(vunnet))} raskere ${hvor}`,
      farge: farge(vunnet),
    })
    mest.push(Math.abs(vunnet))
  }
  for (const q of strekkene) {
    if (!ettStrekk) {
      const midt = q.d.ved(0.5)
      lapp(q.vunnet, midt.ta, midt.tb, `på ${q.st.navn}`)
      continue
    }
    q.d.stykker.forEach((st, n) => {
      const midt = q.d.ved((st.p0 + st.p1) / 2)
      lapp(st.vunnet, midt.ta, midt.tb, `på del ${n + 1}`)
    })
    const hvert = Math.max(2, Math.round(Math.max(q.ca.tid, q.cb.tid) / STREKER))
    for (const strek of duellstreker(q.d.stykker, q.flyt, hvert).flat()) {
      ut.streker.push({
        fra: stedVed(da.spor, da.løp, strek.ta),
        til: stedVed(db.spor, db.løp, strek.tb),
        farge: farge(strek.hvem),
        dekning: Math.min(0.9, 0.25 + Math.abs(strek.takt) * 2),
      })
    }
    // Sporet til den raskeste, i trinn på to piksler.
    const { flyt } = q
    let nå: { hvem: number; bredde: number; fra: number } | null = null
    const avslutt = (til: number) => {
      if (!nå || nå.hvem === 0 || nå.bredde <= 6 || til <= nå.fra) return
      const vinner = nå.hvem > 0
      const d = vinner ? da : db
      const t = vinner ? flyt.ta : flyt.tb
      ut.spor.push({
        punkter: utsnittMedEnder(d.spor.punkter, d.løp.nullpunkt + t[nå.fra] * 1000, d.løp.nullpunkt + t[til] * 1000),
        farge: farge(nå.hvem),
        bredde: nå.bredde,
      })
    }
    for (let i = 0; i < flyt.p.length; i++) {
      const bredde = 6 + 2 * Math.min(4, Math.round(Math.abs(flyt.takt[i]) * 8))
      if (nå && nå.hvem === flyt.hvem[i] && nå.bredde === bredde) continue
      avslutt(i)
      nå = { hvem: flyt.hvem[i], bredde, fra: i }
    }
    avslutt(flyt.p.length - 1)
  }
  // Det største først: er det ikke plass til alle i kartet, viker de små.
  ut.lapper = ut.lapper
    .map((l, n) => ({ l, n: mest[n] }))
    .sort((x, y) => y.n - x.n)
    .map(({ l }) => l)
  return ut
}
