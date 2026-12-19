import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { DataTable } from '../../components/DataTable'
import { ErrorBanner, PrimaryButton, SelectField, TextField } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { StatusBadge } from '../../components/StatusBadge'
import { useApiAction } from '../../hooks/useApiAction'
import { useCollection } from '../../hooks/useCollection'
import { useI18n } from '../../i18n/I18nContext'
import type { Section } from '../../types/academic'
import type { Student } from '../../types/people'
import { useAccess } from '../auth/useAccess'
import { sectionLabel } from '../academic-structure/sectionLabel'

const emptyForm = { student_number: '', name: '', date_of_birth: '', section_id: '' }

export function StudentsPage() {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const params = new URLSearchParams({ page: String(page) })
  if (query) params.set('q', query)

  const students = useCollection<Student>(`/students?${params}`)
  const sections = useCollection<Section>('/sections')
  const access = useAccess()
  const allowedSections = access.sectionsFor(sections.items, 'students.manage')
  const save = useApiAction()
  const [form, setForm] = useState(emptyForm)
  const [added, setAdded] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setAdded(null)
    const body = {
      student_number: form.student_number,
      name: form.name,
      date_of_birth: form.date_of_birth || null,
      section_id: form.section_id ? Number(form.section_id) : null,
    }
    if (await save.run('POST', '/students', body)) {
      setAdded(form.name)
      // The section stays: a class is usually added one student after another.
      setForm({ ...emptyForm, section_id: form.section_id })
      await students.reload()
    }
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold text-neutral-900">{t('nav.students')}</h1>

      <form onSubmit={handleSubmit} className="grid gap-4 rounded-lg border border-neutral-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto]">
        <TextField
          label={t('common.studentNumber')}
          placeholder="S-0100"
          required
          value={form.student_number}
          onChange={(e) => setForm({ ...form, student_number: e.target.value })}
          errors={save.fieldErrors.student_number}
        />
        <TextField
          label={t('common.name')}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          errors={save.fieldErrors.name}
        />
        <TextField
          label={t('common.dateOfBirth')}
          type="date"
          value={form.date_of_birth}
          onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
          errors={save.fieldErrors.date_of_birth}
        />
        <SelectField
          label={t('common.section')}
          value={form.section_id}
          onChange={(e) => setForm({ ...form, section_id: e.target.value })}
          errors={save.fieldErrors.section_id}
        >
          {/* Only a school-wide grant may add a student without a section. */}
          {access.can('students.manage') && <option value="">{t('common.notEnrolled')}</option>}
          {!access.can('students.manage') && <option value="">{t('common.select')}</option>}
          {allowedSections.map((s) => (
            <option key={s.id} value={s.id}>
              {sectionLabel(s)}
            </option>
          ))}
        </SelectField>
        <div className="flex items-end whitespace-nowrap">
          <PrimaryButton type="submit" disabled={save.submitting}>
            {t('students.add')}
          </PrimaryButton>
        </div>
        <div className="col-span-full">
          <ErrorBanner message={save.error} />
          {added && (
            <p role="status" className="text-sm text-primary-800">
              {t('students.added', { name: added })}
            </p>
          )}
        </div>
      </form>

      <SearchInput
        label={t('students.search')}
        onSearch={(term) => {
          setQuery(term)
          setPage(1)
        }}
      />
      <ErrorBanner message={students.error} />
      <DataTable
        rows={students.items}
        loading={students.loading}
        rowKey={(s) => s.id}
        emptyMessage={query ? t('students.noMatch') : t('students.empty')}
        columns={[
          { header: t('students.number'), cell: (s) => <span className="font-mono">{s.student_number}</span> },
          {
            header: t('common.name'),
            cell: (s) => (
              <Link to={`/admin/students/${s.id}`} className="font-medium text-primary-800 hover:underline">
                {s.name}
              </Link>
            ),
          },
          { header: t('common.section'), cell: (s) => (s.section ? sectionLabel(s.section) : '—') },
          { header: t('common.status'), cell: (s) => <StatusBadge active={s.is_active} /> },
        ]}
      />
      <Pagination meta={students.meta} onPageChange={setPage} />
    </section>
  )
}
