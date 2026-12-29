import { vedArbeiderfeil } from './nyversjon'
import type { Løypehindre } from './hinderkart'
import type { Strekkstigning } from './stigning'
import type { Strekkoppgave, Veivalgsforespørsel, Veivalgssvar } from './veivalg.worker'
import type { Veiforslag } from './veiforslag'
import type { Affin } from './worldfil'
import type { Punkt } from './types'

type Uten<T> = T extends unknown ? Omit<T, 'id'> : never

/**
 * Arbeideren som regner veivalg og stigning, med svarene som løfter. `hentKart`
 * kalles første gang en vei skal regnes: kartet er stort, og de fleste som åpner
 * løypene, trenger ikke dette.
 */
export function nyVeivalgsarbeider(hentKart: () => Promise<ArrayBuffer>) {
  const worker = new Worker(new URL('./veivalg.worker.ts', import.meta.url), { type: 'module' })
  let nr = 0
  let død: Error | null = null
  let kart: Promise<void> | null = null
  const venter = new Map<number, { svar: (s: Veivalgssvar & { ok: true }) => void; feil: (e: Error) => void }>()
  worker.onmessage = (ev: MessageEvent<Veivalgssvar>) => {
    const v = venter.get(ev.data.id)
    if (!v) return
    if (!ev.data.ok) {
      venter.delete(ev.data.id)
      v.feil(new Error(ev.data.error))
      return
    }
    if (ev.data.slag !== 'vei') venter.delete(ev.data.id)
    v.svar(ev.data)
  }
  worker.onerror = (ev) => {
    vedArbeiderfeil(ev)
    død = new Error('Klarte ikke å regne veivalgene.')
    for (const v of venter.values()) v.feil(død)
    venter.clear()
  }

  const send = (
    m: Uten<Veivalgsforespørsel>,
    overfør: Transferable[] = [],
    underveis?: (s: Veivalgssvar & { ok: true }) => void,
  ): { id: number; svar: Promise<Veivalgssvar & { ok: true }> } => {
    const id = ++nr
    const svar = new Promise<Veivalgssvar & { ok: true }>((ferdig, feil) => {
      if (død) {
        feil(død)
        return
      }
      venter.set(id, { svar: (s) => (s.slag === 'vei' ? underveis?.(s) : ferdig(s)), feil })
      worker.postMessage({ ...m, id }, overfør)
    })
    return { id, svar }
  }

  const klart = () =>
    (kart ??= (async () => {
      // En egen kopi: bufferen flyttes til arbeideren og er tom her etterpå.
      const buffer = (await hentKart()).slice(0)
      await send({ slag: 'kart', buffer }, [buffer]).svar
    })().catch((e) => {
      kart = null
      throw e
    }))

  return {
    /**
     * Regner lovlige veier, eller veivalgene når oppgaven har `via`. `påVei`
     * kalles for hver etter hvert som den er ferdig. Avbrytes signalet, stopper
     * arbeideren etter den den er på. `meterPerMm` er målestokken på kartet.
     */
    async veier(
      oppgaver: Strekkoppgave[],
      hindre: Løypehindre,
      meterPerMm: number,
      påVei: (strekk: string, vei: { punkter: Punkt[]; mm: number } | null) => void,
      signal?: AbortSignal,
    ): Promise<void> {
      if (oppgaver.length === 0) return
      await klart()
      if (signal?.aborted) return
      const { id, svar } = send({ slag: 'veier', oppgaver, hindre, meterPerMm }, [], (s) => {
        if (s.slag === 'vei' && !signal?.aborted) påVei(s.strekk, s.vei)
      })
      signal?.addEventListener('abort', () => worker.postMessage({ slag: 'avbryt', id } satisfies Veivalgsforespørsel), { once: true })
      await svar
    },
    /** Veivalgene appen foreslår på et strekk, det korteste først. */
    async forslag(oppgave: Strekkoppgave, hindre: Løypehindre, meterPerMm: number): Promise<Veiforslag[]> {
      await klart()
      const svar = await send({ slag: 'forslag', oppgave, hindre, meterPerMm }).svar
      return svar.slag === 'forslag' ? svar.forslag : []
    },
    /** Stigningen på hvert strekk, i hver variant av løypa. */
    async stigning(oppgave: {
      epsg: number
      affin: Affin
      baner: Punkt[][]
      rekker: number[][]
    }): Promise<Strekkstigning[][]> {
      const svar = await send({ slag: 'stigning', ...oppgave }).svar
      return svar.slag === 'stigning' ? svar.varianter : []
    },
    stopp() {
      død = new Error('Avbrutt.')
      for (const v of venter.values()) v.feil(død)
      venter.clear()
      worker.terminate()
    },
  }
}

export type Veivalgsarbeider = ReturnType<typeof nyVeivalgsarbeider>
