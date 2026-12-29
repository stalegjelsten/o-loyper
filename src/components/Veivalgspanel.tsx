import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Star, X } from 'lucide-react'
import { lengreEnnKortest, veivalgCss, type VistStrekk } from '../lib/veivalgsliste'
import { strekkende } from './LengdeOgStigning'
import type { Veivalgene } from './veivalgene'

export const strekknavn = (s: Pick<VistStrekk, 'fra' | 'til'>) => `${strekkende(s.fra)}–${strekkende(s.til)}`

/** «312 m», med stigningen bak når den er kjent. */
export function valgtekst(v: VistStrekk['valg'][number]): string {
  return `${Math.round(v.lengdeM)} m${v.stigning ? ` ↑${Math.round(v.stigning.opp)}` : ''}`
}

/**
 * Ett veivalg: bokstaven i fargen veien har i kartet, lengden og hvor mye lengre
 * den er. Krysset tar det bort, uten at det må velges først.
 */
function Valgknapp({
  strekk,
  plass,
  valgt,
  onVelg,
  onTaBort,
}: {
  strekk: VistStrekk
  plass: number
  valgt: boolean
  onVelg: () => void
  onTaBort: () => void
}) {
  const v = strekk.valg[plass]!
  const lengre = lengreEnnKortest(strekk, plass)
  return (
    <span
      className={`veivalgsknapp${v.fersk ? '' : ' venter'}${valgt ? ' valgt' : ''}`}
      style={{ '--veifarge': veivalgCss(plass) } as React.CSSProperties}
    >
      <button
        type="button"
        className="veivalgsknapp-velg"
        aria-pressed={valgt}
        onClick={onVelg}
        title={v.ulovlig ? 'Kartet viser ingen lovlig vei her. Veien er tegnet rett mellom punktene.' : undefined}
      >
        <b>{v.bokstav}</b>
        <span>
          {valgtekst(v)}
          {lengre > 0 && <small> +{lengre}</small>}
          {v.ulovlig && <small> ulovlig?</small>}
        </span>
        {strekk.beste === plass && v.valg.best && <Star className="i-tekst" aria-label="Merket som det beste" />}
      </button>
      <button
        type="button"
        className="veivalgsknapp-bort"
        onClick={onTaBort}
        aria-label={`Ta bort veivalg ${v.bokstav} på ${strekknavn(strekk)}`}
        title={v.valg.auto ? 'Avvis forslaget' : 'Ta bort'}
      >
        <X aria-hidden="true" />
      </button>
    </span>
  )
}

/**
 * «Veivalg» i panelet for løypa: alle strekkene med lengdene på veivalgene, så
 * løypeleggeren ser hele løypa under ett mens postene flyttes.
 */
export function Veivalgsliste({
  veivalg,
  valgt,
  onVelg,
  onTaBort,
  hvorforIkke,
  onBehold,
}: {
  veivalg: Veivalgene
  valgt: { nøkkel: string; plass: number | null } | null
  onVelg: (strekk: VistStrekk, plass: number | null) => void
  onTaBort: (strekk: VistStrekk, plass: number) => void
  hvorforIkke: string | null
  /** Lagrer forslagene i løypefila, så laget ser de samme. */
  onBehold?: () => void
}) {
  const { strekk, igjen, feil, høydefeil, kanHenteHøyder, prøvIgjen } = veivalg
  const harForslag = strekk.some((s) => s.foreslått && s.valg.length > 0)
  if (strekk.length === 0) {
    return <p className="hjelp">Sett ut postene først. Da får hvert strekk veivalgene sine her.</p>
  }
  return (
    <div className="veivalgsliste" data-omvisning="veivalgsliste">
      <p className="hjelp" role="status">
        {hvorforIkke
          ? `${hvorforIkke} Du kan tegne veivalgene selv: velg et strekk og trykk i kartet.`
          : igjen > 0
            ? `Finner veivalg: ${strekk.length - igjen} av ${strekk.length} strekk …`
            : 'Velg et strekk, og trykk i kartet der et nytt veivalg skal gå. Dra i en post, så følger lengdene med.'}
      </p>
      {feil && (
        <p className="hjelp feil">
          {feil}{' '}
          <button type="button" className="lenkeknapp" onClick={prøvIgjen}>
            Prøv igjen
          </button>
        </p>
      )}
      <ol>
        {strekk.map((s) => {
          const her = valgt?.nøkkel === s.nøkkel
          return (
            <li key={s.nøkkel} className={her ? 'valgt' : undefined}>
              <button type="button" className="veivalgsliste-strekk" aria-pressed={her} onClick={() => onVelg(s, null)}>
                <strong>{strekknavn(s)}</strong>
                <span>
                  luftlinje {Math.round(s.luftM)} m{!s.foreslått && ' · lagret'}
                  {s.avvist.length > 0 && ` · ${s.avvist.length} avvist`}
                </span>
              </button>
              <div className="veivalgsliste-valg">
                {s.valg.map((v, i) => (
                  <Valgknapp
                    key={v.bokstav}
                    strekk={s}
                    plass={i}
                    valgt={her && valgt.plass === i}
                    onVelg={() => onVelg(s, i)}
                    onTaBort={() => onTaBort(s, i)}
                  />
                ))}
                {s.valg.length === 0 && (
                  <span className="hjelp">{s.venter ? 'Finner veivalg …' : hvorforIkke ? 'Ingen tegnet' : 'Ingen veivalg'}</span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {onBehold && harForslag && igjen === 0 && (
        <button type="button" onClick={onBehold} title="Lagrer forslagene i løypa, så hele klubben ser de samme veivalgene">
          Behold alle forslagene
        </button>
      )}
      {høydefeil && !hvorforIkke ? (
        <p className="hjelp">
          Uten stigning. {høydefeil}{' '}
          {kanHenteHøyder && (
            <button type="button" className="lenkeknapp" onClick={prøvIgjen}>
              Prøv igjen
            </button>
          )}
        </p>
      ) : (
        strekk.some((s) => s.valg.some((v) => v.stigning)) && (
          <p className="hjelp">↑ er meter stigning. Høyder: © Kartverket</p>
        )
      )}
    </div>
  )
}

/**
 * Linja over kartet i «Veivalg»: det som gjelder strekket, øverst, og pilene og
 * knappene nederst. Begge radene er alltid der og alltid like høye, og linja er
 * festet nede til venstre, så pilene og knappene står på samme sted uansett
 * hvilket strekk som vises. Får ikke innholdet plass, rulles raden sidelengs.
 */
function Linje({
  navn,
  innhold,
  bytte,
  knapper,
  onForrige,
  onNeste,
}: {
  /** Strekket som er valgt, eller `null`. */
  navn: string | null
  innhold: ReactNode
  /** Bryteren mellom veivalgene og den lovlige veien, i en løype som måles langs den. */
  bytte?: ReactNode
  knapper: ReactNode
  onForrige: () => void
  onNeste: () => void
}) {
  return (
    <>
      <div className="veivalg-innhold">{innhold}</div>
      <div className="veivalg-bunn">
        <div className="veivalg-strekk">
          <button type="button" className="liten" onClick={onForrige} aria-label="Forrige strekk" title="Forrige strekk (←)">
            <ChevronLeft aria-hidden="true" />
          </button>
          <strong>{navn ?? 'Velg strekk'}</strong>
          <button type="button" className="liten" onClick={onNeste} aria-label="Neste strekk" title="Neste strekk (→)">
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
        {bytte}
        <div className="veivalg-knapper">{knapper}</div>
      </div>
    </>
  )
}

/** Linja for veivalgene på strekket som er valgt, og det som kan gjøres med dem. */
export function Veivalgslinje({
  strekk,
  plass,
  onPlass,
  onForrige,
  onNeste,
  onBest,
  onRett,
  onTaBort,
  onForeslå,
  onHentTilbake,
  jobber,
  bytte,
}: {
  strekk: VistStrekk | null
  /** Veivalget som er valgt, eller `null`. */
  plass: number | null
  onPlass: (plass: number | null) => void
  onForrige: () => void
  onNeste: () => void
  onBest: () => void
  /** Bytter mellom å la appen finne veien og å tegne rett mellom punktene. Mangler på et kart som er et bilde. */
  onRett?: () => void
  onTaBort: (plass: number) => void
  /** Nye forslag på et strekk der veivalgene er lagret. Mangler på et kart som er et bilde. */
  onForeslå?: () => void
  /** Henter tilbake forslagene som er avvist på strekket. */
  onHentTilbake: () => void
  jobber: boolean
  bytte?: ReactNode
}) {
  const v = strekk && plass !== null ? strekk.valg[plass] : undefined
  const venter = jobber || Boolean(strekk?.venter)
  return (
    <Linje
      navn={strekk && strekknavn(strekk)}
      bytte={bytte}
      onForrige={onForrige}
      onNeste={onNeste}
      innhold={
        <div className="veivalgsliste-valg" role="group" aria-label="Veivalgene på strekket">
          {strekk?.valg.map((q, i) => (
            <Valgknapp
              key={q.bokstav}
              strekk={strekk}
              plass={i}
              valgt={plass === i}
              onVelg={() => onPlass(plass === i ? null : i)}
              onTaBort={() => onTaBort(i)}
            />
          ))}
          {venter ? (
            <span className="veivalg-lengder">Finner vei …</span>
          ) : (
            !strekk?.valg.length && <span className="veivalg-lengder">{strekk ? 'Ingen veivalg' : 'Ikke noe strekk er valgt'}</span>
          )}
        </div>
      }
      knapper={
        <>
          <button
            type="button"
            className="liten"
            aria-pressed={Boolean(v?.valg.best)}
            disabled={!v}
            onClick={onBest}
            title={
              v
                ? 'Stigningen i løypa regnes langs det beste veivalget. Er ingen merket, er det det korteste.'
                : 'Velg et veivalg først'
            }
          >
            Best
          </button>
          {onRett && (
            <button
              type="button"
              className="liten"
              aria-pressed={Boolean(v?.valg.rett)}
              disabled={!v}
              onClick={onRett}
              title={
                v
                  ? 'Rett fra punkt til punkt, uten å følge kartet. For en passasje kartet ikke viser.'
                  : 'Velg et veivalg først'
              }
            >
              Rett mellom punktene
            </button>
          )}
          {onForeslå && (
            <button
              type="button"
              className="liten"
              disabled={!strekk || strekk.foreslått}
              onClick={onForeslå}
              title={strekk?.foreslått ? 'Dette er forslagene fra appen' : 'Henter appens forslag igjen. Dine egne blir stående.'}
            >
              Foreslå på nytt
            </button>
          )}
          {strekk && strekk.avvist.length > 0 && (
            <button type="button" className="liten" onClick={onHentTilbake} title="Forslagene du har avvist på strekket">
              Hent tilbake {strekk.avvist.length} avvist{strekk.avvist.length > 1 ? 'e' : ''}
            </button>
          )}
        </>
      }
    />
  )
}

/** Linja når det er den lovlige veien, som lengden måles langs, som rettes. */
export function Lovliglinje({
  navn,
  luftM,
  lovligM,
  harVei,
  egen,
  tegner,
  onForrige,
  onNeste,
  onTegn,
  onAppens,
  bytte,
}: {
  navn: string | null
  luftM: number
  /** `null` når kartet ikke viser noen lovlig vei. */
  lovligM: number | null
  harVei: boolean
  /** Veien er tegnet for hånd. */
  egen: boolean
  tegner: boolean
  onForrige: () => void
  onNeste: () => void
  onTegn: () => void
  /** Tar bort den tegnede veien, så appens gjelder igjen. */
  onAppens: () => void
  bytte?: ReactNode
}) {
  return (
    <Linje
      navn={navn}
      bytte={bytte}
      onForrige={onForrige}
      onNeste={onNeste}
      innhold={
        <span className="veivalg-lengder" role="status">
          {navn
            ? `${lovligM === null ? 'ingen lovlig vei i kartet' : `lovlig ${Math.round(lovligM)} m`} · luftlinje ${Math.round(luftM)} m`
            : 'Ikke noe strekk er valgt'}
        </span>
      }
      knapper={
        <>
          <button type="button" className="liten" disabled={!navn || tegner} onClick={onTegn}>
            {navn && !harVei ? 'Tegn veien' : 'Tegn på nytt'}
          </button>
          <button
            type="button"
            className="liten"
            disabled={!egen}
            onClick={onAppens}
            title={egen ? undefined : 'Dette er veien appen har funnet'}
          >
            Bruk appens vei
          </button>
        </>
      }
    />
  )
}
