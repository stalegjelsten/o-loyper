import { defineConfig, mergeConfig } from 'vitest/config'
import grunn from '../../vitest.config'

/** Kjører bare prototypen her, med appens eget oppsett (aliaser, jsdom). */
export default mergeConfig(
  grunn,
  defineConfig({
    test: {
      include: ['verktoy/garmin-kart/**/*.fil.test.ts'],
      coverage: { enabled: false },
    },
  }),
  false,
)
