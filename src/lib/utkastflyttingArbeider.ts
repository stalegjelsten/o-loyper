import type { Kartutkast } from './kartobjekt'
import { vedArbeiderfeil } from './nyversjon'
import type { Flytting } from './utkastflytting'
import type { Flytteforespørsel, Flyttesvar } from './utkastflytting.worker'

/** Arbeideren som flytter et kartutkast til en ny kartversjon, se lib/utkastflytting.ts. */
export function nyFlyttearbeider() {
  const worker = new Worker(new URL('./utkastflytting.worker.ts', import.meta.url), {
    type: 'module',
  })
  /** Svarene kommer i den rekkefølgen det ble spurt. */
  const venter: { ok: (f: Flytting | null) => void; feil: (e: Error) => void }[] = []
  let avsluttet: Error | null = null
  const lastet = new Set<string>()

  const stoppAlle = (feil: Error) => {
    avsluttet ??= feil
    for (const v of venter.splice(0)) v.feil(feil)
  }
  worker.onmessage = (ev: MessageEvent<Flyttesvar>) => {
    const v = venter.shift()
    if (ev.data.ok) v?.ok(ev.data.flytting)
    else v?.feil(new Error(ev.data.error))
  }
  worker.onerror = (ev) => {
    vedArbeiderfeil(ev)
    stoppAlle(new Error(ev.message || 'Flyttingen av kartutkastet stoppet.'))
  }
  worker.onmessageerror = () => stoppAlle(new Error('Flyttingen av kartutkastet ga et uleselig svar.'))

  const send = (melding: Flytteforespørsel, overfør: Transferable[] = []) =>
    new Promise<Flytting | null>((ok, feil) => {
      if (avsluttet) return feil(avsluttet)
      venter.push({ ok, feil })
      worker.postMessage(melding, overfør)
    })

  return {
    /** Leser kartfila til en versjon, én gang. */
    async last(rev: string, buffer: ArrayBuffer): Promise<void> {
      if (lastet.has(rev)) return
      lastet.add(rev)
      const kopi = buffer.slice(0)
      await send({ last: rev, buffer: kopi }, [kopi])
    },
    async flytt(
      utkast: Kartutkast,
      valg: { fra: string; til: string; sammeRekke: boolean; start?: Kartutkast; navn: string },
    ): Promise<Flytting> {
      return (await send({ flytt: utkast, ...valg }))!
    },
    lukk() {
      stoppAlle(new Error('Avbrutt.'))
      worker.terminate()
    },
  }
}

export type Flyttearbeider = ReturnType<typeof nyFlyttearbeider>
