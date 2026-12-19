import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SchoolTimezone } from '../types/schoolTimezone'
import type { User } from '../types/user'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const guardian: User = { id: 'g-1', name: 'Demo Guardian One', email: 'g@example.test', role: 'guardian' }
const settings: SchoolTimezone = {
  timezone: 'UTC',
  options: [
    { id: 'Asia/Yangon', now: '2026-11-10T02:30:00+06:30' },
    { id: 'UTC', now: '2026-11-09T20:00:00+00:00' },
  ],
}
const school = (timezone: string) => () => json(200, { data: { default_locale: 'en', timezone } })

/** Sent at a moment, about a plain date. */
const request = {
  id: 'q-1',
  type: 'conversation',
  topic: 'other',
  details: 'A question.',
  related_on: '2026-12-01',
  status: 'submitted',
  submitted_at: '2026-12-02T10:30:00+00:00',
  student: { id: 's-1', student_number: 'S-0001', name: 'Demo Student One' },
  owner: null,
  outcome: null,
  response: null,
  resolved_at: null,
}
const familyApi = (extra: Parameters<typeof mockApi>[0]) =>
  mockApi({
    ...signInAs(guardian),
    'GET /my/children': () => json(200, { data: [] }),
    'GET /my/requests?page=1': () => json(200, { data: [request], meta: { current_page: 1, last_page: 1, per_page: 25, total: 1 } }),
    ...extra,
  })

afterEach(() => vi.useRealTimers())

describe("dates in the school's timezone", () => {
  // The furthest timezones each way, so one of them fails on any device clock.
  it.each([
    ['Pacific/Kiritimati', '12/3/2026'],
    ['Pacific/Pago_Pago', '12/1/2026'],
  ])('shows a moment as the clock in %s had it, and a plain date unchanged', async (timezone, sent) => {
    familyApi({ 'GET /school': school(timezone) })
    renderAt('/parent/requests')

    expect(await screen.findByText(new RegExp(`Sent on ${sent}`, 'i'))).toHaveTextContent('12/1/2026')
  })

  it("keeps the last known timezone when the school's settings cannot be read", async () => {
    localStorage.setItem('carebridge.timezone', 'Pacific/Kiritimati')
    familyApi({ 'GET /school': () => Promise.reject(new TypeError('offline')) })
    renderAt('/parent/requests')

    expect(await screen.findByText(/Sent on 12\/3\/2026/i)).toBeInTheDocument()
  })

  it('ignores a timezone this browser does not know', async () => {
    familyApi({ 'GET /school': school('Mars/Olympus') })
    renderAt('/parent/requests')

    expect(await screen.findByText(/Sent on 12\/[123]\/2026/i)).toBeInTheDocument()
    expect(localStorage.getItem('carebridge.timezone')).toBeNull()
  })
})

describe('the school time zone page', () => {
  it('shows what a change would do, then saves it', async () => {
    let current = settings
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /school': () => school(current.timezone)(),
      'GET /school/timezone': () => json(200, { data: current }),
      'PUT /school/timezone': (init) => {
        current = { ...settings, ...JSON.parse(init!.body as string) }
        return json(200, { data: current })
      },
    })
    renderAt('/admin/settings/timezone')
    const user = userEvent.setup()

    expect(await screen.findByText(/At the school it is now Monday, November 9.*8:00/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(screen.queryByRole('note')).toBeNull()

    await user.selectOptions(screen.getByLabelText('Time zone'), 'Asia/Yangon (UTC+06:30)')
    const note = screen.getByRole('note')
    expect(note).toHaveTextContent(/it will be Tuesday, November 10.*2:30/)
    expect(note).toHaveTextContent('That is a different day')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved.')).toBeInTheDocument()
    expect(screen.queryByRole('note')).toBeNull()
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(JSON.parse(put![1]!.body as string)).toEqual({ timezone: 'Asia/Yangon' })
    // Every page uses it straight away.
    expect(localStorage.getItem('carebridge.timezone')).toBe('Asia/Yangon')
  })

  it('is for the Main Admin only', async () => {
    mockApi(signInAs(subAdminUser({ 'settings.academic': 'school', 'settings.language': 'school' })))
    renderAt('/admin/settings/timezone')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
    expect(screen.queryByRole('link', { name: 'Time zone' })).toBeNull()
  })
})
