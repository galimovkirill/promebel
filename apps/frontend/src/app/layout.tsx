import { useGetIdentity, useLogout } from '@refinedev/core';
import { Avatar, Button, Layout, Space, Tag, Typography } from 'antd';
import { Link, NavLink, Outlet } from 'react-router';
import type { User } from '../api/types';
import { ROLE_LABELS } from '../api/types';
import { canAdminister, canViewStatistics } from '../auth/permissions';
import { ProductOnboarding } from '../features/onboarding/product-onboarding';

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Промебель — главная">
      <span className="brand-mark" aria-hidden="true">
        П
      </span>
      <span>
        промебель<span className="brand-caption">УПРАВЛЕНИЕ ФАБРИКОЙ</span>
      </span>
    </Link>
  );
}

export function AppLayout() {
  const { data: user } = useGetIdentity<User>();
  const { mutate: logout, isPending } = useLogout();
  return (
    <Layout className="app-layout">
      <Layout.Header className="app-header">
        <div className="header-main">
          <Brand />
          <nav
            className="main-nav"
            aria-label="Основная навигация"
            data-onboarding="main-navigation"
          >
            <NavLink className="nav-link" to="/orders">
              Заказы
            </NavLink>
            {canViewStatistics(user?.role) && (
              <NavLink
                className="nav-link"
                to="/statistics"
                data-onboarding="statistics-link"
              >
                Статистика
              </NavLink>
            )}
            <NavLink
              className="nav-link"
              to="/clients"
              data-onboarding="clients-link"
            >
              Клиенты
            </NavLink>
            {canAdminister(user?.role) && (
              <span
                className="admin-nav-links"
                data-onboarding="admin-navigation"
              >
                <NavLink className="nav-link" to="/users">
                  Пользователи
                </NavLink>
                <NavLink className="nav-link" to="/showrooms">
                  Салоны
                </NavLink>
                <NavLink className="nav-link" to="/app-settings">
                  Настройки фабрики
                </NavLink>
              </span>
            )}
          </nav>
        </div>
        <Space className="user-menu" size="middle">
          <Avatar style={{ background: '#e1eae5', color: '#174f46' }}>
            {user?.name.slice(0, 1).toUpperCase()}
          </Avatar>
          <div className="user-details">
            <Typography.Text strong>{user?.name}</Typography.Text>
            {user && <Tag className="role-tag">{ROLE_LABELS[user.role]}</Tag>}
          </div>
          <ProductOnboarding user={user} />
          <Button
            onClick={() => logout()}
            aria-label="Выйти"
            aria-busy={isPending}
            loading={isPending}
          >
            Выйти
          </Button>
        </Space>
      </Layout.Header>
      <Layout.Content className="app-content">
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
