// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { alleVarianter } from '../lib/gafling'
import {
  lagGafling,
  leggTilPost,
  nyLøype,
  settBeskrivelse,
  settInnILøype,
  settInnVedInnsettingspunkt,
  settKartbyttePåPost,
  settLøypetype,
  settMaksVarianter,
  settMedKartbytte,
  startUtkast,
  type Løypeutkast,
} from '../lib/loypelegging'
import type { EventData } from '../lib/types'
import { Postpanel } from './LoypeleggerPostPaneler'

afterEach(cleanup)

function vis(
  endre: (u: Løypeutkast, id: string) => Løypeutkast = (u) => u,
  { plass = 2, medMål = true }: { plass?: number; medMål?: boolean } = {},
) {
  const l = nyLøype(
    startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData),
    'Lang',
  )
  let u = l.utkast
  for (let i = 0; i <= (medMål ? 4 : 3); i++) {
    const r = leggTilPost(u, i === 0 ? 'start' : i === 4 ? 'finish' : 'normal', { x: i * 10, y: 0 })
    u = settInnILøype(r.utkast, l.id, r.id)
  }
  const løype = () => u.event.courses[0]!
  const postId = løype().controlIds[plass]!
  u = settBeskrivelse(endre(u, l.id), postId, [
    { box: 'D', ref: '1.1' },
    { box: 'G', ref: '11.1N' },
  ])
  const gjør = vi.fn()
  render(
    <Postpanel
      post={u.event.controls.find((c) => c.id === postId)!}
      løype={løype()}
      variant={null}
      onVelgVariant={vi.fn()}
      onLeggIGrein={vi.fn()}
      onSettKlype={vi.fn()}
      antallLøyper={1}
      utkast={u}
      gjør={gjør}
      onLukk={vi.fn()}
    />,
  )
  return { gjør, postId }
}

describe('Postpanel', () => {
  it('viser verken gafling, klyper eller kartbytte i en vanlig løype', () => {
    vis()
    expect(screen.queryByText('+ Gafling')).toBeNull()
    expect(screen.queryByText('Klype-O')).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Ved posten' })).toBeNull()
    expect(screen.queryByText('Bytt ut …')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Flere valg/ }))
    expect(screen.getByText('Bytt ut …')).toBeTruthy()
  })

  it('viser det som hører til typen, og bare det', () => {
    vis((u, id) => settLøypetype(u, id, 'gaflet'))
    expect(screen.getByText('+ Gafling')).toBeTruthy()
    expect(screen.queryByText('Klype-O')).toBeNull()
    cleanup()
    vis((u, id) => settLøypetype(u, id, 'klype'))
    expect(screen.getByText('Klype-O')).toBeTruthy()
    expect(screen.queryByText('+ Gafling')).toBeNull()
    cleanup()
    vis((u, id) => settLøypetype(u, id, 'intervaller'))
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Rett videre', 'Nytt drag'])
    // En intervalløype kan også gafles.
    expect(screen.getByText('+ Gafling')).toBeTruthy()
    cleanup()
    vis((u, id) => settMedKartbytte(u, id, true))
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Rett videre',
      'Kartbytte',
      'Kartvending ↻',
    ])
  })

  it('lar kartet vendes mellom sløyfene i en sommerfugl', () => {
    const { gjør } = vis((u, id) =>
      settKartbyttePåPost(lagGafling(u, id, 2, 'sløyfe', 2), id, 4, { aktiv: true, vending: true }, 'AB'),
    )
    const valgt = () => screen.getAllByRole('radio', { checked: true }).map((r) => r.textContent)
    expect(valgt()).toEqual(['Kartvending ↻', 'Etter sløyfene'])
    fireEvent.click(screen.getByRole('radio', { name: 'Mellom sløyfene' }))
    const ny = gjør.mock.calls[0]![0] as Løypeutkast
    expect(ny.event.courses[0]!.ledd!.flatMap((l) => (l.kartbytte ? [l.etterSløyfe] : []))).toEqual([1])
    cleanup()
    // Valget leses tilbake når panelet åpnes på nytt.
    vis((u, id) =>
      settKartbyttePåPost(lagGafling(u, id, 2, 'sløyfe', 2), id, 4, { aktiv: true, vending: true, etterSløyfe: 1 }, 'AB'),
    )
    expect(valgt()).toEqual(['Kartvending ↻', 'Mellom sløyfene'])
    expect(screen.getByText(/tilbake etter den første sløyfa/)).toBeTruthy()
  })

  it('sier hvorfor valgene mangler på den siste posten i løypa', () => {
    const sist = { plass: 3, medMål: false }
    vis((u, id) => settMedKartbytte(u, id, true), sist)
    expect(screen.queryByRole('radiogroup', { name: 'Ved posten' })).toBeNull()
    expect(screen.getByText(/Kartet kan ikke byttes på den siste posten/)).toBeTruthy()
    cleanup()
    vis((u, id) => settLøypetype(u, id, 'gaflet'), sist)
    expect(screen.queryByText('+ Gafling')).toBeNull()
    expect(screen.getByText(/Sett ut neste post\s+først/)).toBeTruthy()
    cleanup()
    vis((u) => u, sist)
    expect(screen.queryByText(/siste posten/)).toBeNull()
  })

  describe('i en gaflet løype', () => {
    /** Start, 1, 2, 3 og mål, gaflet fra 2 til 3 med én post i hver grein. Panelet viser posten i grein A, eller B med `grein: 1`. */
    function visIGrein(
      variant: string | null,
      { grein = 0, endre = (u) => u }: { grein?: 0 | 1; endre?: (u: Løypeutkast, id: string) => Løypeutkast } = {},
    ) {
      const l = nyLøype(
        startUtkast({ title: 'T', mapScale: 10000, controls: [], courses: [] } as unknown as EventData),
        'Lang',
      )
      let u = l.utkast
      for (let i = 0; i <= 4; i++) {
        const r = leggTilPost(u, i === 0 ? 'start' : i === 4 ? 'finish' : 'normal', { x: i * 10, y: 0 })
        u = settInnILøype(r.utkast, l.id, r.id)
      }
      u = lagGafling(u, l.id, 2, 'gafling', 2)
      const iGrein: string[] = []
      for (const i of [0, 1]) {
        const ledd = u.event.courses[0]!.ledd!.find((x) => x.gafling)!.gafling!.greiner[i]!
        const r = leggTilPost(u, 'normal', { x: 25, y: i === 0 ? 5 : -5 })
        u = settInnVedInnsettingspunkt(r.utkast, l.id, { slag: 'etter', ledd }, r.id).utkast
        iGrein.push(r.id)
      }
      u = endre(u, l.id)
      const gjør = vi.fn()
      render(
        <Postpanel
          post={u.event.controls.find((c) => c.id === iGrein[grein])!}
          løype={u.event.courses[0]!}
          variant={variant}
          onVelgVariant={vi.fn()}
          onLeggIGrein={vi.fn()}
          onSettKlype={vi.fn()}
          antallLøyper={1}
          utkast={u}
          gjør={gjør}
          onLukk={vi.fn()}
        />,
      )
      const etter = () => (gjør.mock.calls[0]![0] as Løypeutkast).event
      return { iGrein, antall: (id: string) => alleVarianter(etter(), etter().courses[0]!).map((v) => v.controlIds.filter((c) => c === id).length) }
    }

    it('tilbyr ikke å ta med en post som står i en annen grein enn varianten som vises', () => {
      const { iGrein, antall } = visIGrein('B')
      expect(screen.queryByRole('button', { name: /^Ta med i/ })).toBeNull()
      expect(screen.getByText(/Posten er ikke med i Lang B/)).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Ta ut av Lang A' }))
      expect(antall(iGrein[0]!)).toEqual([0, 0])
      expect(antall(iGrein[1]!)).toEqual([0, 1])
    })

    it('sier ingenting om det når varianten som vises, har posten', () => {
      visIGrein('A')
      expect(screen.getByRole('button', { name: 'Ta ut av Lang A' })).toBeTruthy()
      expect(screen.queryByText(/Posten er ikke med i/)).toBeNull()
      cleanup()
      visIGrein(null)
      expect(screen.getByRole('button', { name: 'Ta ut av Lang A' })).toBeTruthy()
      expect(screen.queryByText(/Posten er ikke med i/)).toBeNull()
    })

    it('kjenner posten igjen også når taket på varianter har valgt bort greina', () => {
      // Bare variant A brukes, så ingen av variantene har posten i grein B.
      const { iGrein, antall } = visIGrein(null, { grein: 1, endre: (u, id) => settMaksVarianter(u, id, 1) })
      expect(screen.queryByRole('button', { name: /^Ta med i/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Ta ut av Lang' }))
      expect(antall(iGrein[1]!)).toEqual([0])
    })
  })

  it('krysset i en beskrivelsesrute tømmer bare den ruta', () => {
    const { gjør, postId } = vis()
    const kryss = screen.getAllByTitle('Ta bort')
    expect(kryss).toHaveLength(2)
    fireEvent.click(kryss[0]!)
    const ny = gjør.mock.calls[0]![0] as Løypeutkast
    expect(ny.event.controls.find((c) => c.id === postId)!.descriptions).toEqual([{ box: 'G', ref: '11.1N' }])
  })
})
