import type { Affin, Forskjell } from './kartforskjell'
import type { Forskjellsforespørsel, Forskjellssvar } from './kartforskjell.worker'
import { vedArbeiderfeil } from './nyversjon'

/** En kartfil arbeideren kan lese: id-en den huskes på, og bytene. */
export interface Forskjellskilde {
  id: string
  fil: () => Promise<ArrayBuffer>
}

/**
 * Arbeideren som finner forskjellene mellom to kartfiler, se
 * lib/kartforskjell.ts. Hver fil leses én gang, og står lest til `lukk`.
 */
export function nyForskjellsarbeider() {
  const worker = new Worker(new URL('./kartforskjell.worker.ts', import.meta.url), {
    type: 'module',
  })
  let neste = 1
  let avsluttet: Error | null = null
  const venter = new Map<number, { ok: (v: unknown) => void; feil: (e: Error) => void }>()
  const lastet = new Map<string, Promise<void>>()

  const stoppAlle = (feil: Error) => {
    if (!avsluttet) avsluttet = feil
    for (const v of venter.values()) v.feil(feil)
    venter.clear()
  }

  worker.onmessage = (ev: MessageEvent<Forskjellssvar>) => {
    const d = ev.data
    const nr = 'lastet' in d ? d.lastet : d.svar
    const v = venter.get(nr)
    venter.delete(nr)
    if (!v) return
    if (!d.ok) v.feil(new Error(d.error))
    else v.ok('forskjeller' in d ? d.forskjeller : undefined)
  }
  worker.onerror = (ev) => {
    vedArbeiderfeil(ev)
    stoppAlle(new Error(ev.message || 'Kartsammenligningen stoppet.'))
  }
  worker.onmessageerror = () => {
    stoppAlle(new Error('Kartsammenligningen ga et uleselig svar.'))
  }

  const send = <T>(lag: (nr: number) => Forskjellsforespørsel, overfør: Transferable[] = []) =>
    new Promise<T>((ok, feil) => {
      if (avsluttet) {
        feil(avsluttet)
        return
      }
      const nr = neste++
      venter.set(nr, { ok: ok as (v: unknown) => void, feil })
      worker.postMessage(lag(nr), overfør)
    })

  const last = (k: Forskjellskilde) => {
    let p = lastet.get(k.id)
    if (!p) {
      p = k.fil().then((buffer) => {
        if (avsluttet) throw avsluttet
        // En kopi, så den som eier bufferet, fortsatt har det.
        const kopi = buffer.slice(0)
        return send<void>((id) => ({ last: k.id, buffer: kopi, id }), [kopi])
      })
      lastet.set(k.id, p)
      p.catch(() => lastet.delete(k.id))
    }
    return p
  }

  return {
    async sammenlign(før: Forskjellskilde, etter: Forskjellskilde, affin: Affin): Promise<Forskjell[]> {
      await Promise.all([last(før), last(etter)])
      return send<Forskjell[]>((nr) => ({ sammenlign: nr, før: før.id, etter: etter.id, affin }))
    },
    lukk() {
      stoppAlle(new Error('Avbrutt.'))
      worker.terminate()
    },
  }
}
