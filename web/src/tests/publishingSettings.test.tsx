import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PublicationPolicy } from '../types/publicationPolicy'
import type { User } from '../types/user'
import { json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const admin: User = { id: 'a-1', name: 'Demo Admin', email: 'admin@example.test', role: 'main_admin' }
const standard: PublicationPolicy = { allows_own_reports: false, changes: [] }

describe('publishing rule', () => {
  it('shows the rule and allows own reports with a reason', async () => {
    let current = standard
    const bodies: unknown[] = []
    mockApi({
      ...signInAs(admin),
      'GET /publication-policy': () => json(200, { data: current }),
      'PUT /publication-policy': (init) => {
        bodies.push(JSON.parse(init!.body as string))
        current = {
          allows_own_reports: true,
          changes: [
            { id: 2, allows_own_reports: true, reason: 'One administrator', changed_by: 'Demo Admin', changed_at: '2026-12-11T09:00:00+00:00' },
          ],
        }
        return json(200, { data: current })
      },
    })
    renderAt('/admin/settings/publishing')
    const user = userEvent.setup()

    expect(await screen.findByText('People cannot publish reports they prepared themselves.')).toBeInTheDocument()
    expect(screen.getByText('The rule has never been changed.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Reason'), 'One administrator')
    await user.click(screen.getByRole('button', { name: 'Allow it' }))

    expect(await screen.findByText(/No second person has to check them/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Require a second person' })).toBeInTheDocument()
    expect(screen.getByText('Own reports allowed')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Saved')
    expect(screen.getByLabelText('Reason')).toHaveValue('')
    expect(bodies).toEqual([{ allows_own_reports: true, reason: 'One administrator' }])
  })

  it('shows what is missing and keeps the rule', async () => {
    mockApi({
      ...signInAs(admin),
      'GET /publication-policy': () => json(200, { data: standard }),
      'PUT /publication-policy': () =>
        json(422, { message: 'x', code: 'validation_failed', errors: { reason: ['The reason field is required.'] }, error_codes: { reason: ['required'] } }),
    })
    renderAt('/admin/settings/publishing')

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Allow it' }))
    expect(await screen.findByLabelText('Reason')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('People cannot publish reports they prepared themselves.')).toBeInTheDocument()
  })

  it('is for the Main Admin only', async () => {
    // Publishing every report in the school does not include changing the rule.
    const fetchMock = mockApi(signInAs(subAdminUser({ 'reports.publish': 'school' })))
    renderAt('/admin/settings/publishing')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
    expect(screen.queryByRole('link', { name: 'Publishing rule' })).toBeNull()
    expect(fetchMock.mock.calls.some(([url]) => url.includes('publication-policy'))).toBe(false)
  })
})
