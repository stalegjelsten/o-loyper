import { erAdmin } from '../../../src/lib/tilgang.ts'
import { createReadStream } from 'node:fs'
import { lesKartinfo, type Kartinfo } from '../../../src/lib/kartinfo.ts'
import { HttpFeil, lesJson, MAKS_KROPP, send } from '../http.ts'
import { anbefaltFor } from '../../../src/lib/klubbfarger.ts'
import {
  kanSeKart,
  kanVæreUtsnittAv,
  lesKartsynlighet,
  MAKS_MERKNADER,
  lesArkivnorm,
  lesMålestokk,
  lesOmriss,
  MAKS_NORMANNET,
  medEtternavn,
  omrissTvil,
  ryddFilnavn,
  type Kartarkivliste,
  type Arkivkart,
} from '../../../src/lib/kartarkiv.ts'
import type { Rutekontekst } from '../api.ts'
import { lesGrunneiere } from '../../../src/lib/grunneiere.ts'
import { MAKS_KROPP_KARTINFO, harMerke, vedlegg } from './felles.ts'

/** Kartarkivet, se `kartarkiv.ts`. */
/** Om kartet vises for den som spør. Et kart uten omriss er bare for administratorene. */
export const serKart = (kart: Arkivkart, admin: boolean, tilgang: boolean) =>
  admin || (tilgang && kanSeKart(kart.synlig, false) && kart.omriss !== null)

export function kartarkivruter(k: Rutekontekst) {
  const {
    spørrer,
    erAdministrator,
    harKartarkiv,
    harKartfiler,
    klubbfarger,
    kartarkiv,
    store,
    lukket,
    engangsløyper,
  } = k

  // --- Kartarkivet ----------------------------------------------------------
  //
  // Bakgrunnskart verten har lagt ut, se `src/lib/kartarkiv.ts`. En
  // administrator styrer arkivet (rollen, som brukerne) og ser alle kartene.
  // Andre ser bare dem som er satt til `alle` og er georeferert — og bare når
  // en administrator har gitt dem kartarkivet (`harKartarkiv`): å være
  // innlogget er ikke nok.
  // Gjester slipper ikke til: rutene står ikke i `GJEST_UTENFOR`.

  const kartadministrator = (req: import('node:http').IncomingMessage) => {
    const { hvem } = spørrer(req)
    if (hvem.slag !== 'bruker' || !erAdmin(hvem.bruker)) {
      throw new HttpFeil(403, 'Bare en administrator kan styre kartarkivet.', 'ikke-admin')
    }
    return hvem.bruker
  }

  const ukjentKart = () => new HttpFeil(404, 'Fant ikke kartet.', 'ukjent-kart')


  const kartliste = (req: import('node:http').IncomingMessage): Kartarkivliste => {
    const admin = erAdministrator(req)
    const tilgang = harKartarkiv(req)
    const farger = klubbfarger.liste()
    return {
      kart: kartarkiv
        .liste()
        .filter((k) => serKart(k, admin, tilgang))
        .map((k) => ({ ...k, fargeoppsett: anbefaltFor(farger, k.id) })),
      kanStyre: admin,
    }
  }

  /**
   * Omrisset appen har regnet av georefereringen i fila. Kartene i arkivet
   * skal være georeferert, så uten et omriss som kan stemme, avvises det.
   */
  const krevOmriss = (verdi: unknown) => {
    let tolket = verdi
    if (typeof verdi === 'string') {
      try {
        tolket = JSON.parse(verdi)
      } catch {
        tolket = null
      }
    }
    const omriss = lesOmriss(tolket)
    if (!omriss) {
      throw new HttpFeil(
        400,
        'Kartet må være georeferert før det kan legges i kartarkivet.',
        'ikke-georeferert',
      )
    }
    const tvil = omrissTvil(omriss)
    if (tvil) throw new HttpFeil(400, tvil, 'ikke-georeferert')
    return omriss
  }

  /** Strømmer en kartfil til disk, og avviser den om den er tom eller for stor. */
  const skrivKartfil = async (id: string, req: import('node:http').IncomingMessage) => {
    const oppgitt = Number(req.headers['content-length'])
    if (Number.isFinite(oppgitt) && oppgitt > MAKS_KROPP) {
      throw new HttpFeil(413, 'Fila er for stor.')
    }
    const skrevet = await store.skrivKartarkivfil(id, req, MAKS_KROPP)
    if (skrevet === 'for-stor') throw new HttpFeil(413, 'Fila er for stor.')
    if (skrevet === 0) throw new HttpFeil(400, 'Tom fil.')
    return skrevet
  }

  lukket('GET', '/api/kartarkiv', ({ req, res }) => {
    send(res, 200, kartliste(req))
  })

  // Eiendommene innenfor et omriss, fra Matrikkelen hos Kartverket (se
  // `eiendommer.ts`), til grunneierne på et kart. For den som styrer
  // arkivet eller ser kart i det; serveren spør, så appen slipper CORS.
  const { eiendommer } = k
  lukket('POST', '/api/kartarkiv/eiendommer', async ({ req, res }) => {
    if (!erAdministrator(req) && !harKartarkiv(req)) {
      throw new HttpFeil(403, 'Du har ikke tilgang til kartarkivet.', 'ikke-kartarkiv')
    }
    const kropp = (await lesJson<Record<string, unknown>>(req, MAKS_KROPP_KARTINFO)) ?? {}
    const omriss = krevOmriss(kropp.omriss)
    try {
      send(res, 200, await eiendommer.hent(omriss))
    } catch (feil) {
      console.error('[api] kunne ikke hente eiendommer fra Kartverket', feil)
      throw new HttpFeil(
        502,
        'Fikk ikke hentet eiendommene fra Kartverket. Prøv igjen om litt.',
        'kartverket',
      )
    }
  })

  /**
   * Legger et kart i arkivet. Kroppen er fila selv, strømmet rett til disk som
   * kartfilene i et arrangement; resten står i adressen:
   * `?navn=&filnavn=&beskrivelse=&synlig=&omriss=&kartinfo=&utsnittAv=&bruksavtale=1`
   * (omrisset og kartopplysningene som JSON, se `lib/kartarkivOmriss.ts` og
   * `lib/kartinfo.ts`). Uten `synlig` er kartet bare for administratorene.
   * Merknadene kan være lange, og settes med PUT etterpå.
   */
  lukket('POST', '/api/kartarkiv', async ({ req, res, url }) => {
    const admin = kartadministrator(req)
    const q = url.searchParams
    const filnavn = ryddFilnavn(q.get('filnavn') ?? '')
    const navn = (q.get('navn') || filnavn.replace(/\.[^.]*$/, '')).trim().slice(0, 120)
    if (!navn) throw new HttpFeil(400, 'Kartet må ha et navn.', 'mangler-navn')
    const omriss = krevOmriss(q.get('omriss'))
    let kartinfo: Kartinfo | null = null
    const kartinfotekst = q.get('kartinfo')
    if (kartinfotekst) {
      try {
        kartinfo = lesKartinfo(JSON.parse(kartinfotekst))
      } catch (feil) {
        throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
      }
    }
    const utsnittAv = q.get('utsnittAv') || null
    if (utsnittAv && !kanVæreUtsnittAv(null, utsnittAv, kartarkiv.liste())) {
      throw new HttpFeil(400, 'Det større kartet finnes ikke i arkivet.', 'ukjent-kart')
    }
    const id = kartarkiv.opprett({
      utsnittAv,
      bruksavtale: q.get('bruksavtale') === '1',
      navn,
      filnavn,
      beskrivelse: (q.get('beskrivelse') ?? '').trim().slice(0, 1000),
      synlig: lesKartsynlighet(q.get('synlig')) ?? 'admin',
      lagtTilAv: admin.navn,
      kartinfo,
      omriss,
      norm: lesArkivnorm(q.get('norm')),
      normAnnet: (q.get('normAnnet') ?? '').trim().slice(0, MAKS_NORMANNET),
      målestokk: lesMålestokk(q.get('malestokk')),
    })
    let skrevet: number
    try {
      skrevet = await skrivKartfil(id, req)
    } catch (feil) {
      kartarkiv.slett(id)
      store.slettKartarkivfil(id)
      throw feil
    }
    const kart = kartarkiv.klar(id, skrevet)
    console.info(`[server] ${admin.navn} la «${navn}» i kartarkivet (${skrevet} bytes)`)
    send(res, 201, kart)
  })

  /**
   * Endrer det som står i kroppen: `navn`, `filnavn`, `beskrivelse`,
   * `synlig`, `kartinfo` og `omriss`. Et kart uten omriss kan ikke gis til
   * alle innloggede.
   */
  lukket('PUT', '/api/kartarkiv/:id', async ({ req, res, params }) => {
    kartadministrator(req)
    const før = kartarkiv.finn(params.id)
    if (!før?.klar) throw ukjentKart()
    // Grunneierlista kan være lang på et kart over en by.
    const kropp = (await lesJson<Record<string, unknown>>(req, 32 * MAKS_KROPP_KARTINFO)) ?? {}
    const endring: Parameters<typeof kartarkiv.endre>[1] = {}
    if (Array.isArray(kropp.grunneiere)) endring.grunneiere = lesGrunneiere(kropp.grunneiere)
    if (typeof kropp.navn === 'string' && kropp.navn.trim()) {
      endring.navn = kropp.navn.trim().slice(0, 120)
    }
    if (typeof kropp.filnavn === 'string' && kropp.filnavn.trim()) {
      endring.filnavn = medEtternavn(kropp.filnavn, før.filnavn)
    }
    if (typeof kropp.beskrivelse === 'string') {
      endring.beskrivelse = kropp.beskrivelse.trim().slice(0, 1000)
    }
    if (typeof kropp.merknader === 'string') {
      endring.merknader = kropp.merknader.trim().slice(0, MAKS_MERKNADER)
    }
    if (typeof kropp.bruksavtale === 'boolean') endring.bruksavtale = kropp.bruksavtale
    if ('norm' in kropp) {
      const norm = lesArkivnorm(kropp.norm)
      if (kropp.norm !== null && !norm) throw new HttpFeil(400, 'Ukjent kartnorm.', 'ukjent-norm')
      endring.norm = norm
    }
    if (typeof kropp.normAnnet === 'string') {
      endring.normAnnet = kropp.normAnnet.trim().slice(0, MAKS_NORMANNET)
    }
    if ('målestokk' in kropp) endring.målestokk = lesMålestokk(kropp.målestokk)
    if ('utsnittAv' in kropp) {
      const forelder = typeof kropp.utsnittAv === 'string' && kropp.utsnittAv ? kropp.utsnittAv : null
      if (forelder && !kanVæreUtsnittAv(før.id, forelder, kartarkiv.liste())) {
        throw new HttpFeil(
          400,
          'Kartet kan ikke være et utsnitt av seg selv, eller av et av sine egne utsnitt.',
          'ugyldig-utsnitt',
        )
      }
      endring.utsnittAv = forelder
    }
    if ('kartinfo' in kropp) {
      try {
        endring.kartinfo = lesKartinfo(kropp.kartinfo)
      } catch (feil) {
        throw new HttpFeil(400, feil instanceof Error ? feil.message : String(feil))
      }
    }
    if ('omriss' in kropp) endring.omriss = krevOmriss(kropp.omriss)
    const synlig = lesKartsynlighet(kropp.synlig)
    if (synlig) {
      if (synlig === 'alle' && !(endring.omriss ?? før.omriss)) {
        throw new HttpFeil(
          400,
          'Kartet er ikke georeferert, og kan ikke gis til andre før fila er byttet.',
          'ikke-georeferert',
        )
      }
      endring.synlig = synlig
    }
    // De anbefalte fargeoppsettene står på oppsettene, se `klubbfarger.ts`.
    if (Array.isArray(kropp.fargeoppsett)) {
      klubbfarger.anbefalFor(
        før.id,
        kropp.fargeoppsett.filter((v): v is string => typeof v === 'string'),
      )
    }
    kartarkiv.endre(params.id, endring)
    send(res, 200, kartliste(req))
  })

  /**
   * Bytter fila til kartet, typisk med en som er georeferert eller revidert.
   * Som ved opplastingen: fila er kroppen, og `?filnavn=&omriss=` i adressen.
   */
  lukket('PUT', '/api/kartarkiv/:id/fil', async ({ req, res, params, url }) => {
    const admin = kartadministrator(req)
    const før = kartarkiv.finn(params.id)
    if (!før?.klar) throw ukjentKart()
    const omriss = krevOmriss(url.searchParams.get('omriss'))
    const filnavn = medEtternavn(url.searchParams.get('filnavn') || før.filnavn, før.filnavn)
    const skrevet = await skrivKartfil(før.id, req)
    kartarkiv.nyFil(før.id, skrevet, filnavn, omriss, {
      målestokk: lesMålestokk(url.searchParams.get('malestokk')),
      norm: lesArkivnorm(url.searchParams.get('norm')),
    })
    console.info(`[server] ${admin.navn} byttet fila til «${før.navn}» i kartarkivet`)
    send(res, 200, kartliste(req))
  })

  lukket('DELETE', '/api/kartarkiv/:id', ({ req, res, params }) => {
    const admin = kartadministrator(req)
    const før = kartarkiv.finn(params.id)
    if (!før) throw ukjentKart()
    kartarkiv.slett(params.id)
    store.slettKartarkivfil(params.id)
    klubbfarger.utenKart(params.id)
    console.info(`[server] ${admin.navn} tok «${før.navn}» ut av kartarkivet`)
    send(res, 200, kartliste(req))
  })

  /**
   * Om den som spør, har en engangsløype på kartet som ikke er gått ut (se
   * `src/lib/engangsloype.ts`). Da får hen fila uten kartarkivet, låst.
   */
  const harEngangsløypePå = (req: import('node:http').IncomingMessage, kartId: string) => {
    const personId = k.eventorpersonen(req)
    return personId !== null && engangsløyper.harPåKart(personId, kartId)
  }

  lukket('GET', '/api/kartarkiv/:id/fil', ({ req, res, params }) => {
    const kart = kartarkiv.finn(params.id)
    // Et kart den som spør ikke skal se, finnes ikke for hen.
    if (!kart?.klar) throw ukjentKart()
    const ser = serKart(kart, erAdministrator(req), harKartarkiv(req))
    if (!ser && !harEngangsløypePå(req, kart.id)) throw ukjentKart()
    const info = store.kartarkivfilInfo(kart.id)
    if (!info) throw ukjentKart()

    // Den som bare skal bruke kartene (`Bruker.kartfiler`), får fila til
    // appen, som tegner kartet av den, men uten at nettleseren tar vare på
    // den og uten et filnavn å lagre den under. Det samme den som bare får
    // kartet til en engangsløype.
    if (!ser || !harKartfiler(req)) {
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': info.size,
        'cache-control': 'private, no-store',
      })
    } else {
      const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
      if (harMerke(req.headers['if-none-match'], etag)) {
        res.writeHead(304, { etag, 'cache-control': 'private, no-cache' }).end()
        return
      }
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-length': info.size,
        etag,
        'cache-control': 'private, no-cache',
        'content-disposition': vedlegg(kart.filnavn),
      })
    }
    const strøm = createReadStream(info.sti)
    strøm.on('error', (feil) => {
      console.error('[api] kunne ikke lese kart i kartarkivet', kart.id, feil)
      res.destroy()
    })
    res.on('close', () => {
      if (!res.writableEnded) strøm.destroy()
    })
    strøm.pipe(res)
  })
}
