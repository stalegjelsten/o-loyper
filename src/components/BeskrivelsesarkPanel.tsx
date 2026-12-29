import { Plus, RotateCw } from 'lucide-react'
import { IkonKartbytte, IkonKryssing, IkonMerketLøype, IkonStart } from './ikoner'
import { memo, useState, type ReactNode } from 'react'
import {
  effektivNummereringsstil,
  erPoengløype,
  førsteNummer,
  poengForPost,
  poengsum,
  stilBrukerSekvens,
} from '../lib/etikett'
import { KOLONNE_NAVN } from '../lib/iof'
import { harGafling, variantLøype } from '../lib/gafling'
import { dragILøypa, dragtekst } from '../lib/drag'
import { delvisning } from '../lib/loypedeler'
import { beskrivPost, merkeradEtter, postrad, type Spesialrad } from '../lib/merking'
import {
  endreTekstlinje,
  fjernTekstlinje,
  leggTilTekstlinje,
  settBeskrivelse,
  type Løypeutkast,
} from '../lib/loypelegging'
import { Symbol, SymbolPicker } from './SymbolPicker'
import type { Control, Course, DescriptionBox, Tekstlinje } from '../lib/types'

const KOLONNER: DescriptionBox[] = ['C', 'D', 'E', 'F', 'G', 'H']

function spesialBeskrivelse(rad: Spesialrad): ReactNode {
  const m = rad.meter ? ` ${rad.meter} m` : ''
  switch (rad.ref) {
    case '15.1':
      return <><IkonMerketLøype className="i-tekst" aria-hidden="true" /> Merket løype{m} ut fra posten</>
    case '15.2':
      return <><IkonMerketLøype className="i-tekst" aria-hidden="true" /> Merket løype{m} til neste post</>
    case '15.3':
      return <><IkonKryssing className="i-tekst" aria-hidden="true" /> Obligatorisk kryssingspunkt</>
    case '15.5':
      return <><IkonMerketLøype className="i-tekst" aria-hidden="true" /> Merket løype{m} til kartbytte</>
    case '15.6':
      return rad.vending ? (
        <><RotateCw className="i-tekst" aria-hidden="true" /> Snu kartet (kartvending)</>
      ) : (
        <><IkonKartbytte className="i-tekst" aria-hidden="true" /> Kartbytte</>
      )
    case '16.1':
      return <><IkonMerketLøype className="i-tekst" aria-hidden="true" /> Merket løype{m} til mål</>
    case '16.2':
      return `${rad.meter ? `${rad.meter} m · ` : ''}Merket fra innløpet til mål`
    case '16.3':
      return `${rad.meter ? `${rad.meter} m til mål` : 'Mål'} (ikke merket)`
  }
}

/**
 * Interaktivt IOF-postbeskrivelsesark i sidespalta — som venstrepanelet i
 * Purple Pen. Et klikk i hvilken som helst rute C–H åpner symbolvelgeren
 * direkte for den posten og kolonnen, og egne tekstlinjer kan legges inn
 * øverst, nederst eller over/under enkeltposter.
 *
 * Det tegnes av utkastet, ikke av draget som pågår, og står derfor i ro mens
 * en post dras (`memo`), til draget slippes.
 */
export const BeskrivelsesarkPanel = memo(function BeskrivelsesarkPanel({
  løype: løypeInn,
  variant = null,
  del = null,
  valgtId,
  utkast,
  gjør,
  onVelg,
}: {
  løype: Course
  variant?: string | null
  del?: number | null
  poster?: Control[]
  valgtId: string | null
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onVelg: (id: string) => void
}) {
  const løype =
    variant && harGafling(løypeInn)
      ? variantLøype(utkast.event, løypeInn, variant)
      : løypeInn
  const [redigerer, setRedigerer] = useState<{ post: Control; box: DescriptionBox } | null>(null)
  const [nyLinjeÅpen, setNyLinjeÅpen] = useState(false)
  const [nyPlass, setNyPlass] = useState<Tekstlinje['plass']>('bunn')
  const [nyPostId, setNyPostId] = useState<string>('')
  const [nyTekst, setNyTekst] = useState('')

  const visning = delvisning(utkast.event, løype, del)
  const delInfo = visning.delInfo
  const fraIndeks = delInfo?.fraIndeks ?? 0
  const poster = visning.poster
  const kartbyttePerPlass = new Map((løype.kartbytter ?? []).map((k) => [k.plass, k]))
  const drag = dragILøypa(utkast.event, løype)
  const tekstlinjer = løype.tekstlinjer ?? []
  const linjerMedIndeks = tekstlinjer.map((linje, indeks) => ({ linje, indeks }))
  const vanligePoster = poster.filter((c) => c.kind === 'normal')

  const oppdaterSymbol = (post: Control, box: DescriptionBox, ref: string | null) => {
    const rest = post.descriptions.filter((d) => d.box !== box)
    const neste = ref ? [...rest, { box, ref }] : rest
    gjør(
      settBeskrivelse(
        utkast,
        post.id,
        neste.sort((a, b) => a.box.localeCompare(b.box)),
      ),
    )
  }

  const redigerTekstlinje = (indeks: number, nå: string) => {
    const svar = window.prompt('Rediger tekstlinje (tom tekst sletter linja):', nå)
    if (svar === null) return
    gjør(endreTekstlinje(utkast, løype.id, indeks, svar))
  }

  const renderTekstlinje = ({ linje, indeks }: { linje: Tekstlinje; indeks: number }) => (
    <tr key={`tl-${indeks}`} className="iof-ark-tekstlinje">
      <td colSpan={8}>
        <div className="iof-ark-tekstlinje-rad">
          <button
            type="button"
            className="iof-ark-tekstlinje-tekst"
            onClick={() => redigerTekstlinje(indeks, linje.tekst)}
            title="Klikk for å redigere tekstlinja"
          >
            {linje.tekst}
          </button>
          <button
            type="button"
            className="iof-ark-tekstlinje-slett"
            onClick={() => gjør(fjernTekstlinje(utkast, løype.id, indeks))}
            aria-label={`Fjern tekstlinje «${linje.tekst}»`}
            title="Fjern tekstlinje"
          >
            Fjern
          </button>
        </div>
      </td>
    </tr>
  )

  const erPoeng = erPoengløype(løype)
  const visSekvens = stilBrukerSekvens(effektivNummereringsstil(løype))
  const sumPoeng = erPoeng
    ? poengsum(løype, new Map(utkast.event.controls.map((c) => [c.id, c])))
    : 0
  const poengKol = erPoeng ? (løype.poengkolonne ?? (visSekvens ? 'H' : 'A')) : undefined
  let nr = delInfo ? delInfo.førstePostnummer - 1 : førsteNummer(løype) - 1
  const løypeTittel =
    delInfo && visning.antallDeler > 1
      ? `${løype.name} (${delInfo.del + 1}/${visning.antallDeler})`
      : løype.name
  const visLengdeM = delInfo && visning.antallDeler > 1 ? delInfo.lengdeM : løype.lengthM
  const midtMeta = erPoeng
    ? sumPoeng > 0
      ? `${sumPoeng} p`
      : `${vanligePoster.length} poster`
    : `${(visLengdeM / 1000).toFixed(1).replace(".", ",")} km`
  return (
    <div className="iof-ark-wrap">
      <table className="iof-ark" aria-label={`Postbeskrivelse for ${løypeTittel}`}>
        <thead>
          <tr className="iof-ark-hode">
            <th colSpan={8}>{utkast.event.title}</th>
          </tr>
          {løype.undertittel && (
            <tr className="iof-ark-undertittel">
              <th colSpan={8}>{løype.undertittel}</th>
            </tr>
          )}
          <tr className="iof-ark-meta">
            <th colSpan={3}>{løypeTittel}</th>
            <th colSpan={3}>{midtMeta}</th>
            <th colSpan={2}>{løype.climbM ? `${løype.climbM} m` : ''}</th>
          </tr>
          <tr className="iof-ark-kolonner">
            <th title={poengKol === 'A' ? 'Poeng' : 'Postnummer'}>
              {poengKol === 'A' ? 'Poeng' : 'A'}
            </th>
            <th title={poengKol === 'B' ? 'Poeng' : 'Postkode'}>
              {poengKol === 'B' ? 'Poeng' : 'B'}
            </th>
            {KOLONNER.map((b) => (
              <th key={b} title={b === 'H' && poengKol === 'H' ? 'Poeng' : KOLONNE_NAVN[b]}>
                {b === 'H' && poengKol === 'H' ? 'Poeng' : b}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linjerMedIndeks.filter((x) => x.linje.plass === 'topp').map(renderTekstlinje)}
          {poster.map((post, i) => {
            if (post.kind === 'map-issue') return null
            const løypeIndeks = fraIndeks + i
            const erKartbytteStart = i === 0 && Boolean(delInfo?.starterPåKartbyttePost)
            const erSeparatBytteStart = i === 0 && post.kind === 'map-exchange'
            const førLinjer = linjerMedIndeks.filter(
              (x) => x.linje.plass === 'før-post' && x.linje.postId === post.id,
            )
            const etterLinjer = linjerMedIndeks.filter(
              (x) => x.linje.plass === 'etter-post' && x.linje.postId === post.id,
            )
            const hel = !erSeparatBytteStart ? postrad(utkast.event, løype, løypeIndeks) : null
            const bytte = !erKartbytteStart ? kartbyttePerPlass.get(løypeIndeks) : undefined
            const byttePåDenne = bytte?.drag === 'ingen' ? undefined : bytte
            const merket =
              i < poster.length - 1 ? merkeradEtter(utkast.event, løype, løypeIndeks) : null
            const erValgt = post.id === valgtId
            const gruppeSkille = (i + 1) % 3 === 0 && i < poster.length - 1

            if (post.kind === 'normal' && !erKartbytteStart) nr++
            const gjeldendeNr = nr
            const postPoeng = erPoeng && post.kind === 'normal' ? poengForPost(løype, post.id) : undefined
            const byBox = new Map(post.descriptions.map((d) => [d.box, d]))

            return (
              <ArkRadGruppe key={`${post.id}-${i}`}>
                {førLinjer.map(renderTekstlinje)}
                {hel || post.kind === 'finish' ? (
                  <tr
                    className={`iof-ark-helrad${erValgt ? ' valgt' : ''}${gruppeSkille && !merket ? ' skille' : ''}`}
                    onClick={() => onVelg(post.id)}
                  >
                    <td colSpan={8}>{spesialBeskrivelse(hel ?? { ref: '16.3' })}</td>
                  </tr>
                ) : (
                  <tr
                    className={`iof-ark-rad${erValgt ? ' valgt' : ''}${gruppeSkille && !merket && !byttePåDenne ? ' skille' : ''}`}
                  >
                    <td className="iof-ark-nr" onClick={() => onVelg(post.id)}>
                      {post.kind === 'start' || erSeparatBytteStart
                        ? <IkonStart className="i-tekst" aria-label="Start" />
                        : erKartbytteStart
                          ? <IkonKartbytte className="i-tekst" aria-label="Kartbytte" />
                          : poengKol === 'A'
                            ? (postPoeng ?? '')
                            : visSekvens
                              ? gjeldendeNr
                              : ''}
                    </td>
                    <td className="iof-ark-kode" onClick={() => onVelg(post.id)}>
                      {post.kind === 'normal'
                        ? poengKol === 'B' && postPoeng !== undefined
                          ? postPoeng
                          : (post.code ?? '–')
                        : ''}
                    </td>
                    {KOLONNER.map((box) => {
                      const entry = byBox.get(box)
                      const kanRedigere = post.kind === 'normal'
                      if (box === 'H' && poengKol === 'H' && postPoeng !== undefined) {
                        return (
                          <td key={box} className="iof-ark-celle iof-ark-nr" onClick={() => onVelg(post.id)}>
                            {postPoeng}
                          </td>
                        )
                      }
                      return (
                        <td key={box} className={`iof-ark-celle${box === 'C' || box === 'F' ? ' tykk-v' : ''}`}>
                          {kanRedigere ? (
                            <button
                              type="button"
                              className="iof-ark-rute"
                              title={`Post ${post.code ?? gjeldendeNr}, kolonne ${box} (${KOLONNE_NAVN[box]})`}
                              onClick={() => {
                                onVelg(post.id)
                                setRedigerer({ post, box })
                              }}
                            >
                              {entry?.ref ? (
                                <Symbol box={box} ref={entry.ref} size={22} />
                              ) : entry?.text ? (
                                <span className="iof-ark-celletekst">{entry.text}</span>
                              ) : (
                                <span className="iof-ark-tom" aria-hidden="true" />
                              )}
                            </button>
                          ) : null}
                        </td>
                      )
                    })}
                  </tr>
                )}
                {byttePåDenne && (
                  <tr className={`iof-ark-helrad${gruppeSkille && !merket ? ' skille' : ''}`}>
                    <td colSpan={8}>
                      {byttePåDenne.drag === 'tekst'
                        ? dragtekst(drag, løypeIndeks)
                        : spesialBeskrivelse({
                            ref: '15.6',
                            vending: Boolean(byttePåDenne.vending),
                            ...(byttePåDenne.drag ? { drag: true } : {}),
                          })}
                    </td>
                  </tr>
                )}
                {merket && (
                  <tr className={`iof-ark-helrad${gruppeSkille ? ' skille' : ''}`}>
                    <td colSpan={8}>{spesialBeskrivelse(merket)}</td>
                  </tr>
                )}
                {etterLinjer.map(renderTekstlinje)}
              </ArkRadGruppe>
            )
          })}
          {linjerMedIndeks.filter((x) => x.linje.plass === 'bunn').map(renderTekstlinje)}
        </tbody>
      </table>

      {løype.beskrivelsesmodus && løype.beskrivelsesmodus !== 'symboler' && (
        <p className="hjelp">
          Visningsmodus: <strong>{løype.beskrivelsesmodus === 'tekst' ? 'Tekst' : 'Symboler og tekst'}</strong>.
          {valgtId && (() => {
            const p = poster.find((c) => c.id === valgtId)
            return p ? ` Valgt post: «${beskrivPost(utkast.event, p) || '–'}».` : ''
          })()}
        </p>
      )}

      {nyLinjeÅpen ? (
        <div className="iof-ark-nylinje">
          <div className="felt">
            <label htmlFor="ny-tekstlinje-plass">Plassering</label>
            <select
              id="ny-tekstlinje-plass"
              value={nyPlass}
              onChange={(e) => setNyPlass(e.target.value as Tekstlinje['plass'])}
            >
              <option value="topp">Øverst i beskrivelsen</option>
              <option value="bunn">Nederst i beskrivelsen</option>
              {vanligePoster.length > 0 && <option value="før-post">Rett over en post</option>}
              {vanligePoster.length > 0 && <option value="etter-post">Rett under en post</option>}
            </select>
          </div>
          {(nyPlass === 'før-post' || nyPlass === 'etter-post') && vanligePoster.length > 0 && (
            <div className="felt">
              <label htmlFor="ny-tekstlinje-post">Post</label>
              <select
                id="ny-tekstlinje-post"
                value={nyPostId || vanligePoster[0]!.id}
                onChange={(e) => setNyPostId(e.target.value)}
              >
                {vanligePoster.map((c, idx) => (
                  <option key={`${c.id}-${idx}`} value={c.id}>
                    Post {idx + 1} ({c.code ?? '?'})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="felt">
            <label htmlFor="ny-tekstlinje-tekst">Tekst</label>
            <input
              id="ny-tekstlinje-tekst"
              type="text"
              placeholder="F.eks. Vei krysses på eget ansvar"
              value={nyTekst}
              onChange={(e) => setNyTekst(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && nyTekst.trim()) {
                  const postId =
                    nyPlass === 'før-post' || nyPlass === 'etter-post'
                      ? nyPostId || vanligePoster[0]?.id
                      : undefined
                  gjør(leggTilTekstlinje(utkast, løype.id, { plass: nyPlass, postId, tekst: nyTekst }))
                  setNyTekst('')
                  setNyLinjeÅpen(false)
                }
              }}
            />
          </div>
          <div className="knapperad">
            <button onClick={() => setNyLinjeÅpen(false)}>Avbryt</button>
            <button
              className="primar"
              disabled={!nyTekst.trim()}
              onClick={() => {
                const postId =
                  nyPlass === 'før-post' || nyPlass === 'etter-post'
                    ? nyPostId || vanligePoster[0]?.id
                    : undefined
                gjør(leggTilTekstlinje(utkast, løype.id, { plass: nyPlass, postId, tekst: nyTekst }))
                setNyTekst('')
                setNyLinjeÅpen(false)
              }}
            >
              Legg til
            </button>
          </div>
        </div>
      ) : (
        <button className="rad løypelegger-ny" onClick={() => setNyLinjeÅpen(true)}>
          <Plus aria-hidden="true" /> Legg til tekstlinje
        </button>
      )}

      {redigerer && (
        <SymbolPicker
          box={redigerer.box}
          value={
            utkast.event.controls
              .find((c) => c.id === redigerer.post.id)
              ?.descriptions.find((d) => d.box === redigerer.box)?.ref ?? null
          }
          onChange={(ref) => {
            const fersk = utkast.event.controls.find((c) => c.id === redigerer.post.id)
            if (fersk) oppdaterSymbol(fersk, redigerer.box, ref)
          }}
          onClose={() => setRedigerer(null)}
        />
      )}
    </div>
  )
})

function ArkRadGruppe({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
