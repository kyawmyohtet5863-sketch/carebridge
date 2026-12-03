import { useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, SelectField } from '../../components/Form'
import { useCollection } from '../../hooks/useCollection'
import type { LinkRequest } from '../../types/links'
import { formatDate } from '../access/scopeLabel'
import { sectionLabel } from '../academic-structure/sectionLabel'

/**
 * /admin/link-requests: families asking to see a child, oldest first. Each
 * verifier only sees requests for students in their sections; requests that
 * match no student need a school-wide verifier.
 */
export function LinkRequestsPage() {
  const [status, setStatus] = useState('pending')
  const requests = useCollection<LinkRequest>(`/link-requests?status=${status}&per_page=100`)

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Guardian link requests</h1>
        <p className="mt-1 max-w-2xl text-slate-600">
          A family only sees a child after you confirm the relationship. Knowing the child&apos;s name or student number is
          not proof.
        </p>
      </div>

      <div className="max-w-xs">
        <SelectField label="Show" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="pending">Waiting for a decision</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="withdrawn">Withdrawn by the family</option>
          <option value="all">All</option>
        </SelectField>
      </div>

      <ErrorBanner message={requests.error} />
      {requests.loading ? (
        <p role="status" className="text-slate-600">
          Loading…
        </p>
      ) : (
        <DataTable
          rows={requests.items}
          rowKey={(r) => r.id}
          emptyMessage={status === 'pending' ? 'No requests are waiting.' : 'No requests.'}
          columns={[
            { header: 'Sent', cell: (r) => formatDate(r.submitted_at) },
            { header: 'Family member', cell: (r) => `${r.guardian.name} (${r.claim.relationship})` },
            {
              header: 'Asks for',
              cell: (r) => (
                <>
                  {r.claim.student_name} <span className="font-mono text-sm text-slate-600">{r.claim.student_number}</span>
                </>
              ),
            },
            {
              header: 'School record',
              cell: (r) =>
                r.student ? (
                  `${r.student.name}${r.student.section ? `, ${sectionLabel(r.student.section)}` : ''}`
                ) : (
                  <span className="text-amber-800">No student with this number</span>
                ),
            },
            {
              header: 'Action',
              cell: (r) => (
                <Link
                  to={`/admin/link-requests/${r.id}`}
                  aria-label={`Review request from ${r.guardian.name} for ${r.claim.student_name}`}
                  className="text-sm font-medium text-teal-700 hover:underline"
                >
                  {r.status === 'pending' ? 'Review' : 'View'}
                </Link>
              ),
            },
          ]}
        />
      )}
    </section>
  )
}
