import type { RouteObject } from 'react-router-dom';
import { SiteLayout } from '@/components/layout/SiteLayout';
import { RequireAuth } from '@/auth/RequireAuth';
import { HomePage } from '@/features/home/HomePage';
import { SignInPage } from '@/features/auth/SignInPage';
import { ReportLostPage } from '@/features/lost/ReportLostPage';
import { ReportFoundPage } from '@/features/found/ReportFoundPage';
import { MyRangishaPage } from '@/features/account/MyRangishaPage';
import { CollectionPointsPage } from '@/features/points/CollectionPointsPage';
import { PrivacyPage } from '@/features/privacy/PrivacyPage';
import { NotFoundPage } from '@/features/errors/NotFoundPage';

export const routes: RouteObject[] = [{
  element: <SiteLayout />,
  children: [
    { path: '/', element: <HomePage /> },
    { path: '/sign-in', element: <SignInPage /> },
    { path: '/report-lost', element: <RequireAuth><ReportLostPage /></RequireAuth> },
    { path: '/report-found', element: <RequireAuth><ReportFoundPage /></RequireAuth> },
    { path: '/my', element: <RequireAuth><MyRangishaPage /></RequireAuth> },
    { path: '/collection-points', element: <CollectionPointsPage /> },
    { path: '/privacy', element: <PrivacyPage /> },
    { path: '*', element: <NotFoundPage /> },
  ],
}];
