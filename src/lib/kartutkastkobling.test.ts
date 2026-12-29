// @vitest-environment node
//
// Det felles kartutkastet, prøvd med det ekte lageret og koblingen appen bruker,
// uten nettverk imellom: flere tegner i det samme utkastet, mister dekningen og
// får svar som ikke kommer fram.
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import {
  LINJEOBJEKT,
  TOMT_UTKAST,
  medEndret,
  medNytt,
  utenObjekt,
  type Kartobjekt,
  type Kartutkast,
} from './kartobjekt'
import { HER_MS, LUKKET_MS, lesUtkastspørsmål } from './kartutkastdeling'
import { Kartutkastkobling } from './kartutkastkobling'
import { USYNKET, medFlyttede, poster, type Synktilstand } from './kartutkastsynk'
import { flyttUtkast, medKonfliktvalg } from './utkastflytting'
import { Kartutkastlager, Tegnerlager, UTKAST_LEVETID_DAGER } from '../../server/src/kartutkast.ts'

const REV = 'v1'
const sti = (nøkkel: number, x = 0): Kartobjekt => ({
  nøkkel,
  sym: 506000,
  type: LINJEOBJEKT,
  ang: 0,
  punkter: [
    { x, y: nøkkel * 2000, xf: 0, yf: 0 },
    { x: x + 100, y: nøkkel * 2000, xf: 0, yf: 0 },
  ],
})
const { nøkkel: _, ...nySti } = sti(0, 5000)

function rigg() {
  const db = new DatabaseSync(':memory:')
  db.exec("create table events (id text primary key, map_rev_id text); insert into events values ('ev', 'v1')")
  let nå = Date.parse('2026-12-29T12:00:00Z')
  const lager = new Kartutkastlager(db, { nå: () => nå })
  const tegnere = new Tegnerlager({ nå: () => nå })
  const tilstand = { iBruk: true }

  const tegner = (navn: string, fra?: { utkast: Kartutkast | null; synk: Synktilstand }) => {
    const nett = { oppe: true, misterSvar: false }
    const lagret: { nå: { utkast: Kartutkast | null; synk: Synktilstand } | null } = { nå: null }
    const kobling = new Kartutkastkobling({
      eventId: 'ev',
      rev: REV,
      ...fra,
      lagre: (utkast, synk) => (lagret.nå = { utkast, synk }),
    })
    const hvem = { id: `enhet:${navn}`, navn }
    const kobleTil = () =>
      kobling.settSender({
        synk: async (spm) => {
          if (!nett.oppe) throw new Error('Ingen dekning')
          // Gjennom JSON og valideringen, som over nettet.
          const lest = lesUtkastspørsmål(JSON.parse(JSON.stringify({ ...spm, enhet: navn, navn })))
          if (!lest) throw new Error('Serveren sa nei til formen')
          const andre = tegnere.møt('ev', REV, navn, hvem, lest.her)
          const svar = JSON.parse(
            JSON.stringify({ ...lager.synk('ev', REV, lest, hvem, tilstand.iBruk), ...(andre.length > 0 ? { andre } : {}) }),
          )
          if (nett.misterSvar) throw new Error('Svaret kom ikke fram')
          return svar
        },
        lukk: async (seq) => lager.lukk('ev', REV, seq, hvem),
        åpne: async () => lager.åpne('ev', REV, hvem),
      })
    return { kobling, nett, lagret, kobleTil, gjør: (f: (u: Kartutkast) => Kartutkast) => kobling.gjør(f(kobling.utkast)) }
  }
  const delt = async (...navn: string[]) => {
    const ut = navn.map((n) => tegner(n))
    for (const t of ut) {
      t.kobleTil()
      await t.kobling.synk()
    }
    return ut
  }
  return { db, lager, tilstand, tegner, delt, gå: (ms: number) => (nå += ms) }
}

/** Utkastet på en form som er lik uansett rekkefølge. */
const innhold = (u: Kartutkast) =>
  [...poster(u)].map(([id, v]) => `${id}=${JSON.stringify(v)}`).sort()

describe('to som tegner i det samme utkastet', () => {
  it('får hverandres endringer, og nye objekter kolliderer ikke', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medNytt(medEndret(u, sti(1, 10)), nySti).utkast)
    ola!.gjør((u) => utenObjekt(medNytt(u, nySti).utkast, 2))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    await kari!.kobling.synk()
    expect(kari!.kobling.utkast.nye).toHaveLength(2)
    expect(kari!.kobling.utkast.slettet).toEqual([2])
    expect(ola!.kobling.utkast.endret[1]).toEqual(sti(1, 10))
    expect(innhold(kari!.kobling.utkast)).toEqual(innhold(ola!.kobling.utkast))
    expect(kari!.kobling.bilde.usendt).toBe(0)
    expect(ola!.kobling.avPost('o1')).toBe('Kari')
    expect(ola!.kobling.erMitt(2)).toBe(true)
  })

  it('gjør det begge har endret, til en konflikt alle ser, og som én kan avgjøre', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    ola!.gjør((u) => medEndret(u, sti(1, 99)))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    // Karis kom først, og står. Olas er tatt vare på.
    expect(ola!.kobling.utkast.endret[1]).toEqual(sti(1, 10))
    expect(ola!.kobling.utkast.konflikter).toMatchObject([
      { art: 'endret', grunn: 'endret', av: 'Kari', min: sti(1, 99), deres: sti(1, 10) },
    ])
    await kari!.kobling.synk()
    const k = kari!.kobling.utkast.konflikter![0]!
    expect(kari!.kobling.avPost(`k:${k.id}`)).toBe('Ola')

    kari!.gjør((u) => medKonfliktvalg(u, k.id, 'min'))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    expect(ola!.kobling.utkast.konflikter).toBeUndefined()
    expect(ola!.kobling.utkast.endret[1]).toEqual(sti(1, 99))
  })

  it('tar vare på en endring i noe den andre slettet, og omvendt', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => utenObjekt(medEndret(u, sti(2, 10)), 1))
    ola!.gjør((u) => utenObjekt(medEndret(u, sti(1, 99)), 2))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    expect(ola!.kobling.utkast.konflikter?.map((k) => [k.nøkkel, k.art, k.grunn]).sort()).toEqual([
      [1, 'endret', 'slettet'],
      [2, 'slettet', 'endret'],
    ])
    // «Bruk min» på det som var slettet, setter det tilbake på plassen sin i fila.
    const k = ola!.kobling.utkast.konflikter!.find((x) => x.nøkkel === 1)!
    ola!.gjør((u) => medKonfliktvalg(u, k.id, 'min'))
    expect(ola!.kobling.utkast.slettet).toEqual([])
    expect(ola!.kobling.utkast.endret[1]).toEqual(sti(1, 99))
    expect(ola!.kobling.utkast.nye).toEqual([])
  })

  it('lar det siste gjelde når det samme navnet endrer på to enheter, uten konflikt', async () => {
    const r = rigg()
    const [en] = await r.delt('Kari')
    const to = r.tegner('Kari')
    to.kobleTil()
    en!.gjør((u) => medEndret(u, sti(1, 10)))
    to.gjør((u) => medEndret(u, sti(1, 20)))
    await en!.kobling.synk()
    await to.kobling.synk()
    await en!.kobling.synk()
    expect(en!.kobling.utkast.endret[1]).toEqual(sti(1, 20))
    expect(en!.kobling.utkast.konflikter).toBeUndefined()
  })
})

describe('et grep på det som sto på skjermen', () => {
  it('tar ikke bort det som kom fra laget imens', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    const sett = ola!.kobling.utkast
    kari!.gjør((u) => medNytt(medEndret(u, sti(1, 10)), nySti).utkast)
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    ola!.kobling.gjør(medEndret(sett, sti(2, 20)), undefined, sett)
    await ola!.kobling.synk()
    expect(ola!.kobling.utkast.endret).toEqual({ 1: sti(1, 10), 2: sti(2, 20) })
    expect(ola!.kobling.utkast.nye).toHaveLength(1)
  })

  it('blir en konflikt når det var det samme objektet', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    const sett = ola!.kobling.utkast
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    ola!.kobling.gjør(medEndret(sett, sti(1, 99)), undefined, sett)
    await ola!.kobling.synk()
    expect(ola!.kobling.utkast.konflikter).toMatchObject([{ min: sti(1, 99), deres: sti(1, 10) }])
  })

  it('legger to raske grep fra det samme skjermbildet etter hverandre', async () => {
    const [ola] = await rigg().delt('Ola')
    const sett = ola!.kobling.utkast
    ola!.kobling.gjør(medEndret(sett, sti(1, 10)), undefined, sett)
    ola!.kobling.gjør(medEndret(sett, sti(1, 20)), undefined, sett)
    await ola!.kobling.synk()
    expect(ola!.kobling.utkast.konflikter).toBeUndefined()
    expect(ola!.kobling.utkast.endret[1]).toEqual(sti(1, 20))
  })
})

describe('uten dekning', () => {
  it('holder endringene i køen, over en omstart, og sender dem når det er nett', async () => {
    const r = rigg()
    const [kari, ola] = await r.delt('Kari', 'Ola')
    kari!.nett.oppe = false
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    await kari!.kobling.synk()
    expect(kari!.kobling.bilde).toMatchObject({ deling: 'frakoblet', usendt: 1 })
    ola!.gjør((u) => medEndret(u, sti(2, 20)))
    await ola!.kobling.synk()

    const igjen = r.tegner('Kari', JSON.parse(JSON.stringify(kari!.lagret.nå)))
    igjen.kobleTil()
    await igjen.kobling.synk()
    await ola!.kobling.synk()
    expect(innhold(igjen.kobling.utkast)).toEqual(innhold(ola!.kobling.utkast))
    expect(Object.keys(ola!.kobling.utkast.endret)).toEqual(['1', '2'])
  })

  it('gir ingen konflikt med seg selv når et svar ikke kommer fram', async () => {
    const [kari] = await rigg().delt('Kari')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    kari!.nett.misterSvar = true
    await kari!.kobling.synk()
    kari!.gjør((u) => medEndret(u, sti(1, 20)))
    kari!.nett.misterSvar = false
    await kari!.kobling.synk()
    expect(kari!.kobling.utkast.konflikter).toBeUndefined()
    expect(kari!.kobling.utkast.endret[1]).toEqual(sti(1, 20))
    expect(kari!.kobling.bilde.usendt).toBe(0)
  })
})

describe('angring', () => {
  it('tar bare tilbake egne grep, og lar det andre har tegnet, stå', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    ola!.gjør((u) => medEndret(u, sti(2, 20)))
    await ola!.kobling.synk()
    await kari!.kobling.synk()

    expect(kari!.kobling.angre()).toEqual({ hoppet: 0, av: [] })
    expect(kari!.kobling.utkast.endret).toEqual({ 2: sti(2, 20) })
    kari!.kobling.gjørOm()
    expect(kari!.kobling.utkast.endret).toEqual({ 1: sti(1, 10), 2: sti(2, 20) })
  })

  it('rører ikke noe en annen har endret siden, og sier hvem det var', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(medEndret(u, sti(1, 10)), sti(3, 30)))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    ola!.gjør((u) => medEndret(u, sti(1, 77)))
    await ola!.kobling.synk()
    await kari!.kobling.synk()
    expect(kari!.kobling.angre()).toEqual({ hoppet: 1, av: ['Ola'] })
    expect(kari!.kobling.utkast.endret).toEqual({ 1: sti(1, 77) })
  })

  it('gjør små grep som hører sammen, til ett steg', () => {
    const { kobling, gjør } = rigg().tegner('Kari')
    gjør((u) => medEndret(u, sti(1, 5)))
    for (const x of [10, 20, 30]) kobling.gjør(medEndret(kobling.utkast, sti(2, x)), 'drei:2')
    kobling.angre()
    expect(kobling.utkast.endret).toEqual({ 1: sti(1, 5) })
    kobling.angre()
    expect(kobling.utkast).toEqual(TOMT_UTKAST)
    expect(kobling.bilde.kanAngre).toBe(false)
  })

  it('forkaster bare sitt eget i et felles utkast', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    ola!.gjør((u) => medNytt(u, nySti).utkast)
    ola!.kobling.forkast()
    expect(ola!.kobling.utkast.endret).toEqual({ 1: sti(1, 10) })
    expect(ola!.kobling.utkast.nye).toEqual([])
  })
})

describe('når utkastet blir en kartversjon', () => {
  it('er lukket for alle til versjonen er laget, og ingenting går tapt imens', async () => {
    const r = rigg()
    const [kari, ola] = await r.delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    ola!.gjør((u) => medEndret(u, sti(2, 20)))
    await kari!.kobling.synk()
    // Olas er ikke hentet ennå: lukkingen tar det med.
    await ola!.kobling.synk()
    const svar = await kari!.kobling.lukk()
    expect('utkast' in svar && Object.keys(svar.utkast.endret)).toEqual(['1', '2'])

    ola!.gjør((u) => medEndret(u, sti(3, 30)))
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde).toMatchObject({ deling: 'lukket', lukketAv: 'Kari', usendt: 1 })
    expect(await ola!.kobling.lukk()).toEqual({ feil: 'Kari lager en kartversjon av utkastet nå. Den kommer om litt.' })

    // Laget går over til den nye versjonen. Olas endring ligger i køen, til den flyttes.
    r.tilstand.iBruk = false
    r.gå(LUKKET_MS + 1)
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde).toMatchObject({ deling: 'eldre', usendt: 1 })
  })

  it('åpner seg igjen når den som lukket, avbryter eller blir borte', async () => {
    const r = rigg()
    const [kari, ola] = await r.delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    await kari!.kobling.lukk()
    ola!.gjør((u) => medEndret(u, sti(2, 20)))
    await kari!.kobling.åpne()
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde).toMatchObject({ deling: 'delt', usendt: 0 })

    await kari!.kobling.synk()
    await kari!.kobling.lukk()
    ola!.gjør((u) => medEndret(u, sti(2, 25)))
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde.usendt).toBe(1)
    r.gå(LUKKET_MS + 1)
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde.usendt).toBe(0)
  })

  it('stopper når lukkingen viser en konflikt', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    ola!.gjør((u) => medEndret(u, sti(1, 99)))
    await ola!.kobling.synk()
    expect(await kari!.kobling.lukk()).toHaveProperty('feil')
  })

  it('lager versjonen av det som ligger her, uten dekning', async () => {
    const [kari] = await rigg().delt('Kari')
    kari!.nett.oppe = false
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    expect(await kari!.kobling.lukk()).toEqual({ utkast: kari!.kobling.utkast })
  })
})

describe('når det kommer et nytt kart fra karttegneren', () => {
  it('flytter alle enhetene utkastet, uten at noe blir dobbelt', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => medNytt(medEndret(medEndret(u, sti(1, 10)), sti(3, 30)), nySti).utkast)
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    // Ola rekker ett grep til, som ikke blir sendt.
    ola!.nett.oppe = false
    ola!.gjør((u) => utenObjekt(u, 2))

    // I den nye fila står objektene på andre plasser, og sti 3 er endret der også.
    const nytt = [sti(1), sti(2), sti(3, 7)].map((o) => ({ ...o, nøkkel: o.nøkkel + 100 }))
    const ny = rigg()
    const flyttet = ['Kari', 'Ola'].map((navn, i) => {
      const t = [kari!, ola!][i]!
      const f = flyttUtkast(t.kobling.utkast, {
        gammelt: [sti(1), sti(2), sti(3)],
        nytt,
        symboler: new Set([506000]),
        sammeRekke: false,
        navn: 'v1',
      })
      const synk = medFlyttede(USYNKET, TOMT_UTKAST, f, t.kobling.synktilstand)
      return ny.tegner(navn, { utkast: f.utkast, synk })
    })
    for (const t of flyttet) t.kobleTil()
    for (let i = 0; i < 2; i++) for (const t of flyttet) await t.kobling.synk()
    const [a, b] = flyttet.map((t) => t.kobling.utkast)
    expect(innhold(a!)).toEqual(innhold(b!))
    expect(Object.keys(a!.endret)).toEqual(['101'])
    expect(a!.slettet).toEqual([102])
    expect(a!.nye).toHaveLength(1)
    expect(a!.konflikter).toMatchObject([{ grunn: 'endret', nøkkel: 103 }])

    // Den ene avgjør, og en tredje enhet som flytter det samme senere, får svaret.
    flyttet[0]!.gjør((u) => medKonfliktvalg(u, u.konflikter![0]!.id, 'min'))
    await flyttet[0]!.kobling.synk()
    const f = flyttUtkast(kari!.kobling.utkast, { gammelt: [sti(1), sti(2), sti(3)], nytt, symboler: new Set([506000]), sammeRekke: false, navn: 'v1' })
    const sen = ny.tegner('Per', { utkast: f.utkast, synk: medFlyttede(USYNKET, TOMT_UTKAST, f, ola!.kobling.synktilstand) })
    sen.kobleTil()
    await sen.kobling.synk()
    expect(innhold(sen.kobling.utkast)).toEqual(innhold(flyttet[0]!.kobling.utkast))
  })

  it('sender det som er tegnet før arrangementet ble delt', async () => {
    const r = rigg()
    const kari = r.tegner('Kari')
    kari.gjør((u) => medEndret(u, sti(1, 10)))
    kari.gjør((u) => medNytt(u, nySti).utkast)
    kari.kobling.angre()
    expect(kari.kobling.bilde).toMatchObject({ deling: 'av', usendt: 0 })
    kari.kobleTil()
    await kari.kobling.synk()
    const [ola] = await r.delt('Ola')
    expect(innhold(ola!.kobling.utkast)).toEqual(innhold(kari.kobling.utkast))
    expect(ola!.kobling.utkast.nye).toEqual([])
  })
})

describe('hvem som holder på hvor', () => {
  it('viser de andre hva en har valgt, til hen går eller blir borte', async () => {
    const r = rigg()
    const [kari, ola] = await r.delt('Kari', 'Ola')
    expect(ola!.kobling.bilde.andre).toEqual([])
    kari!.kobling.settHer({ valgt: [1], utsnitt: [0, 0, 100, 100] })
    await kari!.kobling.synk()
    ola!.kobling.settHer({ valgt: [] })
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde.andre).toEqual([{ enhet: 'Kari', navn: 'Kari', valgt: [1], utsnitt: [0, 0, 100, 100] }])

    // Uendret er det den samme lista, så ingenting tegnes på nytt.
    const før = ola!.kobling.bilde
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde).toBe(før)

    kari!.kobling.settHer(null)
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde.andre).toEqual([])

    kari!.kobling.settHer({ valgt: [2] })
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde.andre).toHaveLength(1)
    r.gå(HER_MS + 1)
    await ola!.kobling.synk()
    expect(ola!.kobling.bilde.andre).toEqual([])
  })

  it('sier hvem som har endret hva', async () => {
    const [kari, ola] = await rigg().delt('Kari', 'Ola')
    kari!.gjør((u) => utenObjekt(medEndret(u, sti(1, 10)), 3))
    ola!.gjør((u) => medEndret(u, sti(2, 20)))
    await kari!.kobling.synk()
    await ola!.kobling.synk()
    expect(ola!.kobling.andres()).toEqual([
      { nøkkel: 1, av: 'Kari' },
      { nøkkel: 3, av: 'Kari' },
    ])
  })
})

describe('lageret', () => {
  it('tar det som er flyttet hit, bare når ingen har rørt posten', async () => {
    const { lager } = rigg()
    const send = (navn: string, svak: boolean, x: number) =>
      lager.synk(
        'ev',
        REV,
        { fra: 0, enhet: navn, navn, endringer: [{ id: 'o1', sett: 0, ...(svak ? { svak: true as const } : {}), verdi: { objekt: sti(1, x) } }] },
        { id: navn, navn },
        true,
      )
    expect(send('a', true, 1).tatt).toEqual([{ id: 'o1', seq: 1 }])
    expect(send('b', true, 1).tatt).toEqual([{ id: 'o1', seq: 1 }])
    expect(send('c', true, 2).avvist).toEqual(['o1'])
  })

  it('rydder gamle utkast, men aldri det laget bruker', async () => {
    const r = rigg()
    const [kari] = await r.delt('Kari')
    kari!.gjør((u) => medEndret(u, sti(1, 10)))
    await kari!.kobling.synk()
    r.gå((UTKAST_LEVETID_DAGER + 1) * 86_400_000)
    expect(r.lager.rydd()).toBe(0)
    r.db.exec("update events set map_rev_id = 'v2'")
    expect(r.lager.rydd()).toBe(1)
  })

  it('sier nei til poster med feil form', () => {
    const spm = (id: string, verdi: unknown) =>
      lesUtkastspørsmål({ fra: 0, enhet: 'e', navn: 'n', endringer: [{ id, sett: 0, verdi }] })
    expect(spm('o1', { objekt: sti(1) })).not.toBeNull()
    expect(spm('o2', { objekt: sti(1) })).toBeNull()
    expect(spm('o1', { objekt: { ...sti(1), punkter: [] } })).toBeNull()
    expect(spm('o1', { objekt: { ...sti(1), punkter: [{ x: 1e9, y: 0, xf: 0, yf: 0 }] } })).toBeNull()
    expect(spm('o-5', { slettet: true })).toBeNull()
    expect(spm('x1', null)).toBeNull()
    expect(spm('r:a', { retting: { kommentar: 'x', nøkler: ['1'] } })).toBeNull()
  })
})

describe('mange tilfeldige grep', () => {
  /** Tilfeldige tall fra et frø, så en feil kan gjentas. */
  const terning = (frø: number) => () => {
    frø = (frø * 1664525 + 1013904223) >>> 0
    return frø / 2 ** 32
  }

  it('gir alle det samme utkastet, og ingen endring forsvinner stille', async () => {
    for (let frø = 1; frø <= 60; frø++) {
      const slump = terning(frø)
      const n = (maks: number) => Math.floor(slump() * maks)
      const navn = ['Kari', 'Ola', 'Per']
      const tegnere = await rigg().delt(...navn)
      /** Hver tegner setter sin egen x, så det kan sees hvem en utgave er fra. */
      let x = 100
      const siste = new Map<string, number>()
      for (let steg = 0; steg < 40; steg++) {
        const t = tegnere[n(3)]!
        const hvem = navn[tegnere.indexOf(t)]!
        const hva = slump()
        const nøkkel = n(6)
        if (hva < 0.4) {
          t.gjør((u) => medEndret(u, sti(nøkkel, ++x)))
          siste.set(`${hvem}/${nøkkel}`, x)
        } else if (hva < 0.5) t.gjør((u) => utenObjekt(u, nøkkel))
        else if (hva < 0.6) t.gjør((u) => medNytt(u, nySti).utkast)
        else if (hva < 0.65) t.kobling.angre()
        else if (hva < 0.7) t.nett.oppe = !t.nett.oppe
        else if (hva < 0.75) t.nett.misterSvar = !t.nett.misterSvar
        else await t.kobling.synk()
      }
      for (const t of tegnere) Object.assign(t.nett, { oppe: true, misterSvar: false })
      for (let i = 0; i < 4; i++) for (const t of tegnere) await t.kobling.synk()
      const [a, b, c] = tegnere.map((t) => innhold(t.kobling.utkast))
      expect(b, `frø ${frø}`).toEqual(a)
      expect(c, `frø ${frø}`).toEqual(a)
      expect(tegnere.map((t) => t.kobling.bilde.usendt), `frø ${frø}`).toEqual([0, 0, 0])
    }
  })

  it('tar vare på begge utgavene hver gang to endrer det samme uten å ha sett hverandre', async () => {
    for (let frø = 1; frø <= 60; frø++) {
      const slump = terning(frø)
      const [kari, ola] = await rigg().delt('Kari', 'Ola')
      kari!.nett.oppe = false
      ola!.nett.oppe = false
      const begge = [new Map<number, number>(), new Map<number, number>()]
      for (let i = 0; i < 12; i++) {
        const hvem = slump() < 0.5 ? 0 : 1
        const nøkkel = Math.floor(slump() * 5)
        const x = 100 + i
        ;[kari!, ola!][hvem]!.gjør((u) => medEndret(u, sti(nøkkel, x)))
        begge[hvem]!.set(nøkkel, x)
      }
      kari!.nett.oppe = ola!.nett.oppe = true
      for (let i = 0; i < 3; i++) for (const t of [kari!, ola!]) await t.kobling.synk()
      const { endret, konflikter = [] } = kari!.kobling.utkast
      const finnes = [...Object.values(endret), ...konflikter.flatMap((k) => (k.min ? [k.min] : []))]
        .map((o) => `${o.nøkkel}/${o.punkter[0]!.x}`)
      for (const mine of begge) for (const [nøkkel, x] of mine) expect(finnes, `frø ${frø}`).toContain(`${nøkkel}/${x}`)
      expect(innhold(ola!.kobling.utkast)).toEqual(innhold(kari!.kobling.utkast))
    }
  })
})
