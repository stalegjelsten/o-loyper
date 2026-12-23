import { useMemo, useState } from 'react'
import type { Kartindeks } from '../lib/kartgjenkjenning'
import type { Løypeutkast } from '../lib/loypelegging'
import {
  delGrunnløypa,
  feilIOppsettet,
  fjernTsjekkisk,
  foreslåUtenKort,
  foreslåVeksling,
  hvorforIkkeGrunnløype,
  lagTsjekkisk,
  tsjekkiskeLengder,
  vekslingHver,
} from '../lib/tsjekkisk'
import type { Course } from '../lib/types'
import { Dialog } from './Dialog'

const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`
const meter = (m: number) => `${Math.round(m / 10) * 10} m`

/**
 * Tsjekkisk stafett av løypa som er framme: hvilke poster som er
 * vekslingspunkter, hvilke de korte løypene hopper over, og lengdene det gir.
 * Lengdene regnes av de ferdige løypene, laget på prøve for hvert valg, så
 * tabellen viser det samme som blir lagt inn i utkastet.
 */
export function TsjekkiskDialog({
  løype,
  utkast,
  indeks,
  gjør,
  onVelgLøype,
  onLukk,
}: {
  løype: Course
  utkast: Løypeutkast
  indeks?: Kartindeks
  gjør: (u: Løypeutkast) => void
  onVelgLøype: (id: string) => void
  onLukk: () => void
}) {
  const event = utkast.event
  const før = løype.tsjekkisk
  const inni = useMemo(() => new Set(løype.controlIds.slice(1, -1)), [løype])
  const [veksling, setVeksling] = useState<string[]>(
    () => før?.veksling.filter((id) => inni.has(id)) ?? foreslåVeksling(event, løype, indeks),
  )
  const [utenKort, setUtenKort] = useState<string[]>(
    () => før?.utenKort.filter((id) => inni.has(id)) ?? foreslåUtenKort(event, løype, veksling),
  )
  const [tilbake, setTilbake] = useState(før?.tilbake ?? true)
  const [kort, setKort] = useState(før?.kort ?? true)
  const [nySti, setNySti] = useState(false)
  const [antall, setAntall] = useState(3)

  const perId = useMemo(() => new Map(event.controls.map((c) => [c.id, c])), [event.controls])
  const sperre = hvorforIkkeGrunnløype(event, løype)
  const valg = { veksling, utenKort, tilbake, kort }
  const feil = sperre ?? feilIOppsettet(løype, valg)
  const resultat = useMemo(
    () => (feil ? null : lagTsjekkisk(utkast, løype.id, { veksling, utenKort, tilbake, kort }, { indeks, nySti })),
    [feil, utkast, løype.id, veksling, utenKort, tilbake, kort, indeks, nySti],
  )
  const lengder = useMemo(() => {
    const grunn = resultat?.event.courses.find((l) => l.id === løype.id)
    return resultat && grunn ? tsjekkiskeLengder(resultat.event, grunn) : null
  }, [resultat, løype.id])

  /** Andre vekslingspunkter gir andre sløyfer, og dermed et nytt forslag til de korte. */
  const byttVeksling = (ny: string[]) => {
    setVeksling(ny)
    setUtenKort(foreslåUtenKort(event, løype, ny))
  }
  const veksle = (liste: string[], id: string) =>
    liste.includes(id) ? liste.filter((x) => x !== id) : [...liste, id]
  const sløyfeFor = new Map(
    sperre ? [] : delGrunnløypa(løype, veksling).sløyfer.flatMap((s, i) => s.map((id) => [id, i + 1] as const)),
  )

  const lag = () => {
    if (!resultat) return
    gjør(resultat)
    const første = resultat.event.courses.find((l) => l.id === løype.id)?.tsjekkisk?.løyper.lang1
    if (!før && første) onVelgLøype(første)
    onLukk()
  }

  return (
    <Dialog
      label={`Tsjekkisk stafett av ${løype.name}`}
      className="tsjekkiskdialog"
      onClose={onLukk}
      lukkPåBakgrunn={false}
    >
      <h2>Tsjekkisk stafett · {løype.name}</h2>
      <p className="hjelp">
        To løpere følger en sti. Den ene løper en sløyfe i terrenget mens den andre jogger stien til
        neste vekslingspunkt, og der bytter de. Merk postene i {løype.name} som er vekslingspunkter;
        starten og målet er det alltid.
      </p>
      {sperre ? (
        <p className="feil">{sperre}</p>
      ) : (
        <>
          <div className="tsjekkisk-hver">
            <label htmlFor="tsjekkisk-antall">Poster i hver sløyfe</label>
            <input
              id="tsjekkisk-antall"
              type="number"
              min={1}
              max={20}
              value={antall}
              onChange={(e) => setAntall(Math.max(1, Math.min(20, Math.floor(Number(e.target.value)) || 1)))}
            />
            <button type="button" onClick={() => byttVeksling(vekslingHver(løype, antall))}>
              Merk hver {antall + 1}. post
            </button>
          </div>
          <div className="tabellrom tsjekkisk-poster">
            <table className="rapport-tabell">
              <thead>
                <tr>
                  <th>Post</th>
                  <th>Sløyfe</th>
                  <th>Vekslingspunkt</th>
                  {kort && <th>Med i kort</th>}
                </tr>
              </thead>
              <tbody>
                {løype.controlIds.slice(1, -1).map((id) => {
                  const kode = perId.get(id)?.code ?? '?'
                  const er = veksling.includes(id)
                  return (
                    <tr key={id} className={er ? 'tsjekkisk-veksling' : undefined}>
                      <td>{kode}</td>
                      <td>{er ? '–' : sløyfeFor.get(id)}</td>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Post ${kode} er vekslingspunkt`}
                          checked={er}
                          onChange={() => byttVeksling(veksle(veksling, id))}
                        />
                      </td>
                      {kort && (
                        <td>
                          {!er && (
                            <input
                              type="checkbox"
                              aria-label={`Post ${kode} er med i de korte løypene`}
                              checked={!utenKort.includes(id)}
                              onChange={() => setUtenKort(veksle(utenKort, id))}
                            />
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <label className="løypelegger-kryss">
            <input type="checkbox" checked={tilbake} onChange={(e) => setTilbake(e.target.checked)} />
            Fram og tilbake, så begge løper alle sløyfene
          </label>
          <label className="løypelegger-kryss">
            <input type="checkbox" checked={kort} onChange={(e) => setKort(e.target.checked)} />
            Lag korte løyper også, med færre poster i sløyfene
          </label>
          {før && (
            <label className="løypelegger-kryss">
              <input type="checkbox" checked={nySti} onChange={(e) => setNySti(e.target.checked)} />
              Legg transporten langs stien på nytt (knekk du har lagt på den, går bort)
            </label>
          )}
          {feil && <p className="feil">{feil}</p>}
          {lengder && (
            <>
              <div className="tabellrom">
                <table className="rapport-tabell" aria-label="Lengden på løypene">
                  <thead>
                    <tr>
                      <th>Løype</th>
                      <th className="rapport-tall">Poster</th>
                      <th className="rapport-tall">Orientering</th>
                      <th className="rapport-tall">Transport</th>
                      <th className="rapport-tall">Utenom kartet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lengder.løyper.map(({ løype: l, lengde }) => (
                      <tr key={l.id}>
                        <td>{l.name}</td>
                        <td className="rapport-tall">{lengde.poster}</td>
                        <td className="rapport-tall">{km(lengde.orientering)}</td>
                        <td className="rapport-tall">{km(lengde.transport)}</td>
                        <td className="rapport-tall">{meter(lengde.utenom)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="tabellrom">
                <table className="rapport-tabell" aria-label="Lengden på sløyfene">
                  <thead>
                    <tr>
                      <th>Sløyfe</th>
                      <th className="rapport-tall">{kort ? 'Lang' : 'Lengde'}</th>
                      {kort && <th className="rapport-tall">Kort</th>}
                      <th className="rapport-tall">Stien</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lengder.sløyfer.map((s, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td className="rapport-tall">{meter(s.lang)}</td>
                        {kort && <td className="rapport-tall">{meter(s.kort)}</td>}
                        <td className="rapport-tall">{meter(s.sti)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hjelp">
                «Utenom kartet» er joggingen langs stien før den første og etter den siste sløyfa.
                {indeks
                  ? ' Transporten følger stien i kartet der den henger sammen, og går ellers rett fram. Rett den med knekk i løypa.'
                  : ' Kartet har ingen stier appen kan lese, så transporten går rett fram. Rett den med knekk i løypa.'}{' '}
                Løypene kan ikke brukes i «Løp med klokka», som bare har én start og ett mål.
              </p>
            </>
          )}
        </>
      )}
      <div className="knapperad fyll">
        {før && (
          <button
            type="button"
            className="fare"
            onClick={() => {
              gjør(fjernTsjekkisk(utkast, løype.id))
              onLukk()
            }}
          >
            Fjern løypene
          </button>
        )}
        <button type="button" onClick={onLukk}>
          Avbryt
        </button>
        <button type="button" className="primar" disabled={!resultat} onClick={lag}>
          {før ? 'Oppdater løypene' : `Lag ${kort ? 'fire' : 'to'} løyper`}
        </button>
      </div>
    </Dialog>
  )
}
