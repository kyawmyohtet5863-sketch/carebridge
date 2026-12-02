import { Link } from 'react-router'

export function HomePage() {
  return (
    <section className="mx-auto max-w-2xl py-16 text-center">
      <h1 className="text-3xl font-bold text-slate-900">CareBridge</h1>
      <p className="mt-4 text-slate-600">
        Student attendance and monthly result reporting for teachers, administrators, and parents.
      </p>
      <Link
        to="/login"
        className="mt-8 inline-block rounded-md bg-teal-700 px-5 py-2.5 font-medium text-white hover:bg-teal-800"
      >
        Sign in
      </Link>
    </section>
  )
}
