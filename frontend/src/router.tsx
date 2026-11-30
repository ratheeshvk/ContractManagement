import { Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequireRole } from './auth/RequireRole';
import { homeFor, REVIEWER_ROLES } from './auth/roles';
import { useAuth } from './auth/useAuth';
import { AppShell } from './layout/AppShell';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { ContractDetailPage } from './pages/ContractDetailPage';
import { ContractFormPage } from './pages/ContractFormPage';
import { ContractsPage } from './pages/ContractsPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ThemePreview } from './pages/ThemePreview';
import WireframesPage from './wireframes/WireframesPage';

function HomeRedirect() {
  const { user } = useAuth();
  return user ? <Navigate to={homeFor(user.role)} replace /> : null;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/wireframes" element={<WireframesPage />} />

      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomeRedirect />} />
          <Route path="contracts" element={<ContractsPage />} />
          <Route element={<RequireRole roles={['REQUESTER']} />}>
            <Route path="contracts/new" element={<ContractFormPage />} />
            <Route path="contracts/:id/edit" element={<ContractFormPage />} />
          </Route>
          <Route path="contracts/:id" element={<ContractDetailPage />} />
          <Route element={<RequireRole roles={REVIEWER_ROLES} />}>
            <Route path="approvals" element={<ApprovalsPage />} />
          </Route>
          <Route element={<RequireRole roles={['AUDITOR']} />}>
            <Route path="audit" element={<AuditLogPage />} />
          </Route>
          <Route path="theme" element={<ThemePreview />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
