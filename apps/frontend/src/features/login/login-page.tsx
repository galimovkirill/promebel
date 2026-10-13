import { useLogin } from '@refinedev/core';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { useState } from 'react';
import { Brand } from '../../app/layout';
import type { LoginInput } from '../../api/types';
import { PasswordInput } from '../../components/password-input';

export function LoginPage() {
  const { mutate: login, isPending } = useLogin<LoginInput>();
  const [error, setError] = useState<string>();
  const submit = (values: LoginInput) => {
    setError(undefined);
    login(values, {
      onSuccess: (result) => {
        if (!result.success)
          setError(
            result.error?.message ?? 'Не удалось войти. Попробуйте ещё раз.',
          );
      },
      onError: (error) => setError(error.message),
    });
  };
  return (
    <main className="login-page">
      <div className="login-brand">
        <Brand />
      </div>
      <section className="login-card" aria-labelledby="login-title">
        <span className="eyebrow">РАБОЧЕЕ ПРОСТРАНСТВО ФАБРИКИ</span>
        <Typography.Title id="login-title" level={1}>
          Вход в систему
        </Typography.Title>
        <Typography.Paragraph type="secondary">
          Используйте учётную запись, созданную администратором.
        </Typography.Paragraph>
        {error && (
          <Alert
            className="form-alert"
            type="error"
            showIcon
            message={error}
            role="alert"
          />
        )}
        <Form<LoginInput>
          noValidate
          layout="vertical"
          onFinish={submit}
          requiredMark={false}
          size="large"
        >
          <Form.Item
            name="email"
            label="Электронная почта"
            rules={[
              { required: true, message: 'Введите электронную почту.' },
              {
                type: 'email',
                message: 'Введите корректный адрес электронной почты.',
              },
            ]}
          >
            <Input
              type="email"
              autoComplete="username"
              placeholder="name@company.ru"
              autoFocus
              maxLength={254}
            />
          </Form.Item>
          <Form.Item
            name="password"
            label="Пароль"
            rules={[{ required: true, message: 'Введите пароль.' }]}
          >
            <PasswordInput autoComplete="current-password" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            aria-label="Войти"
            aria-busy={isPending}
            block
            loading={isPending}
          >
            Войти
          </Button>
        </Form>
      </section>
      <p className="login-footer">Промебель · Управление фабрикой</p>
    </main>
  );
}
