import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { SchoolCalendar } from '../types/calendar'
import { adminUser, json, mockApi, noContent, renderAt, signInAs, subAdminUser } from './helpers'

const sent = (fetchMock: ReturnType<typeof mockApi>, method: string, path: string) =>
  fetchMock.mock.calls
    .filter(([url, init]) => init?.method === method && String(url).endsWith(path))
    .map(([, init]) => JSON.parse(String(init?.body ?? 'null')))

describe('school calendar', () => {
  it('changes the weekly days off and adds and deletes a holiday', async () => {
    let calendar: SchoolCalendar = { weekly_days_off: [6, 7], closures: [] }
    const fetchMock = mockApi({
      ...signInAs(adminUser),
      'GET /calendar': () => json(200, { data: calendar }),
      'PUT /calendar/weekly-days-off': (init) => {
        calendar = { ...calendar, weekly_days_off: JSON.parse(String(init.body)).days }
        return json(200, { data: calendar })
      },
      'POST /calendar/closures': () => {
        calendar = { ...calendar, closures: [{ id: 4, name: 'Thingyan', starts_on: '2027-04-13', ends_on: '2027-04-16' }] }
        return json(201, { data: calendar })
      },
      'DELETE /calendar/closures/4': () => {
        calendar = { ...calendar, closures: [] }
        return noContent()
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderAt('/admin')

    await user.click(await screen.findByRole('link', { name: 'School calendar' }))
    const saturday = await screen.findByRole('checkbox', { name: 'Saturday' })
    expect(saturday).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Monday' })).not.toBeChecked()
    const saveDays = screen.getByRole('button', { name: 'Save days off' })
    expect(saveDays).toBeDisabled()
    await user.click(saturday)
    await user.click(saveDays)
    await waitFor(() => expect(sent(fetchMock, 'PUT', '/calendar/weekly-days-off')).toEqual([{ days: [7] }]))

    await user.type(screen.getByLabelText('Name'), 'Thingyan')
    await user.type(screen.getByLabelText('First day'), '2027-04-13')
    await user.clear(screen.getByLabelText('Last day'))
    await user.type(screen.getByLabelText('Last day'), '2027-04-16')
    await user.click(screen.getByRole('button', { name: 'Add' }))
    expect(sent(fetchMock, 'POST', '/calendar/closures')).toEqual([{ name: 'Thingyan', starts_on: '2027-04-13', ends_on: '2027-04-16' }])
    const list = (await screen.findByText('Thingyan')).closest('li')!
    expect(list).toHaveTextContent('Apr 13, 2027 – Apr 16, 2027')
    expect(screen.getByLabelText('Name')).toHaveValue('')

    await user.click(within(list).getByRole('button', { name: 'Delete Thingyan' }))
    expect(await screen.findByText('No holidays or closures yet.')).toBeInTheDocument()
  })

  it('keeps at least one school day', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /calendar': () => json(200, { data: { weekly_days_off: [2, 3, 4, 5, 6, 7], closures: [] } }) })
    const user = userEvent.setup()
    renderAt('/admin/settings/calendar')

    await user.click(await screen.findByRole('checkbox', { name: 'Monday' }))
    expect(screen.getByText('Leave at least one school day in the week.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save days off' })).toBeDisabled()
  })

  it('needs the school structure capability', async () => {
    mockApi({ ...signInAs(subAdminUser({ 'attendance.correct': [1] })) })
    renderAt('/admin')
    const nav = await screen.findByRole('navigation', { name: 'Administration' })
    expect(within(nav).queryByRole('link', { name: 'School calendar' })).not.toBeInTheDocument()
  })
})
