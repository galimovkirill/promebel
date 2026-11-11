import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import Docxtemplater from 'docxtemplater';
import PizZip from 'pizzip';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  bundledTemplatePath,
  CONTRACT_TEMPLATES,
  readContractTemplate,
  replacementTemplatePath,
} from './contract-templates';

export const TEMPLATE_MAX_BYTES = 5 * 1024 * 1024;
export const DOCX_MEDIA_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function templateTags(content: Buffer) {
  const zip = new PizZip(content);
  let size = 0;
  for (const entry of Object.values(zip.files)) {
    size +=
      (entry as unknown as { _data: { uncompressedSize?: number } })._data
        ?.uncompressedSize ?? 0;
    if (size > 25 * 1024 * 1024)
      throw new Error('Expanded template too large.');
  }
  if (!zip.file('word/document.xml') || !zip.file('[Content_Types].xml'))
    throw new Error('Invalid DOCX.');
  const tags = new Set<string>();
  new Docxtemplater(zip, {
    delimiters: { start: '{{', end: '}}' },
    paragraphLoop: true,
    linebreaks: true,
    parser(tag) {
      tags.add(tag.trim());
      return { get: (scope: Record<string, unknown>) => scope[tag.trim()] };
    },
    errorLogging: false,
  });
  return tags;
}

@Injectable()
export class ContractTemplatesService {
  list() {
    return CONTRACT_TEMPLATES;
  }

  private template(id: string) {
    const template = CONTRACT_TEMPLATES.find((item) => item.id === id);
    if (!template) throw new NotFoundException('Шаблон договора не найден.');
    return template;
  }

  async download(id: string) {
    const template = this.template(id);
    return {
      filename: template.filename,
      content: await readContractTemplate(template.filename),
    };
  }

  async replace(
    id: string,
    file: { originalname: string; buffer: Buffer } | undefined,
  ) {
    const template = this.template(id);
    if (
      !file ||
      !/\.docx$/i.test(file.originalname) ||
      !file.buffer.length ||
      file.buffer.length > TEMPLATE_MAX_BYTES
    ) {
      throw new BadRequestException('Выберите файл DOCX размером до 5 МБ.');
    }
    const allowed = templateTags(
      await readFile(bundledTemplatePath(template.filename)),
    );
    try {
      const tags = templateTags(file.buffer);
      if ([...tags].some((tag) => !allowed.has(tag)))
        throw new Error('Unknown placeholder.');
    } catch {
      throw new BadRequestException(
        'Некорректный шаблон DOCX. Используйте переменные исходного шаблона.',
      );
    }
    const target = replacementTemplatePath(template.filename);
    await mkdir(dirname(target), { recursive: true });
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, file.buffer, { flag: 'wx', mode: 0o600 });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }
}
