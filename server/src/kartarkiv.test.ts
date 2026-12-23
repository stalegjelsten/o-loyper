import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { Kartarkivdata } from './kartarkiv.ts'

describe('Kartarkivdata', () => {
  it('tar med kartene fra tabellen som het «kartlager» før', () => {
    const db = new DatabaseSync(':memory:')
    db.exec(`create table kartlager (
      id text primary key, navn text not null, filnavn text not null,
      beskrivelse text not null default '', storrelse integer not null default 0,
      synlig text not null default 'admin', lagt_til integer not null,
      lagt_til_av text, klar integer not null default 0)`)
    db.exec(
      `insert into kartlager (id, navn, filnavn, lagt_til, klar, storrelse)
       values ('a', 'Kolsås', 'kolsas.ocd', 1, 1, 10)`,
    )
    const arkiv = new Kartarkivdata(db)
    expect(arkiv.liste()).toMatchObject([
      {
        navn: 'Kolsås',
        utsnittAv: null,
        annenEier: false,
        bruksavtale: false,
        merknader: '',
        norm: null,
        normAnnet: '',
        målestokk: null,
      },
    ])
    const tabeller = db
      .prepare("select name from sqlite_master where type = 'table'")
      .all() as { name: string }[]
    expect(tabeller.map((t) => t.name)).toEqual(['kartarkiv', 'kartarkivdeling'])
  })

  it('gjør et kart med bruksavtale fra før til en annen klubbs kart', () => {
    const db = new DatabaseSync(':memory:')
    db.exec(`create table kartarkiv (id text primary key, navn text not null, filnavn text not null,
      beskrivelse text not null default '', storrelse integer not null default 0,
      synlig text not null default 'admin', lagt_til integer not null,
      lagt_til_av text, klar integer not null default 0,
      bruksavtale integer not null default 0)`)
    db.exec(
      `insert into kartarkiv (id, navn, filnavn, lagt_til, klar, bruksavtale)
       values ('a', 'Egen', 'a.ocd', 1, 1, 0), ('b', 'Lånt', 'b.ocd', 1, 1, 1)`,
    )
    const arkiv = new Kartarkivdata(db)
    expect(arkiv.liste().map((k) => [k.navn, k.annenEier, k.bruksavtale])).toEqual([
      ['Egen', false, false],
      ['Lånt', true, true],
    ])
  })

  it('setter normen fra en ny fil bare når kartet ikke har noen', () => {
    const arkiv = new Kartarkivdata(new DatabaseSync(':memory:'))
    const omriss: [number, number][] = [
      [10.48, 59.91],
      [10.52, 59.91],
      [10.52, 59.93],
    ]
    const id = arkiv.opprett({
      navn: 'Kolsås',
      filnavn: 'kolsas.ocd',
      beskrivelse: '',
      synlig: 'admin',
      lagtTilAv: null,
      kartinfo: null,
      omriss,
    })
    arkiv.klar(id, 10)
    arkiv.nyFil(id, 11, 'kolsas.ocd', omriss, { målestokk: 4000, norm: 'issprom2019' })
    expect(arkiv.finn(id)).toMatchObject({ målestokk: 4000, norm: 'issprom2019' })
    arkiv.endre(id, { norm: 'annet', normAnnet: 'Skolekart' })
    arkiv.nyFil(id, 12, 'kolsas.ocd', omriss, { målestokk: 5000, norm: 'issprom2019' })
    expect(arkiv.finn(id)).toMatchObject({ målestokk: 5000, norm: 'annet', normAnnet: 'Skolekart' })
  })

  it('rydder bort kart som aldri fikk fila si, men ikke de ferske', () => {
    let nå = 1_000_000
    const arkiv = new Kartarkivdata(new DatabaseSync(':memory:'), { nå: () => nå })
    const felt = {
      filnavn: 'kart.ocd',
      beskrivelse: '',
      synlig: 'admin' as const,
      lagtTilAv: null,
      kartinfo: null,
      omriss: null,
    }
    const gammelt = arkiv.opprett({ ...felt, navn: 'Avbrutt' })
    const ferdig = arkiv.opprett({ ...felt, navn: 'Ferdig' })
    arkiv.klar(ferdig, 10)
    nå += 25 * 60 * 60 * 1000
    const ferskt = arkiv.opprett({ ...felt, navn: 'Lastes opp nå' })

    expect(arkiv.ryddUferdige()).toEqual([gammelt])
    expect(arkiv.finn(gammelt)).toBeNull()
    expect(arkiv.finn(ferdig)).not.toBeNull()
    expect(arkiv.finn(ferskt)).not.toBeNull()
  })

  it('tar bort tabellen med bakgrunnsbildene fra før', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('create table kartarkivbilde (kart_id text primary key, jpeg blob)')
    new Kartarkivdata(db)
    const tabeller = db.prepare("select name from sqlite_master where type = 'table'").all() as { name: string }[]
    expect(tabeller.map((t) => t.name)).toEqual(['kartarkiv', 'kartarkivdeling'])
  })
})
