import { Strekklengder } from './Strekklengder'
import type { Veivalgsmotor } from './veivalgHook'
import { endreLøype, type Løypeutkast } from '../lib/loypelegging'
import { avrundetStigning, stigningskilde } from '../lib/veivalg'
import type { Control, Course, Lengdemåling } from '../lib/types'

const prosent = (m: number, lengdeM: number) =>
  lengdeM > 0 ? `${((m / lengdeM) * 100).toFixed(1).replace('.', ',')} %` : ''

/** Navnet på en post i en liste over strekk. */
export function strekkende(c: Pick<Control, 'kind' | 'code'> | undefined): string {
  return c?.kind === 'start' ? 'Start' : c?.kind === 'finish' ? 'Mål' : (c?.code ?? '?')
}

/**
 * Hvordan lengden på løypa måles, og stigningen, under «Innstillinger» i
 * løypeskjemaet. Lengden kan måles langs korteste lovlige vei (sprint), og
 * stigningen kan regnes av Kartverkets høydemodell langs veivalgene. Et tall
 * noen har skrevet, byttes bare når brukeren ber om det.
 */
export function LengdeOgStigning({
  løype,
  utkast,
  gjør,
  motor,
  sprint,
  onVeivalg,
  visVeivalg,
  onVisVeivalg,
  visLovlig,
  onVisLovlig,
  onStrekk,
}: {
  løype: Course
  utkast: Løypeutkast
  gjør: (u: Løypeutkast) => void
  motor: Veivalgsmotor
  /** Kartet er et sprintkart, der lengden måles langs korteste lovlige vei. */
  sprint: boolean
  /** Åpner verktøyet «Veivalg» i kartet. */
  onVeivalg: () => void
  visVeivalg: boolean
  onVisVeivalg: (på: boolean) => void
  /** Veiene lengden er målt langs, i kartet. */
  visLovlig: boolean
  onVisLovlig: (på: boolean) => void
  /** Viser den korteste veien på et strekk i kartet. */
  onStrekk: (fraId: string, tilId: string) => void
}) {
  const lovlig = løype.lengdemåling === 'lovlig'
  const kode = (id: string) => strekkende(utkast.event.controls.find((c) => c.id === id))
  const telles = motor.strekk.filter((s) => !s.merket)
  const uten = telles.filter((s) => s.status !== 'fersk' && !s.vei?.egen)
  const ingen = telles.filter((s) => s.vei?.ingen && s.status === 'fersk')
  const endretEgen = telles.filter((s) => s.vei?.egen && s.status === 'endret')
  const kartEndret = uten.some((s) => s.status === 'kart')

  const { stigning } = motor
  const kilde = stigningskilde(løype)
  const utdatert = kilde === 'regnet' && løype.regnetStigning!.grunnlag !== stigning.grunnlag
  const siste = stigning.siste
  const uenig = siste && stigning.fersk && kilde === 'skrevet' && avrundetStigning(siste.m) !== løype.climbM
  const bruk = (s: NonNullable<typeof siste>) =>
    gjør(endreLøype(utkast, løype.id, { regnetStigning: { m: s.m, grunnlag: s.grunnlag } }))
  const manglerVeivalg = siste ? siste.strekk.length - siste.medVeivalg : 0

  return (
    <>
      <div className="felt" data-omvisning="lengdemåling">
        <label htmlFor="løypelengde">Lengden måles langs</label>
        <select
          id="løypelengde"
          value={løype.lengdemåling ?? 'luftlinje'}
          onChange={(e) => gjør(endreLøype(utkast, løype.id, { lengdemåling: e.target.value as Lengdemåling }))}
        >
          <option value="luftlinje">Luftlinje (strekene i løypa)</option>
          <option value="lovlig" disabled={Boolean(motor.hvorforIkke) && !lovlig}>
            Korteste lovlige vei
          </option>
        </select>
        {!løype.lengdemåling && sprint && !motor.hvorforIkke && (
          <p className="hjelp">
            I sprint måles løypa utenom det som ikke kan eller får passeres.{' '}
            <button
              type="button"
              className="lenkeknapp"
              onClick={() => gjør(endreLøype(utkast, løype.id, { lengdemåling: 'lovlig' }))}
            >
              Mål langs korteste lovlige vei
            </button>
          </p>
        )}
        {motor.hvorforIkke && (lovlig || sprint) && <p className="hjelp">{motor.hvorforIkke}</p>}
        {lovlig && !motor.hvorforIkke && (
          <p className="hjelp" role="status">
            {motor.regner ? (
              `Finner veiene: ${motor.regner.ferdig} av ${motor.regner.av} strekk …`
            ) : motor.venter ? (
              'Finner veiene …'
            ) : uten.length > 0 ? (
              <>
                {kartEndret
                  ? 'Kartet er byttet, eller appen måler på en ny måte, siden lengden ble målt. '
                  : `${uten.length} strekk er ikke målt etter siste endring. `}
                <button type="button" className="lenkeknapp" onClick={motor.regnPåNytt}>
                  Mål på nytt
                </button>
              </>
            ) : ingen.length === 0 && endretEgen.length === 0 ? (
              'Målt utenom det kartet og påtrykket i løypa viser at ikke kan eller får passeres.'
            ) : null}
          </p>
        )}
        {lovlig && !motor.regner && ingen.length > 0 && (
          <p className="hjelp">
            Fant ingen lovlig vei {ingen.map((s) => `${strekkende(s.fra)}–${strekkende(s.til)}`).join(', ')}. De er
            målt rett fram. Tegn veien selv med «Veivalg» hvis kartet ikke viser at det går an.
          </p>
        )}
        {lovlig && endretEgen.length > 0 && (
          <p className="hjelp">
            Veien du har tegnet {endretEgen.map((s) => `${strekkende(s.fra)}–${strekkende(s.til)}`).join(', ')}, er
            fra før posten eller påtrykket ble endret. Se over den med «Veivalg».
          </p>
        )}
        {motor.feil && <p className="hjelp feil">{motor.feil}</p>}
        {lovlig && (
          <Strekklengder
            event={utkast.event}
            løype={løype}
            visIKartet={visLovlig}
            onVisIKartet={onVisLovlig}
            onStrekk={onStrekk}
          />
        )}
      </div>

      <div className="felt" data-omvisning="stigning">
        <label htmlFor="løypestigning">Stigning (m)</label>
        <div className="stigningsrad">
          <input
            id="løypestigning"
            key={løype.climbM ?? 0}
            type="number"
            min={0}
            step={5}
            inputMode="numeric"
            defaultValue={løype.climbM ?? ''}
            onBlur={(e) => {
              const m = Number(e.target.value) || 0
              if (m !== (løype.climbM ?? 0)) gjør(endreLøype(utkast, løype.id, { climbM: m }))
            }}
          />
          {løype.climbM ? <span className="stigningsprosent">{prosent(løype.climbM, løype.lengthM)}</span> : null}
          <button
            type="button"
            className="liten"
            disabled={stigning.regner || motor.strekk.length === 0}
            onClick={async () => {
              const s = await stigning.regn()
              // Et tall noen har skrevet, står til brukeren sier noe annet.
              if (s && kilde !== 'skrevet') bruk(s)
            }}
          >
            {stigning.regner ? 'Regner …' : siste || kilde === 'regnet' ? 'Regn på nytt' : 'Regn ut'}
          </button>
        </div>
        {stigning.feil && <p className="hjelp feil">{stigning.feil}</p>}
        {utdatert && !stigning.regner && (
          <p className="hjelp">Løypa, veivalgene eller kartet er endret siden stigningen ble regnet.</p>
        )}
        {siste && stigning.fersk && (
          <>
            <p className="hjelp" role="status">
              {uenig ? (
                <>
                  Regnet: <strong>{avrundetStigning(siste.m)} m</strong> ({prosent(siste.m, løype.lengthM)}). Tallet i
                  feltet er skrevet inn.{' '}
                  <button type="button" className="lenkeknapp" onClick={() => bruk(siste)}>
                    Bruk {avrundetStigning(siste.m)} m
                  </button>
                </>
              ) : (
                `Regnet til ${siste.m} m, og rundet av til nærmeste 5.`
              )}
              {siste.spenn ? ` Variantene har fra ${siste.spenn.min} til ${siste.spenn.maks} m.` : ''}
            </p>
            {manglerVeivalg > 0 && (
              <p className="hjelp">
                {manglerVeivalg === siste.strekk.length
                  ? 'Ingen av strekkene har et tegnet veivalg'
                  : `${manglerVeivalg} av ${siste.strekk.length} strekk har ikke et tegnet veivalg`}
                , og er regnet langs {motor.hvorforIkke ? 'streken' : 'korteste lovlige vei'}. Stigningen skal måles langs veien
                løperne velger.{' '}
                <button type="button" className="lenkeknapp" onClick={onVeivalg}>
                  Tegn veivalgene
                </button>
              </p>
            )}
            <details className="strekkstigning">
              <summary>Per strekk</summary>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Strekk</th>
                    <th scope="col">Lengde</th>
                    <th scope="col">Opp</th>
                    <th scope="col">Ned</th>
                  </tr>
                </thead>
                <tbody>
                  {siste.strekk.map((s) => (
                    <tr key={`${s.fraId}|${s.tilId}`}>
                      <th scope="row">
                        {kode(s.fraId)}–{kode(s.tilId)}
                        {s.langs === 'lovlig' || s.langs === 'rett' ? <span title="Uten et tegnet veivalg"> *</span> : null}
                      </th>
                      <td>{s.lengdeM} m</td>
                      <td>{s.opp} m</td>
                      <td>{s.ned} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {manglerVeivalg > 0 && <p className="hjelp">* Uten et tegnet veivalg.</p>}
            </details>
            <p className="hjelp">Høyder: © Kartverket</p>
          </>
        )}
        <label className="løypelegger-kryss">
          <input type="checkbox" checked={visVeivalg} onChange={(e) => onVisVeivalg(e.target.checked)} />
          Vis veivalgene i kartet
        </label>
      </div>
    </>
  )
}
