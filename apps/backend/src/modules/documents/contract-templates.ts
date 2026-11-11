import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

// New contract types require code changes here and in the renderer.
export const CONTRACT_TEMPLATES = [
  {
    id: 'furniture',
    name: 'Договор на мебель',
    filename: 'furniture-contract.docx',
  },
  {
    id: 'installment-furniture',
    name: 'Договор на мебель в рассрочку',
    filename: 'installment-furniture-contract.docx',
  },
  {
    id: 'services',
    name: 'Договор на услуги',
    filename: 'services-contract.docx',
  },
  {
    id: 'mattress',
    name: 'Договор на матрас',
    filename: 'mattress-contract.docx',
  },
  {
    id: 'legal-furniture',
    name: 'Договор на мебель для юридического лица',
    filename: 'legal-furniture-contract.docx',
  },
  {
    id: 'legal-services',
    name: 'Договор на услуги для юридического лица',
    filename: 'legal-services-contract.docx',
  },
  {
    id: 'mandatory',
    name: 'Обязательный договор',
    filename: 'mandatory-contract.docx',
  },
] as const;

export function bundledTemplatePath(filename: string) {
  return resolve(
    process.env.DOCUMENT_TEMPLATE_DIR ?? resolve(process.cwd(), 'templates'),
    filename,
  );
}

export function replacementTemplatePath(filename: string) {
  const root =
    process.env.DOCUMENT_TEMPLATE_OVERRIDE_DIR ??
    resolve(
      dirname(
        process.env.DOCUMENT_STORAGE_DIR ??
          resolve(process.cwd(), 'storage/contracts'),
      ),
      'contract-templates',
    );
  return resolve(root, filename);
}

export async function readContractTemplate(filename: string) {
  if (!CONTRACT_TEMPLATES.some((item) => item.filename === filename)) {
    throw new Error('Unknown contract template.');
  }
  try {
    return await readFile(replacementTemplatePath(filename));
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT'))
      throw error;
    return readFile(bundledTemplatePath(filename));
  }
}
