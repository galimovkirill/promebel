import 'reflect-metadata';
import { createInterface } from 'node:readline/promises';
import { PrismaService } from '../prisma/prisma.service';
import { clearApplicationData } from './database-maintenance';

const CONFIRMATION = 'УДАЛИТЬ ВСЕ ДАННЫЕ';

async function main() {
  if (process.env.PROMEBEL_DATABASE_CHANGES_APPROVED !== '1') {
    throw new Error(
      'Database approval is required. Run make db ACTION=reset after approval.',
    );
  }
  let confirmation = process.env.DATABASE_RESET_CONFIRM;
  if (!confirmation) {
    if (!process.stdin.isTTY) {
      throw new Error(
        'Используйте терминал или задайте DATABASE_RESET_CONFIRM.',
      );
    }
    const prompt = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    try {
      confirmation = await prompt.question(
        `Все данные, включая сотрудников и настройки, будут удалены. Введите «${CONFIRMATION}»: `,
      );
    } finally {
      prompt.close();
    }
  }
  if (confirmation !== CONFIRMATION) {
    throw new Error('Подтверждение не совпало. Данные не изменены.');
  }
  const prisma = new PrismaService();
  try {
    await prisma.$transaction(clearApplicationData, { timeout: 60000 });
    console.log(
      'База данных очищена. Схема и история миграций сохранены. Создайте администратора: make db ACTION=admin.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Не удалось очистить базу данных.',
  );
  process.exitCode = 1;
});
