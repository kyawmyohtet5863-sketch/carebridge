import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// findBy/waitFor wait 1 second by default. With every test file running in
// parallel, the first render in a file can take longer than that on a busy
// machine, which made tests fail at random. A page that never appears still fails.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
