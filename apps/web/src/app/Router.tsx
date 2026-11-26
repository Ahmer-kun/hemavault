import { Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AppShell } from './AppShell';
import { ForbiddenPage, NotFoundPage } from './pages/ForbiddenPage';
import { SystemStatusPage } from './pages/SystemStatusPage';
import { RequireAuth, RequirePermission } from '../features/auth/guards';
import { useAuth } from '../features/auth/useAuth';
import { SignInPage } from '../features/auth/SignInPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { RequestsPage } from '../features/requests/RequestsPage';
import { NewRequestPage } from '../features/requests/NewRequestPage';
import { RequestDetailPage } from '../features/requests/RequestDetailPage';
import { InventoryPage } from '../features/inventory/InventoryPage';
import { InventoryUnitPage } from '../features/inventory/InventoryUnitPage';
import { DonationsPage } from '../features/donations/DonationsPage';
import { ScheduleDonationPage } from '../features/donations/ScheduleDonationPage';
import { DonationDetailPage } from '../features/donations/DonationDetailPage';
import { DonorsPage } from '../features/donors/DonorsPage';
import { DonorDetailPage } from '../features/donors/DonorDetailPage';
import { MyDonorPage } from '../features/donors/MyDonorPage';
import { TransfersPage } from '../features/transfers/TransfersPage';
import { NewTransferPage } from '../features/transfers/NewTransferPage';
import { TransferDetailPage } from '../features/transfers/TransferDetailPage';
import { CampaignsPage } from '../features/campaigns/CampaignsPage';
import { CampaignDetailPage } from '../features/campaigns/CampaignDetailPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { NotificationPreferencesPage } from '../features/notifications/NotificationPreferencesPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { OrganizationsPage } from '../features/admin/OrganizationsPage';
import { FacilitiesPage } from '../features/admin/FacilitiesPage';
import { FacilityDetailPage } from '../features/admin/FacilityDetailPage';
import { UsersPage } from '../features/admin/UsersPage';
import { ProfilePage } from '../features/profile/ProfilePage';

/** Sends already-authenticated users away from public auth screens. */
function PublicOnly({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  if (status === 'authenticated') return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/sign-in"
        element={
          <PublicOnly>
            <SignInPage />
          </PublicOnly>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnly>
            <RegisterPage />
          </PublicOnly>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <PublicOnly>
            <ForgotPasswordPage />
          </PublicOnly>
        }
      />
      <Route
        path="/reset-password"
        element={
          <PublicOnly>
            <ResetPasswordPage />
          </PublicOnly>
        }
      />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/system" element={<SystemStatusPage />} />
        <Route path="/403" element={<ForbiddenPage />} />

        <Route
          path="/requests"
          element={
            <RequirePermission anyOf={['request.read', 'request.self.create']}>
              <RequestsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/requests/new"
          element={
            <RequirePermission anyOf={['request.self.create']}>
              <NewRequestPage />
            </RequirePermission>
          }
        />
        <Route
          path="/requests/:requestId"
          element={
            <RequirePermission anyOf={['request.read']}>
              <RequestDetailPage />
            </RequirePermission>
          }
        />

        <Route
          path="/inventory"
          element={
            <RequirePermission anyOf={['inventory.read']}>
              <InventoryPage />
            </RequirePermission>
          }
        />
        <Route
          path="/inventory/:unitId"
          element={
            <RequirePermission anyOf={['inventory.read']}>
              <InventoryUnitPage />
            </RequirePermission>
          }
        />

        <Route
          path="/donations"
          element={
            <RequirePermission anyOf={['donation.read']}>
              <DonationsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/donations/new"
          element={
            <RequirePermission anyOf={['donation.create']}>
              <ScheduleDonationPage />
            </RequirePermission>
          }
        />
        <Route
          path="/donations/:donationId"
          element={
            <RequirePermission anyOf={['donation.read']}>
              <DonationDetailPage />
            </RequirePermission>
          }
        />

        <Route
          path="/donors"
          element={
            <RequirePermission anyOf={['donor.search', 'donor.read']}>
              <DonorsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/donors/:donorId"
          element={
            <RequirePermission anyOf={['donor.read', 'donor.search']}>
              <DonorDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="/my-donations"
          element={
            <RequirePermission anyOf={['donor.self.read']}>
              <MyDonorPage />
            </RequirePermission>
          }
        />

        <Route
          path="/transfers"
          element={
            <RequirePermission anyOf={['transfer.read']}>
              <TransfersPage />
            </RequirePermission>
          }
        />
        <Route
          path="/transfers/new"
          element={
            <RequirePermission anyOf={['transfer.create']}>
              <NewTransferPage />
            </RequirePermission>
          }
        />
        <Route
          path="/transfers/:transferId"
          element={
            <RequirePermission anyOf={['transfer.read']}>
              <TransferDetailPage />
            </RequirePermission>
          }
        />

        {/* Published campaigns are readable by any authenticated actor; the
            pages gate management controls by permission, and the API remains
            the final authority. */}
        <Route path="/campaigns" element={<CampaignsPage />} />
        <Route path="/campaigns/:campaignId" element={<CampaignDetailPage />} />

        <Route
          path="/notifications"
          element={
            <RequirePermission anyOf={['notification.read']}>
              <NotificationsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/notifications/preferences"
          element={
            <RequirePermission anyOf={['notification.read']}>
              <NotificationPreferencesPage />
            </RequirePermission>
          }
        />

        <Route
          path="/reports"
          element={
            <RequirePermission anyOf={['report.read']}>
              <ReportsPage />
            </RequirePermission>
          }
        />

        <Route
          path="/admin/organizations"
          element={
            <RequirePermission anyOf={['organization.read']}>
              <OrganizationsPage />
            </RequirePermission>
          }
        />
        <Route
          path="/admin/facilities"
          element={
            <RequirePermission anyOf={['facility.read']}>
              <FacilitiesPage />
            </RequirePermission>
          }
        />
        <Route
          path="/admin/facilities/:facilityId"
          element={
            <RequirePermission anyOf={['facility.read']}>
              <FacilityDetailPage />
            </RequirePermission>
          }
        />
        <Route
          path="/admin/users"
          element={
            <RequirePermission anyOf={['user.read']}>
              <UsersPage />
            </RequirePermission>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
