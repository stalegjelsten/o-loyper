import { useMemo, useState } from 'react'
import { dragILøypa } from '../lib/loypedeler'
import { dragHver, muligeDragplasser, settDrag, type Løypeutkast } from '../lib/loypelegging'
import type { Course, Dragrad } from '../lib/types'
import { Dialog } from './Dialog'
import { Valgknapper } from './LoypeleggerLayoutPaneler'

const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`

/**
 * Intervalløype av løypa som er framme: hvilke poster som er start- og
 * stopp-poster, og hvor lange dragene blir. Dragene er på det samme kartet, og
 * løypa er fortsatt én løype.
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
  const før = useMemo(() => (løype.kartbytter ?? []).filter((k) => k.drag), [løype])
  const mulige = useMemo(() => muligeDragplasser(event, løype), [event, løype])
  const [antall, setAntall] = useState(3)
  const [plasser, setPlasser] = useState<number[]>(() =>
    før.length > 0 ? før.map((k) => k.plass) : dragHver(event, løype, 3),
  )
  const [rad, setRad] = useState<Dragrad>(før[0]?.drag ?? 'kartbytte')
  const perId = useMemo(() => new Map(event.controls.map((c) => [c.id, c])), [event.controls])
  const resultat = useMemo(
    () => settDrag(utkast, løype.id, plasser, rad),
    [utkast, løype.id, plasser, rad],
  )
  const drag = useMemo(() => {
    const ny = resultat.event.courses.find((l) => l.id === løype.id)
    return ny ? dragILøypa(resultat.event, ny) : []
  }, [resultat, løype.id])
  const kode = (plass: number) => {
    const post = perId.get(løype.controlIds[plass] ?? '')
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
      </p>
      {mulige.length === 0 ? (
        <p className="feil">Løypa trenger minst én post mellom starten og målet.</p>
      ) : (
        <>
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
            <button type="button" onClick={() => setPlasser(dragHver(event, løype, antall))}>
              Merk {antall === 1 ? 'alle postene' : `hver ${antall}. post`}
            </button>
          </div>
          <div className="tabellrom tsjekkisk-poster">
            <table className="rapport-tabell">
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Start og stopp</th>
                </tr>
              </thead>
              <tbody>
                {mulige.map((plass) => {
                  const er = plasser.includes(plass)
                  return (
                    <tr key={plass} className={er ? 'tsjekkisk-veksling' : undefined}>
                      <td>{kode(plass)}</td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Post ${kode(plass)} er start- og stopp-post`}
                          checked={er}
                          onChange={() =>
                            setPlasser(er ? plasser.filter((p) => p !== plass) : [...plasser, plass])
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
                    <tr key={d.fra}>
                      <td>{i + 1}</td>
                      <td>
                        {kode(d.fra)} – {kode(d.til)}
                      </td>
                      <td className="rapport-tall">{d.poster}</td>
                      <td className="rapport-tall">{km(d.lengdeM)}</td>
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
