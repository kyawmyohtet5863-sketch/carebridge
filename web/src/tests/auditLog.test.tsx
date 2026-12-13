import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AuditEntry } from '../types/audit'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const entry = (id: number, action: string, more: Partial<AuditEntry> = {}): AuditEntry => ({
  id,
  at: '2026-12-07T09:00:00+00:00',
  action,
  category: 'school',
  actor: { name: 'Demo Admin', role: 'main_admin' },
  record: null,
  old_values: null,
  new_values: null,
  ...more,
})
const page = (data: AuditEntry[], current = 1, last = 1) =>
  json(200, { data, meta: { current_page: current, last_page: last, per_page: 25, total: data.length } })

describe('change history', () => {
  it('shows who changed what, with the values before and after', async () => {
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /audit-log?category=all&page=1': () =>
        page([
          entry(2, 'subject.updated', { record: 'Visual art', old_values: { name: 'Art' }, new_values: { name: 'Visual art' } }),
          entry(1, 'access_grant.revoked', { actor: null, record: 'Demo Office', category: 'accounts' }),
        ]),
      'GET /audit-log?category=accounts&page=1': () => page([entry(1, 'access_grant.revoked', { record: 'Demo Office' })]),
    })
    const user = userEvent.setup()
    renderAt('/admin')

    await user.click(await screen.findByRole('link', { name: 'Change history' }))
    const rows = (await screen.findAllByRole('row')).slice(1)
    expect(rows[0]).toHaveTextContent('Subject · changed')
    expect(rows[0]).toHaveTextContent('Visual art')
    expect(rows[1]).toHaveTextContent('The system')
    expect(rows[1]).toHaveTextContent('Sub-admin access · removed')

    await user.click(within(rows[0]).getByText('1 field'))
    expect(within(rows[0]).getByText('Art').tagName).toBe('DEL')

    await user.selectOptions(screen.getByLabelText('Show'), 'Accounts and access')
    expect(await screen.findByText('Demo Office')).toBeInTheDocument()
    expect(fetchMock.mock.calls.map(([url]) => String(url)).some((url) => url.endsWith('category=accounts&page=1'))).toBe(true)
  })

  it('shows an unknown kind of change by its code', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /audit-log?category=all&page=1': () => page([entry(1, 'timetable.moved')]) })
    renderAt('/admin/audit')
    expect(await screen.findByText('timetable')).toBeInTheDocument()
    expect(screen.getByText(/moved/)).toBeInTheDocument()
  })

  it('shows a Sub-admin with audit.read the school setup and reports only', async () => {
    mockApi({
      ...signInAs(subAdminUser({ 'audit.read': 'school' })),
      'GET /audit-log?category=all&page=1': () => page([entry(1, 'subject.updated', { record: 'Visual art' })]),
    })
    renderAt('/admin/audit')

    expect(await screen.findByText('Visual art')).toBeInTheDocument()
    expect(screen.getByText(/shown to the Main Admin only/)).toBeInTheDocument()
    const options = within(screen.getByLabelText('Show')).getAllByRole('option').map((o) => o.textContent)
    expect(options).not.toContain('Accounts and access')
    expect(options).toHaveLength(3)
    expect(within(screen.getByRole('navigation', { name: 'Administration' })).getByRole('link', { name: 'Change history' })).toBeInTheDocument()
  })

  it('is closed to administrators without the grant', async () => {
    mockApi({ ...signInAs(subAdminUser({ 'students.manage': 'school' })) })
    renderAt('/admin/audit')
    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).queryByRole('link', { name: 'Change history' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Change history' })).not.toBeInTheDocument()
  })
})
