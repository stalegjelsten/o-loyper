import { useEffect, useSyncExternalStore } from 'react'
import type { Kartutkastkobling } from './kartutkastkobling'
import { lukkKartutkast, synkKartutkast, type ServerConfig } from './server'

/** Så ofte hentes det nye når noen andre også er i Kart. */
const SAMMEN_MS = 2_500
/** Når brukeren er alene der: noen kan komme til. */
const ALENE_MS = 10_000
/** Utenfor Kart, når noe venter på å bli sendt. */
const VENTER_MS = 20_000

const INGEN_ABONNEMENT = () => () => {}

/**
 * Kobler kartutkastet til laget: sier hvem det sendes til, og henter det de andre
 * tegner så lenge kartredigereren er framme.
 */
export function useKartutkastSynk(valg: {
  kobling: Kartutkastkobling | null
  server: ServerConfig
  /** Delingsnøkkelen, når arrangementet er delt og brukeren har rett til å rette kartet. */
  kode: string | null
  enhet: string | undefined
  navn: string
  /** Kartredigereren er framme. */
  framme: boolean
  /** Noen andre i laget er også i Kart. */
  sammen: boolean
  /** Laget har gått over til en annen kartversjon. */
  onUtdatert: () => void
}): void {
  const { kobling, server, kode, enhet, navn, framme, onUtdatert } = valg
  // Koblingen vet det først; `Tilstede` vet det før den har spurt.
  const flere = useSyncExternalStore(
    kobling ? kobling.abonner : INGEN_ABONNEMENT,
    () => (kobling?.bilde.andre.length ?? 0) > 0,
  )
  const sammen = valg.sammen || flere

  useEffect(() => {
    if (!kobling) return
    if (!kode || !enhet) {
      kobling.settSender(null)
      return
    }
    const { rev } = kobling
    kobling.settSender({
      synk: (spm) => synkKartutkast(server, kode, rev, { ...spm, enhet, navn }),
      lukk: (seq) => lukkKartutkast(server, kode, rev, { seq, enhet, navn }),
      åpne: async () => void (await lukkKartutkast(server, kode, rev, { åpne: true, enhet, navn })),
    })
  }, [kobling, server, kode, enhet, navn])

  useEffect(() => {
    if (!kobling) return
    kobling.onUtdatert = onUtdatert
    return () => {
      kobling.onUtdatert = null
    }
  }, [kobling, onUtdatert])

  useEffect(() => {
    if (!kobling || !kode) return
    let sist = 0
    const hent = () => {
      // På en eldre kartversjon er det ingenting å hente, men laget kan komme dit:
      // en ny versjon er kjent på serveren før laget går over til den.
      if (kobling.bilde.deling === 'eldre' && Date.now() - sist < ALENE_MS) return
      sist = Date.now()
      if (kobling.bilde.usendt > 0 || (framme && document.visibilityState === 'visible')) kobling.hent()
    }
    hent()
    const timer = window.setInterval(hent, framme ? (sammen ? SAMMEN_MS : ALENE_MS) : VENTER_MS)
    document.addEventListener('visibilitychange', hent)
    window.addEventListener('online', hent)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', hent)
      window.removeEventListener('online', hent)
    }
  }, [kobling, kode, framme, sammen])
}
