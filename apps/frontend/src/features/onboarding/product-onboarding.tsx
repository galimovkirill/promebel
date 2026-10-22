import { Button, Modal, Tour, Typography } from 'antd';
import type { TourProps } from 'antd';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { User } from '../../api/types';
import {
  canAdminister,
  canCreateOrder,
  canViewStatistics,
} from '../../auth/permissions';

const ONBOARDING_VERSION = 1;

function progressKey(userId: string) {
  return `promebel:onboarding:main:${ONBOARDING_VERSION}:${userId}`;
}

function reminderKey(userId: string) {
  return `${progressKey(userId)}:remind-later`;
}

function target(name: string) {
  return () =>
    document.querySelector<HTMLElement>(`[data-onboarding="${name}"]`)!;
}

function hasStoredProgress(userId: string) {
  try {
    return localStorage.getItem(progressKey(userId)) !== null;
  } catch {
    return false;
  }
}

function wasPostponedInThisTab(userId: string) {
  try {
    return sessionStorage.getItem(reminderKey(userId)) === 'true';
  } catch {
    return false;
  }
}

function storeProgress(userId: string, status: 'completed' | 'skipped') {
  try {
    localStorage.setItem(
      progressKey(userId),
      JSON.stringify({ version: ONBOARDING_VERSION, status }),
    );
  } catch {
    // The tour remains usable when browser storage is unavailable.
  }
}

function postpone(userId: string) {
  try {
    sessionStorage.setItem(reminderKey(userId), 'true');
  } catch {
    // Closing the welcome dialog still postpones it for the current render.
  }
}

function createSteps(user: User): TourProps['steps'] {
  const steps: NonNullable<TourProps['steps']> = [
    {
      title: 'Разделы системы',
      description: canViewStatistics(user.role)
        ? 'Здесь можно перейти к заказам, статистике и клиентам. Доступные разделы зависят от вашей роли.'
        : 'Здесь можно перейти к заказам и клиентам. Доступные разделы зависят от вашей роли.',
      target: target('main-navigation'),
      placement: 'bottom',
    },
  ];

  if (canCreateOrder(user.role)) {
    steps.push({
      title: 'Создание заказа',
      description:
        'Начните новый заказ здесь. В форме можно выбрать клиента, заполнить договоры и рассчитать стоимость.',
      target: target('create-order'),
      placement: 'bottomRight',
    });
  }

  steps.push(
    {
      title: 'Поиск нужного заказа',
      description:
        'Используйте номер, салон, создателя или дату оформления. Активные фильтры можно сбросить одной кнопкой.',
      target: target('order-filters'),
      placement: 'top',
    },
    {
      title: 'Работа с заказами',
      description:
        'В таблице доступны сведения о заказе и разрешённые вам действия: редактирование, платежи, документы и вложения.',
      target: target('orders-table'),
      placement: 'top',
    },
  );

  if (canViewStatistics(user.role)) {
    steps.push({
      title: 'Статистика',
      description:
        'В статистике собраны показатели по заказам, оплатам, остаткам, салонам и сотрудникам.',
      target: target('statistics-link'),
      placement: 'bottom',
    });
  }

  steps.push({
    title: 'Клиенты',
    description:
      'В разделе клиентов можно находить, добавлять и редактировать карточки покупателей.',
    target: target('clients-link'),
    placement: 'bottom',
  });

  if (canAdminister(user.role)) {
    steps.push({
      title: 'Инструменты администратора',
      description:
        'Администратору также доступны сотрудники, салоны и настройки фабрики.',
      target: target('admin-navigation'),
      placement: 'bottom',
    });
  }

  steps.push({
    title: 'Готово',
    description:
      'Обучение можно запустить снова кнопкой «Обучение» в верхней части страницы.',
    target: null,
  });

  return steps;
}

export function ProductOnboarding({
  user,
  children,
}: {
  user?: User;
  children?: (start: () => void) => ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const initializedUserId = useRef<string | undefined>(undefined);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [startWhenOrdersOpen, setStartWhenOrdersOpen] = useState(false);
  const steps = useMemo(() => (user ? createSteps(user) : []), [user]);

  useEffect(() => {
    if (!user || location.pathname !== '/orders') return;

    if (startWhenOrdersOpen) {
      setStartWhenOrdersOpen(false);
      setCurrentStep(0);
      setTourOpen(true);
      return;
    }

    if (initializedUserId.current === user.id) return;
    initializedUserId.current = user.id;
    if (!hasStoredProgress(user.id) && !wasPostponedInThisTab(user.id)) {
      setWelcomeOpen(true);
    }
  }, [location.pathname, startWhenOrdersOpen, user]);

  if (!user) return null;

  const start = () => {
    setWelcomeOpen(false);
    setCurrentStep(0);
    if (location.pathname === '/orders') {
      setTourOpen(true);
      return;
    }
    setStartWhenOrdersOpen(true);
    navigate('/orders');
  };

  const remindLater = () => {
    postpone(user.id);
    setWelcomeOpen(false);
  };

  const skip = () => {
    storeProgress(user.id, 'skipped');
    setWelcomeOpen(false);
  };

  const closeTour = () => {
    postpone(user.id);
    setTourOpen(false);
  };

  const finishTour = () => {
    storeProgress(user.id, 'completed');
    setTourOpen(false);
  };

  return (
    <>
      {children ? (
        children(start)
      ) : (
        <Button type="text" onClick={start} aria-label="Пройти обучение">
          Обучение
        </Button>
      )}
      <Modal
        className="onboarding-welcome"
        title="Добро пожаловать в «Промебель»"
        open={welcomeOpen}
        onCancel={remindLater}
        closable={{ 'aria-label': 'Закрыть и напомнить позже' }}
        maskClosable={false}
        keyboard
        footer={
          <div className="onboarding-welcome-actions">
            <Button onClick={skip}>Пропустить</Button>
            <Button onClick={remindLater}>Напомнить позже</Button>
            <Button type="primary" onClick={start}>
              Начать обучение
            </Button>
          </div>
        }
      >
        <Typography.Paragraph>
          Покажем основные возможности системы за 1–2 минуты. Обучение не
          изменяет данные и не создаёт тестовые заказы.
        </Typography.Paragraph>
        <ul className="onboarding-welcome-list">
          <li>где искать и редактировать заказы;</li>
          <li>
            {canViewStatistics(user.role)
              ? 'как работать с клиентами и статистикой;'
              : 'как работать с клиентами;'}
          </li>
          {canCreateOrder(user.role) && <li>как начать создание заказа.</li>}
        </ul>
      </Modal>
      <Tour
        open={tourOpen}
        current={currentStep}
        onChange={setCurrentStep}
        onClose={closeTour}
        onFinish={finishTour}
        steps={steps}
        mask={{ color: 'rgba(22, 42, 37, 0.62)' }}
        gap={{ offset: 8, radius: 10 }}
        scrollIntoViewOptions={{ block: 'center', behavior: 'smooth' }}
        closable={{ 'aria-label': 'Закрыть обучение' }}
        indicatorsRender={(current, total) => `${current + 1} из ${total}`}
      />
    </>
  );
}
