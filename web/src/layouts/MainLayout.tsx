import { Link, Outlet, useNavigate } from 'react-router'
import { useAuth } from '../features/auth/AuthContext'
import { homePathFor, roleLabel } from '../features/auth/roles'

export function MainLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  async function handleSignOut() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to={user ? homePathFor[user.role] : '/'} className="text-lg font-semibold text-teal-800">
            CareBridge
          </Link>
          {user && (
            <div className="flex items-center gap-4">
              <span className="text-sm text-slate-600">
                {user.name} <span className="text-slate-400">· {roleLabel[user.role]}</span>
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4">
        <Outlet />
      </main>
    </div>
  )
}
