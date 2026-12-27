import { useMemo } from 'react'
import { harGafling } from '../lib/gafling'
import { strekklengder, type Strekklengde } from '../lib/veivalg'
import { strekkende } from './LengdeOgStigning'
import type { Course, EventData } from '../lib/types'

/** Hvor mye lenger veien er enn luftlinja, eller «rett fram» når det ikke er noe å snakke om. */
const omvei = (luftM: number, måltM: number) => {
  const prosent = luftM > 0 ? Math.round((måltM / luftM - 1) * 100) : 0
  return prosent > 0 ? `+${prosent} %` : 'rett fram'
}

const forklaring: Record<Strekklengde['slag'], string | null> = {
  omvei: null,
  rett: null,
  merket: 'merket, måles langs merkingen',
  ingen: 'ingen lovlig vei i kartet, målt rett fram',
  mangler: 'ikke målt ennå',
}

/**
 * Det lengden er satt sammen av, når løypa måles langs korteste lovlige vei:
 * strekk for strekk, med luftlinja ved siden av, så løypeleggeren kan se etter
 * at appen har funnet riktig vei. Et trykk på et strekk viser veien i kartet.
 */
export function Strekklengder({
  event,
  løype,
  visIKartet,
  onVisIKartet,
  onStrekk,
}: {
  event: EventData
  løype: Course
  visIKartet: boolean
  onVisIKartet: (på: boolean) => void
  onStrekk: (fraId: string, tilId: string) => void
}) {
  const strekk = useMemo(() => strekklengder(event, løype), [event, løype])
  const gaflet = harGafling(løype)
  const luft = strekk.reduce((sum, s) => sum + s.luftM, 0)
  return (
    <>
      <label className="løypelegger-kryss">
        <input type="checkbox" checked={visIKartet} onChange={(e) => onVisIKartet(e.target.checked)} />
        Vis korteste vei i kartet
      </label>
      {visIKartet && (
        <p className="hjelp">Går en vei feil, trykker du på den grønne streken i kartet og drar den dit den skal gå.</p>
      )}
      <details className="strekkstigning strekklengder">
        <summary>
          {gaflet
            ? 'Korteste vei per strekk'
            : `Per strekk: luftlinje ${Math.round(luft)} m, korteste vei ${løype.lengthM} m`}
        </summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Strekk</th>
              <th scope="col">Luftlinje</th>
              <th scope="col">Korteste vei</th>
              <th scope="col">Omvei</th>
            </tr>
          </thead>
          <tbody>
            {strekk.map((s, i) => {
              const navn = `${strekkende(s.fra)}–${strekkende(s.til)}`
              const om = forklaring[s.slag]
              return (
                <tr key={`${i}|${s.fra.id}|${s.til.id}`}>
                  <th scope="row">
                    {s.slag === 'merket' ? (
                      navn
                    ) : (
                      <button
                        type="button"
                        className="lenkeknapp"
                        title="Vis veien i kartet"
                        onClick={() => onStrekk(s.fra.id, s.til.id)}
                      >
                        {navn}
                      </button>
                    )}
                  </th>
                  <td>{Math.round(s.luftM)} m</td>
                  <td>
                    {Math.round(s.måltM)} m
                    {s.egen || om ? <small>{s.egen ? 'tegnet for hånd' : om}</small> : null}
                  </td>
                  <td>{om ? '' : omvei(s.luftM, s.måltM)}</td>
                </tr>
              )
            })}
          </tbody>
          {!gaflet && (
            <tfoot>
              <tr>
                <th scope="row">Til sammen</th>
                <td>{Math.round(luft)} m</td>
                <td>{løype.lengthM} m</td>
                <td>{omvei(luft, løype.lengthM)}</td>
              </tr>
            </tfoot>
          )}
        </table>
        <p className="hjelp">Trykk på et strekk for å se veien i kartet, og rette den.</p>
      </details>
    </>
  )
}
