import { readFile, mkdir, writeFile, link, rm } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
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

export function managedTemplatePath(reference: string) {
  if (!/^[a-f0-9]{64}\.docx$/.test(reference))
    throw new Error('Invalid managed template reference.');
  return resolve(
    dirname(replacementTemplatePath('furniture-contract.docx')),
    'managed',
    reference,
  );
}

export async function persistManagedTemplate(content: Buffer) {
  const contentHash = createHash('sha256').update(content).digest('hex');
  const storageReference = `${contentHash}.docx`;
  const target = managedTemplatePath(storageReference);
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { flag: 'wx', mode: 0o600 });
    await link(temporary, target);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST'))
      throw error;
    if (
      createHash('sha256')
        .update(await readFile(target))
        .digest('hex') !== contentHash
    )
      throw new Error('Managed template integrity check failed.', {
        cause: error,
      });
  } finally {
    await rm(temporary, { force: true });
  }
  return { storageReference, contentHash };
}

export function candidateTemplatePath(
  id: string,
  extension: 'json' | 'docx' | 'pdf',
) {
  if (!/^[a-f0-9-]{36}$/.test(id))
    throw new Error('Invalid candidate reference.');
  return resolve(
    dirname(replacementTemplatePath('furniture-contract.docx')),
    'candidates',
    `${id}.${extension}`,
  );
}
