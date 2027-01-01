import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { ConfirmationPendingPage, ConfirmationResultPage, ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from '../features/auth/AuthPages.tsx'
import RoutePlaceholder from '../pages/RoutePlaceholder.tsx'
import { routePaths } from '../shared/routePaths.ts'
import { RequireConfirmedAuth } from '../features/auth/AuthProvider.tsx'

const TasksPage = lazy(() => import('../features/tasks/TasksPage.tsx'))

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={routePaths.login} replace />} />
      <Route path={routePaths.login} element={<LoginPage />} />
      <Route path={routePaths.register} element={<RegisterPage />} />
      <Route path={routePaths.confirmationPending} element={<ConfirmationPendingPage />} />
      <Route path={routePaths.confirmationResult} element={<ConfirmationResultPage />} />
      <Route path={routePaths.recoveryRequest} element={<ForgotPasswordPage />} />
      <Route path={routePaths.newPassword} element={<ResetPasswordPage />} />
      <Route path={routePaths.tasks} element={<RequireConfirmedAuth><Suspense fallback={<main className="auth-route-state" role="status">Загружаем задачи…</main>}><TasksPage /></Suspense></RequireConfirmedAuth>} />
      <Route path="*" element={<RoutePlaceholder title="Страница не найдена" />} />
    </Routes>
  )
}
