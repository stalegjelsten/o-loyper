import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// React Testing Library rydder ikke selv når `globals` er på.
afterEach(cleanup)
