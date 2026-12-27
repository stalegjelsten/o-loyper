import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { EventData } from '../lib/types'
import { RapportDialog } from './RapportDialog'

const event = {
  title: 'Testløp',
  mapFile: 'kart.ocd',
  mapFiles: ['kart.ocd'],
  mapScale: 10000,
  controls: [],
  courses: [],
} as unknown as EventData

describe('RapportDialog', () => {
  it('lukkes med Escape og med et trykk utenfor', async () => {
    const onLukk = vi.fn()
    render(<RapportDialog tittel="Testløp" event={event} onHoppTil={vi.fn()} onLukk={onLukk} />)
    await userEvent.keyboard('{Escape}')
    expect(onLukk).toHaveBeenCalledOnce()
    await userEvent.click(document.querySelector('.overlegg')!)
    expect(onLukk).toHaveBeenCalledTimes(2)
  })

  // Den valgte filterknappen ble hvit på gjennomsiktig bunn, fordi fargen i
  // stilen viste til en variabel som ikke fantes.
  it('har en farge som finnes, på den valgte filterknappen', () => {
    const stil = readFileSync('src/styles.css', 'utf8')
    const regel = /\.rapport-filtre button\[aria-pressed='true'\] \{([^}]*)\}/.exec(stil)![1]!
    const variabler = [...regel.matchAll(/var\((--[\wæøå-]+)\)/g)].map((m) => m[1]!)
    expect(variabler.length).toBeGreaterThan(0)
    for (const v of variabler) expect(stil).toContain(`${v}:`)
  })
})
