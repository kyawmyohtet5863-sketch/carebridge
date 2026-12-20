import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PortfolioPolicy } from '../types/portfolioPolicy'
import { adminUser, json, mockApi, renderAt, signInAs, subAdminUser } from './helpers'

const initial: PortfolioPolicy = { guardians: true, teachers: true, preselect: 'none', changes: [] }

describe('portfolio sharing rule', () => {
  it('changes whom authors may share with, with a reason, and lists the change', async () => {
    let policy = initial
    const bodies: unknown[] = []
    mockApi({
      ...signInAs(adminUser),
      'GET /portfolio-policy': () => json(200, { data: policy }),
      'PUT /portfolio-policy': (init) => {
        const body = JSON.parse(String(init.body))
        bodies.push(body)
        policy = {
          guardians: body.share_with_guardians,
          teachers: body.share_with_teachers,
          preselect: body.preselect,
          changes: [
            { id: 2, guardians: body.share_with_guardians, teachers: body.share_with_teachers, preselect: body.preselect, reason: body.reason, changed_by: 'Demo Administrator', changed_at: '2026-12-13T09:00:00+00:00' },
          ],
        }
        return json(200, { data: policy })
      },
    })
    renderAt('/admin/settings/portfolio')
    const user = userEvent.setup()

    expect(await screen.findByText('Authors may share with the student’s family and teachers.')).toBeInTheDocument()
    expect(screen.getByText('The rule has never been changed.')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Ticked in advance'), 'The family')
    await user.click(screen.getByRole('checkbox', { name: 'The student’s teachers' }))
    await user.type(screen.getByLabelText('Reason'), 'Families first this term.')
    await user.click(screen.getByRole('button', { name: 'Save the rule' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Saved.')
    expect(bodies).toEqual([{ share_with_guardians: true, share_with_teachers: false, preselect: 'family', reason: 'Families first this term.' }])
    expect(screen.getAllByText(/Authors may share with the student’s family only./)).toHaveLength(2)
    expect(screen.getByText('Families first this term.')).toBeInTheDocument()
  })

  it('explains pausing, and stops ticking the family when the family cannot be chosen', async () => {
    mockApi({ ...signInAs(adminUser), 'GET /portfolio-policy': () => json(200, { data: { ...initial, preselect: 'family' } }) })
    renderAt('/admin/settings/portfolio')
    const user = userEvent.setup()

    await user.click(await screen.findByRole('checkbox', { name: 'The student’s verified family' }))
    expect(screen.getByLabelText('Ticked in advance')).toHaveValue('none')
    expect(screen.queryByRole('option', { name: 'The family' })).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'The student’s teachers' }))
    expect(screen.getByRole('note')).toHaveTextContent('sharing is paused')
    expect(screen.queryByLabelText('Ticked in advance')).toBeNull()
  })

  it('is for the Main Admin only', async () => {
    mockApi(signInAs(subAdminUser({ 'support.manage': 'school' })))
    renderAt('/admin/settings/portfolio')

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have access to this page.')
    expect(screen.queryByRole('link', { name: 'Portfolio sharing' })).toBeNull()
  })
})
