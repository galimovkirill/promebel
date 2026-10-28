import { Input } from 'antd';
import type { ComponentProps } from 'react';

export function PasswordInput(props: ComponentProps<typeof Input.Password>) {
  return (
    <Input.Password
      placeholder="Введите пароль"
      {...props}
      iconRender={(visible) => (
        <button
          type="button"
          aria-label={visible ? 'Скрыть пароль' : 'Показать пароль'}
          aria-pressed={visible}
          style={{ border: 0, padding: 0, background: 'none', lineHeight: 0 }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {!visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      )}
    />
  );
}
