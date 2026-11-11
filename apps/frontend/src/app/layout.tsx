import { useGetIdentity, useLogout } from '@refinedev/core';
import { Avatar, Button, Layout, Popover, Tag, Typography } from 'antd';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import type { User } from '../api/types';
import { ROLE_LABELS } from '../api/types';
import { canAdminister, canViewMyStatistics } from '../auth/permissions';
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

const userShortName = (user: User) => {
  const initials = [user.firstName, user.middleName]
    .filter((name): name is string => Boolean(name?.trim()))
    .map((name) => `${name.trim().slice(0, 1).toLocaleUpperCase('ru-RU')}.`)
    .join('');

  return `${user.lastName.trim()} ${initials}`.trim() || user.name;
};

export function AppLayout() {
  const { data: user } = useGetIdentity<User>();
  const { mutate: logout, isPending } = useLogout();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const shortName = user ? userShortName(user) : '';
  const adminSectionActive = [
    '/analytics',
    '/users',
    '/app-settings',
    '/contract-templates',
    '/mattresses',
  ].some(
    (path) =>
      location.pathname === path || location.pathname.startsWith(`${path}/`),
  );

  const logoutUser = () => {
    setUserMenuOpen(false);
    logout();
  };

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
            <NavLink
              className="nav-link"
              to="/clients"
              data-onboarding="clients-link"
            >
              Клиенты
            </NavLink>
            <NavLink className="nav-link" to="/showrooms">
              Салоны
            </NavLink>
            <NavLink className="nav-link" to="/blacklist">
              Чёрный список
            </NavLink>
            {canViewMyStatistics(user?.role) && (
              <NavLink className="nav-link" to="/my-statistics">
                Моя статистика
              </NavLink>
            )}
            {canAdminister(user?.role) && (
              <Popover
                content={
                  <nav
                    className="admin-menu-popover"
                    aria-label="Разделы управления"
                  >
                    <NavLink
                      className="admin-menu-link"
                      to="/analytics"
                      onClick={() => setAdminMenuOpen(false)}
                    >
                      Аналитика
                    </NavLink>
                    <NavLink
                      className="admin-menu-link"
                      to="/users"
                      onClick={() => setAdminMenuOpen(false)}
                    >
                      Сотрудники
                    </NavLink>
                    <NavLink
                      className="admin-menu-link"
                      to="/app-settings"
                      onClick={() => setAdminMenuOpen(false)}
                    >
                      Настройки фабрики
                    </NavLink>
                    <NavLink
                      className="admin-menu-link"
                      to="/contract-templates"
                      onClick={() => setAdminMenuOpen(false)}
                    >
                      Шаблоны договоров
                    </NavLink>
                    <NavLink
                      className="admin-menu-link"
                      to="/mattresses"
                      onClick={() => setAdminMenuOpen(false)}
                    >
                      Матрасы
                    </NavLink>
                  </nav>
                }
                trigger="click"
                placement="bottomLeft"
                open={adminMenuOpen}
                onOpenChange={setAdminMenuOpen}
              >
                <button
                  className={`admin-menu-trigger${adminSectionActive ? ' active' : ''}`}
                  type="button"
                  aria-label="Открыть разделы управления"
                  aria-expanded={adminMenuOpen}
                  data-onboarding="admin-navigation"
                >
                  Управление
                  <span
                    className={`admin-menu-chevron${adminMenuOpen ? ' admin-menu-chevron-open' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </Popover>
            )}
          </nav>
        </div>
        <ProductOnboarding user={user}>
          {(startOnboarding) =>
            user && (
              <div className="user-menu">
                <Popover
                  content={
                    <div className="user-menu-popover">
                      <Button
                        type="text"
                        onClick={() => {
                          setUserMenuOpen(false);
                          startOnboarding();
                        }}
                        aria-label="Пройти обучение"
                      >
                        Обучение
                      </Button>
                      <Button
                        type="text"
                        onClick={logoutUser}
                        aria-label="Выйти"
                        aria-busy={isPending}
                        loading={isPending}
                      >
                        Выйти
                      </Button>
                    </div>
                  }
                  trigger="click"
                  placement="bottomRight"
                  open={userMenuOpen}
                  onOpenChange={setUserMenuOpen}
                >
                  <button
                    className="user-menu-trigger"
                    type="button"
                    aria-label={`Меню пользователя: ${shortName}`}
                  >
                    <Avatar style={{ background: '#e1eae5', color: '#174f46' }}>
                      {user.lastName.slice(0, 1).toLocaleUpperCase('ru-RU')}
                    </Avatar>
                    <span className="user-details">
                      <Typography.Text strong>{shortName}</Typography.Text>
                      <Tag className="role-tag">{ROLE_LABELS[user.role]}</Tag>
                    </span>
                    <span
                      className={`user-menu-chevron${userMenuOpen ? ' user-menu-chevron-open' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </Popover>
              </div>
            )
          }
        </ProductOnboarding>
      </Layout.Header>
      <Layout.Content className="app-content">
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
