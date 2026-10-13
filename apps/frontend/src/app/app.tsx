import { Refine, useGetIdentity, useIsAuthenticated } from '@refinedev/core';
import { useNotificationProvider } from '@refinedev/antd';
import routerProvider from '@refinedev/react-router';
import { App as AntApp, ConfigProvider, Spin } from 'antd';
import ruRU from 'antd/es/locale/ru_RU';
import 'dayjs/locale/ru';
import dayjs from 'dayjs';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import type { User } from '../api/types';
import { dataProvider } from '../api/data-provider';
import { accessControlProvider, authProvider } from '../auth/providers';
import { AppLayout } from './layout';
import { queryClient } from '../api/query-client';
import { canAdminister } from '../auth/permissions';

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
const SettingsPage = lazy(() =>
  import('../features/settings/settings-page').then((module) => ({
    default: module.SettingsPage,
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
  const { data: user, isLoading } = useGetIdentity<User>();
  if (isLoading || !user) return <Loading />;
  return (
    <Navigate
      to={canAdminister(user.role) ? '/admin/users' : '/workspace'}
      replace
    />
  );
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
    <Navigate to="/workspace" replace />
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
        { name: 'orders', list: '/orders', meta: { label: 'Заказы' } },
        { name: 'customers', list: '/clients', meta: { label: 'Клиенты' } },
        {
          name: 'users',
          list: '/admin/users',
          meta: { label: 'Пользователи' },
        },
        {
          name: 'factory-settings',
          list: '/admin/settings',
          meta: { label: 'Настройки фабрики' },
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
            <Route path="/clients" element={<ClientsPage />} />
            <Route
              path="/admin/users"
              element={
                <AdminOnly>
                  <UsersPage />
                </AdminOnly>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <AdminOnly>
                  <SettingsPage />
                </AdminOnly>
              }
            />
            <Route
              path="/workspace"
              element={
                <div
                  className="designer-workspace"
                  aria-label="Рабочая область сотрудника"
                />
              }
            />
            <Route path="*" element={<HomeRedirect />} />
          </Route>
        </Routes>
      </Suspense>
    </Refine>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ConfigProvider
        locale={ruRU}
        theme={{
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
    </BrowserRouter>
  );
}
