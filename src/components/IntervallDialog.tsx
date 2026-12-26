import { useMemo, useState } from 'react'
import { dragradFor, dragsteder, dragVedGaflingene, harGafling, valgteDragsteder } from '../lib/gafling'
import { draglengde, dragoversikt, dragposter } from '../lib/loypedeler'
import { dragHver, settDrag, type Løypeutkast } from '../lib/loypelegging'
import type { Course, Dragrad } from '../lib/types'
import { Dialog } from './Dialog'
import { Valgknapper } from './LoypeleggerLayoutPaneler'

/**
 * Intervalløype av løypa som er framme: hvilke poster som er start- og
 * stopp-poster, og hvor lange dragene blir. Dragene er på det samme kartet, og
 * løypa er fortsatt én løype. Er den gaflet, gjelder dragene i alle variantene,
 * og tabellen viser hvor ulike greinene gjør dem.
 */
export function IntervallDialog({
  løype,
  utkast,
  gjør,
  onLukk,
}: {
  løype: Course
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  onLukk: () => void
}) {
  const event = utkast.event
  const gaflet = harGafling(løype)
  const før = useMemo(() => valgteDragsteder(event, løype), [event, løype])
  const mulige = useMemo(() => dragsteder(event, løype), [event, løype])
  const [antall, setAntall] = useState(3)
  const [steder, setSteder] = useState<string[]>(() =>
    før.length > 0 ? før : gaflet ? dragVedGaflingene(event, løype) : dragHver(event, løype, 3),
  )
  const [rad, setRad] = useState<Dragrad>(dragradFor(løype))
  const perId = useMemo(() => new Map(event.controls.map((c) => [c.id, c])), [event.controls])
  const resultat = useMemo(
    () => settDrag(utkast, løype.id, steder, rad),
    [utkast, løype.id, steder, rad],
  )
  const drag = useMemo(() => {
    const ny = resultat.event.courses.find((l) => l.id === løype.id)
    return ny ? dragoversikt(resultat.event, ny) : []
  }, [resultat, løype.id])
  const kode = (postId: string) => {
    const post = perId.get(postId)
    if (post?.kind === 'start') return 'start'
    if (post?.kind === 'finish') return 'mål'
    return post?.code ?? '?'
  }

  return (
    <Dialog
      label={`Intervaller i ${løype.name}`}
      className="tsjekkiskdialog"
      onClose={onLukk}
      lukkPåBakgrunn={false}
    >
      <h2>Intervaller · {løype.name}</h2>
      <p className="hjelp">
        Merk postene der et drag slutter og det neste begynner. De får både postring og
        starttrekant, og hele løypa står på det samme kartet.
        {gaflet && ' Løypa er gaflet: merk postene der alle samles, så begynner alle på neste drag på samme sted.'}
      </p>
      {mulige.length === 0 ? (
        <p className="feil">Løypa trenger minst én post mellom starten og målet.</p>
      ) : (
        <>
          {gaflet ? (
            <div className="tsjekkisk-hver">
              <button type="button" onClick={() => setSteder(dragVedGaflingene(event, løype))}>
                Merk der greinene går ut og møtes
              </button>
            </div>
          ) : (
            <div className="tsjekkisk-hver">
              <label htmlFor="intervall-antall">Poster i hvert drag</label>
              <input
                id="intervall-antall"
                type="number"
                min={1}
                max={20}
                value={antall}
                onChange={(e) => setAntall(Math.max(1, Math.min(20, Math.floor(Number(e.target.value)) || 1)))}
              />
              <button type="button" onClick={() => setSteder(dragHver(event, løype, antall))}>
                Merk {antall === 1 ? 'alle postene' : `hver ${antall}. post`}
              </button>
            </div>
          )}
          <div className="tabellrom tsjekkisk-poster">
            <table className="rapport-tabell">
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Start og stopp</th>
                </tr>
              </thead>
              <tbody>
                {mulige.map(({ leddId, postId, grein }) => {
                  const er = steder.includes(leddId)
                  const greinnavn = grein && `${grein.type === 'sløyfe' ? 'sløyfe' : 'grein'} ${grein.bokstav}`
                  return (
                    <tr key={leddId} className={er ? 'tsjekkisk-veksling' : undefined}>
                      <td>
                        {kode(postId)}
                        {greinnavn && <small> {greinnavn}</small>}
                      </td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Post ${kode(postId)}${greinnavn ? ` i ${greinnavn}` : ''} er start- og stopp-post`}
                          checked={er}
                          onChange={() =>
                            setSteder(er ? steder.filter((s) => s !== leddId) : [...steder, leddId])
                          }
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Valgknapper<Dragrad>
            navn="I postbeskrivelsen"
            verdi={rad}
            valg={[
              ['kartbytte', 'Som kartbytte'],
              ['tekst', 'Drag og lengde'],
              ['ingen', 'Ingenting'],
            ]}
            onChange={setRad}
          />
          {drag.length > 0 && (
            <div className="tabellrom">
              <table className="rapport-tabell" aria-label="Lengden på dragene">
                <thead>
                  <tr>
                    <th>Drag</th>
                    <th>Fra – til</th>
                    <th className="rapport-tall">Poster</th>
                    <th className="rapport-tall">Lengde</th>
                  </tr>
                </thead>
                <tbody>
                  {drag.map((d, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>
                        {d.fra.map(kode).join('/')} – {d.til.map(kode).join('/')}
                      </td>
                      <td className="rapport-tall">{dragposter(d)}</td>
                      <td className="rapport-tall">{draglengde(d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <div className="knapperad fyll">
        {før.length > 0 && (
          <button
            type="button"
            className="fare"
            onClick={() => {
              gjør(settDrag(utkast, løype.id, [], rad))
              onLukk()
            }}
          >
            Fjern dragene
          </button>
        )}
        <button type="button" onClick={onLukk}>
          Avbryt
        </button>
        <button
          type="button"
          className="primar"
          disabled={drag.length === 0}
          onClick={() => {
            gjør(resultat)
            onLukk()
          }}
        >
          {drag.length > 0 ? `Bruk ${drag.length} drag` : 'Bruk'}
        </button>
      </div>
    </Dialog>
  )
}
