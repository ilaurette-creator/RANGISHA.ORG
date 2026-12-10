import { Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { Permission } from '@/api/types';
import { RequireAuth, RequirePermission } from '@/auth/guards';
import { AppShell } from '@/components/layout/AppShell';
import { AuditLogPage } from '@/features/audit/AuditLogPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { NotFoundPage } from '@/features/errors/NotFoundPage';
import { FoundDocumentsPage } from '@/features/found-documents/FoundDocumentsPage';
import { NewFoundDocumentPage } from '@/features/found-documents/NewFoundDocumentPage';
import { LostDocumentsPage } from '@/features/lost-documents/LostDocumentsPage';
import { RecoveryDetailPage } from '@/features/recovery/RecoveryDetailPage';
import { RecoveryPage } from '@/features/recovery/RecoveryPage';
import { SubmissionsPage } from '@/features/submissions/SubmissionsPage';
import { UsersPage } from '@/features/users/UsersPage';
import { VerificationPage } from '@/features/verification/VerificationPage';
import { VerificationQueuePage } from '@/features/verification/VerificationQueuePage';

/** Each route declares the permission it needs. The API enforces the same rule again. */
const guarded = (permission: Permission, element: ReactNode) => <RequirePermission permission={permission}>{element}</RequirePermission>;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route index element={guarded('dashboard:view', <DashboardPage />)} />
        <Route path="lost-documents" element={guarded('lost:view', <LostDocumentsPage />)} />
        <Route path="found-documents" element={guarded('found:view', <FoundDocumentsPage />)} />
        <Route path="found-documents/new" element={guarded('found:create', <NewFoundDocumentPage />)} />
        <Route path="submissions" element={guarded('submissions:view', <SubmissionsPage />)} />
        <Route path="verification" element={guarded('found:review', <VerificationQueuePage />)} />
        <Route path="verification/:id" element={guarded('found:review', <VerificationPage />)} />
        <Route path="recovery" element={guarded('recovery:view', <RecoveryPage />)} />
        <Route path="recovery/:id" element={guarded('recovery:view', <RecoveryDetailPage />)} />
        <Route path="users" element={guarded('users:manage', <UsersPage />)} />
        <Route path="audit" element={guarded('audit:read', <AuditLogPage />)} />
        <Route path="dashboard" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
