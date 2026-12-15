import { BrowserRouter } from 'react-router'
import { AuthProvider } from '../features/auth/AuthProvider'
import { BrandingProvider } from '../features/branding/BrandingProvider'
import { I18nProvider } from '../i18n/I18nProvider'
import { AppRoutes } from './AppRoutes'

export function App() {
  return (
    <BrowserRouter>
      <BrandingProvider>
        <AuthProvider>
          <I18nProvider>
            <AppRoutes />
          </I18nProvider>
        </AuthProvider>
      </BrandingProvider>
    </BrowserRouter>
  )
}
