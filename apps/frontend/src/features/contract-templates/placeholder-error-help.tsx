import { Button, Space, Spin, Typography } from 'antd';
import { Link } from 'react-router';
import {
  PlaceholderCopy,
  isSellerVariable,
  useContractVariables,
} from './contract-variables';
import type { ContractTemplate, ContractVariable } from './contract-variables';

function typoDistance(left: string, right: string) {
  const rows = Array.from({ length: left.length + 1 }, (_, i) =>
    Array.from({ length: right.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
  for (let i = 1; i <= left.length; i++)
    for (let j = 1; j <= right.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1),
      );
      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      )
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  return rows[left.length][right.length];
}

function suggestions(key: string, variables: ContractVariable[]) {
  if (key.length > 64) return [];
  const ranked = variables
    .filter(
      (variable) =>
        variable.key.length <= 64 &&
        Math.abs(variable.key.length - key.length) <= 2,
    )
    .map((variable) => ({
      variable,
      distance: typoDistance(key, variable.key),
    }))
    .sort(
      (a, b) =>
        a.distance - b.distance || a.variable.key.localeCompare(b.variable.key),
    );
  const best = ranked[0]?.distance ?? Infinity;
  return best <= (key.length < 6 ? 1 : 2)
    ? ranked
        .filter((item) => item.distance === best)
        .slice(0, 3)
        .map((item) => item.variable)
    : [];
}

export function PlaceholderErrorHelp({
  error,
  template,
  templates,
  onOpenGlobals,
  onOpenPlaceholders,
}: {
  error: string;
  template: ContractTemplate;
  templates: ContractTemplate[];
  onOpenGlobals: () => void;
  onOpenPlaceholders: () => void;
}) {
  const match = error.match(
    /^(Неизвестные переменные|Не заполнены переменные): ([\s\S]+)\.$/,
  );
  const keys = match?.[2].slice(0, 4096).split(', ').slice(0, 10) ?? [];
  const query = useContractVariables(!!match);
  if (!match) return null;
  if (query.isPending)
    return <Spin aria-label="Поиск исправлений плейсхолдеров" />;
  if (query.isError)
    return (
      <Space wrap>
        <span>Не удалось загрузить подсказки.</span>
        <Button onClick={() => void query.refetch()}>
          Повторить поиск исправлений
        </Button>
      </Space>
    );
  const variables = query.data ?? [];
  const available = variables.filter((variable) =>
    variable.availableIn.includes(template.id),
  );
  return (
    <div className="contract-placeholder-error-help">
      <Typography.Paragraph>
        Действующий шаблон не изменён. Исправьте DOCX или заполните значение и
        повторите действие.
      </Typography.Paragraph>
      {keys.map((key) => {
        const known = variables.find((variable) => variable.key === key);
        const alternatives =
          known && !known.availableIn.includes(template.id)
            ? []
            : suggestions(key, available);
        return (
          <div key={key} className="contract-placeholder-correction">
            <code>{`{{${key}}}`}</code>
            {known && !known.availableIn.includes(template.id) ? (
              <p>
                Не подходит для этого вида договора. Доступен в шаблонах:{' '}
                {known.availableIn
                  .map(
                    (id) =>
                      templates.find((item) => item.id === id)?.name ?? id,
                  )
                  .join('; ')}
                .
              </p>
            ) : match[1] === 'Не заполнены переменные' && known ? (
              <>
                <p>Не задано значение: {known.label}.</p>
                {known.source === 'factory' && !isSellerVariable(known) ? (
                  <Link to="/app-settings">Заполнить настройки фабрики</Link>
                ) : (
                  <Button onClick={onOpenGlobals}>
                    Заполнить общее значение
                  </Button>
                )}
              </>
            ) : alternatives.length ? (
              <>
                <p>Возможно, вы имели в виду:</p>
                {alternatives.map((variable) => (
                  <div key={variable.key}>
                    <span>{variable.label}</span>
                    <PlaceholderCopy variable={variable} />
                  </div>
                ))}
              </>
            ) : (
              <p>
                Точного имени нет в каталоге. Выберите доступный плейсхолдер.
                Если нужен новый общий текст или число, сначала создайте общий
                плейсхолдер и задайте его значение.
              </p>
            )}
          </div>
        );
      })}
      <Space wrap>
        <Button onClick={onOpenPlaceholders}>
          Показать доступные плейсхолдеры
        </Button>
        <Button onClick={onOpenGlobals}>Открыть общие плейсхолдеры</Button>
      </Space>
      <Typography.Paragraph type="secondary">
        Подсказки не изменяют файл автоматически. Скопируйте подходящее имя
        целиком, вместе с двойными фигурными скобками.
      </Typography.Paragraph>
    </div>
  );
}
