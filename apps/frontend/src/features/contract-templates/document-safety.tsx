import { useEffect } from 'react';
import { App, Typography } from 'antd';
import type { ContractTemplate } from './contract-variables';

export type ValueChange = { label: string; before: string; after: string };

export function ImpactSummary({
  changes,
  templateIds,
  templates,
}: {
  changes: ValueChange[];
  templateIds: string[];
  templates: ContractTemplate[];
}) {
  return (
    <div className="contract-impact-summary">
      <Typography.Paragraph>
        Изменения будут использоваться в новых документах. Уже сформированные
        PDF останутся без изменений.
      </Typography.Paragraph>
      {changes.map((change) => (
        <div key={change.label}>
          <Typography.Text strong>{change.label}</Typography.Text>
          <div className="contract-impact-values">
            <del>{change.before}</del>
            <span aria-label="Новое значение">{change.after}</span>
          </div>
        </div>
      ))}
      <Typography.Paragraph>
        Затронуто шаблонов: {templateIds.length.toLocaleString('ru-RU')}.
      </Typography.Paragraph>
      <ul>
        {templateIds.map((id) => (
          <li key={id}>
            {templates.find((template) => template.id === id)?.name ?? id}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function useDiscardChanges(dirty: boolean, close: () => void) {
  const { modal } = App.useApp();
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return () => {
    if (!dirty) {
      close();
      return;
    }
    modal.confirm({
      title: 'Закрыть без сохранения?',
      content: 'Внесённые изменения будут потеряны.',
      okText: 'Закрыть без сохранения',
      cancelText: 'Продолжить редактирование',
      onOk: close,
    });
  };
}
