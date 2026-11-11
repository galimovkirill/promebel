import { Refine, useGetIdentity, useIsAuthenticated } from '@refinedev/core';
import { useNotificationProvider } from '@refinedev/antd';
import routerProvider from '@refinedev/react-router';
import { App as AntApp, ConfigProvider, Spin } from 'antd';
import ruRU from 'antd/es/locale/ru_RU';
import 'dayjs/locale/ru';
import dayjs from 'dayjs';
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Route,
  Routes,
} from 'react-router';
import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../api/types';
import { dataProvider } from '../api/data-provider';
import { accessControlProvider, authProvider } from '../auth/providers';
import { AppLayout } from './layout';
import { queryClient } from '../api/query-client';
import { canAdminister, canViewMyStatistics } from '../auth/permissions';

dayjs.locale('ru');

const LoginPage = lazy(() =>
  import('../features/login/login-page').then((module) => ({
    default: module.LoginPage,
  })),
);
const UsersPage = lazy(() =>
  import('../features/users/users-page').then((module) => ({
    default: module.UsersPage,
  })),
);
const OrdersPage = lazy(() =>
  import('../features/orders/orders-page').then((module) => ({
    default: module.OrdersPage,
  })),
);
const ClientsPage = lazy(() =>
  import('../features/clients/clients-page').then((module) => ({
    default: module.ClientsPage,
  })),
);
const MattressesPage = lazy(() =>
  import('../features/mattresses/mattresses-page').then((module) => ({
    default: module.MattressesPage,
  })),
);
const ContractTemplatesPage = lazy(() =>
  import('../features/contract-templates/contract-templates-page').then(
    (module) => ({ default: module.ContractTemplatesPage }),
  ),
);
const SettingsPage = lazy(() =>
  import('../features/settings/settings-page').then((module) => ({
    default: module.SettingsPage,
  })),
);
const ShowroomsPage = lazy(() =>
  import('../features/showrooms/showrooms-page').then((module) => ({
    default: module.ShowroomsPage,
  })),
);
const BlacklistPage = lazy(() =>
  import('../features/blacklist/blacklist-page').then((module) => ({
    default: module.BlacklistPage,
  })),
);
const MyStatisticsPage = lazy(() =>
  import('../features/statistics/my-statistics-page').then((module) => ({
    default: module.MyStatisticsPage,
  })),
);
const AnalyticsPage = lazy(() =>
  import('../features/analytics/analytics-page').then((module) => ({
    default: module.AnalyticsPage,
  })),
);

function Loading() {
  return (
    <div className="page-loading">
      <Spin size="large" aria-label="Загрузка" />
    </div>
  );
}

function HomeRedirect() {
  return <Navigate to="/orders" replace />;
}

function LoginRoute() {
  const { data, isLoading } = useIsAuthenticated();
  if (isLoading) return <Loading />;
  // Background checks after a failed login must keep the form and error visible.
  return data?.authenticated ? <HomeRedirect /> : <LoginPage />;
}

function ProtectedRoute() {
  const { data, isLoading } = useIsAuthenticated({
    queryOptions: {
      staleTime: 30_000,
      refetchOnWindowFocus: 'always',
    },
  });
  // Keep the mounted page and its drafts during background session checks.
  if (isLoading) return <Loading />;
  return data?.authenticated ? <AppLayout /> : <Navigate to="/login" replace />;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useGetIdentity<User>();
  if (isLoading || !user) return <Loading />;
  return canAdminister(user.role) ? (
    children
  ) : (
    <Navigate to="/orders" replace />
  );
}

function DesignerOnly({ children }: { children: ReactNode }) {
  const { data: user, isLoading } = useGetIdentity<User>();
  if (isLoading || !user) return <Loading />;
  return canViewMyStatistics(user.role) ? (
    children
  ) : (
    <Navigate to="/orders" replace />
  );
}

function RefineApp() {
  const notifications = useNotificationProvider();
  return (
    <Refine
      routerProvider={routerProvider}
      authProvider={authProvider}
      accessControlProvider={accessControlProvider}
      dataProvider={dataProvider}
      notificationProvider={notifications}
      resources={[
        { name: 'analytics', list: '/analytics', meta: { label: 'Аналитика' } },
        { name: 'orders', list: '/orders', meta: { label: 'Заказы' } },
        { name: 'customers', list: '/clients', meta: { label: 'Клиенты' } },
        {
          name: 'blacklist',
          list: '/blacklist',
          meta: { label: 'Чёрный список' },
        },
        {
          name: 'users',
          list: '/users',
          meta: { label: 'Сотрудники' },
        },
        {
          name: 'factory-settings',
          list: '/app-settings',
          meta: { label: 'Настройки фабрики' },
        },
        {
          name: 'contract-templates',
          list: '/contract-templates',
          meta: { label: 'Шаблоны договоров' },
        },
        { name: 'mattresses', list: '/mattresses', meta: { label: 'Матрасы' } },
        { name: 'showrooms', list: '/showrooms', meta: { label: 'Салоны' } },
        {
          name: 'my-statistics',
          list: '/my-statistics',
          meta: { label: 'Моя статистика' },
        },
      ]}
      options={{
        syncWithLocation: true,
        disableTelemetry: true,
        disableRouteChangeHandler: true,
        reactQuery: { clientConfig: queryClient },
      }}
    >
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route element={<ProtectedRoute />}>
            <Route index element={<HomeRedirect />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route
              path="/analytics"
              element={
                <AdminOnly>
                  <AnalyticsPage />
                </AdminOnly>
              }
            />
            <Route path="/clients" element={<ClientsPage />} />
            <Route
              path="/my-statistics"
              element={
                <DesignerOnly>
                  <MyStatisticsPage />
                </DesignerOnly>
              }
            />
            <Route path="/blacklist" element={<BlacklistPage />} />
            <Route
              path="/users"
              element={
                <AdminOnly>
                  <UsersPage />
                </AdminOnly>
              }
            />
            <Route
              path="/contract-templates"
              element={
                <AdminOnly>
                  <ContractTemplatesPage />
                </AdminOnly>
              }
            />
            <Route path="/showrooms" element={<ShowroomsPage />} />
            <Route
              path="/app-settings"
              element={
                <AdminOnly>
                  <SettingsPage />
                </AdminOnly>
              }
            />
            <Route
              path="/mattresses"
              element={
                <AdminOnly>
                  <MattressesPage />
                </AdminOnly>
              }
            />
            <Route
              path="/app-settings/mattresses"
              element={<Navigate to="/mattresses" replace />}
            />
            <Route path="*" element={<HomeRedirect />} />
          </Route>
        </Routes>
      </Suspense>
    </Refine>
  );
}

function AppProviders() {
  return (
    <ConfigProvider
      locale={ruRU}
      theme={{
        components: {
          Select: {
            optionSelectedColor: '#fff',
          },
          Alert: {
            colorInfoBg: '#174f46',
            colorSuccessBg: '#236636',
            colorWarningBg: '#805400',
            colorErrorBg: '#a52727',

            colorText: '#fff',
            colorTextHeading: '#fff',
            colorInfo: '#fff',
            colorSuccess: '#fff',
            colorWarning: '#fff',
            colorError: '#fff',
          },
        },
        token: {
          colorPrimary: '#174f46',
          colorInfo: '#174f46',
          borderRadius: 8,
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
          colorText: '#25332f',
        },
      }}
    >
      <AntApp>
        <RefineApp />
      </AntApp>
    </ConfigProvider>
  );
}

const router = createBrowserRouter([{ path: '*', element: <AppProviders /> }]);

export function App() {
  return <RouterProvider router={router} />;
}
