import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { dirname } from 'node:path';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  Prisma,
  ContractTemplateVariable,
} from '../../generated/prisma/client';
import {
  isPrismaError,
  runSerializableTransaction,
} from '../../common/prisma-transaction';
import {
  candidateTemplatePath,
  CONTRACT_TEMPLATES,
  managedTemplatePath,
  readContractTemplate,
  persistManagedTemplate,
  bundledTemplatePath,
} from './contract-templates';
import {
  BUILTIN_LABELS,
  FACTORY_VARIABLE_FIELDS,
  FACTORY_VARIABLE_LABELS,
  factoryTemplateValues,
  canonicalVariableValue,
  compileTemplate,
  fillTemplate,
  formatVariableValue,
  TEMPLATE_MAX_BYTES,
  validateTemplate,
  type TemplateValues,
  type VariableType,
} from './contract-template-values';
import {
  convertDocxToPdf,
  exampleTemplateValues,
  type SellerSnapshot,
} from './furniture-contract.renderer';
import type {
  ContractVariableDto,
  CreateContractVariableDto,
  EditContractVariableDto,
  TemplateCandidateDto,
} from './contract-templates.dto';
import { USER_NAME_SELECT, userDisplayName } from '../../common/user-name';
export {
  DOCX_MEDIA_TYPE,
  TEMPLATE_MAX_BYTES,
} from './contract-template-values';

const STALE =
  'Настройки или шаблон изменились. Сформируйте тестовый PDF заново.';
const VARIABLE_STALE =
  'Переменная уже изменена. Обновите список и повторите действие.';

type Candidate = {
  id: string;
  templateId: string;
  ownerId: string;
  contentHash: string;
  baseVersion: number;
  expiresAt: string;
  tags: string[];
  previewFingerprint?: string;
  originalFilename?: string;
  restoredFromVersion?: number;
  referenceVariables?: string[];
};
const sha = (buffer: Buffer | string) =>
  createHash('sha256').update(buffer).digest('hex');
const candidateDto = (candidate: Candidate): TemplateCandidateDto => ({
  id: candidate.id,
  templateId: candidate.templateId,
  previewReady: !!candidate.previewFingerprint,
  expiresAt: candidate.expiresAt,
  variables: candidate.tags,
  originalFilename: candidate.originalFilename ?? null,
  restoredFromVersion: candidate.restoredFromVersion ?? null,
  referenceVariables: candidate.referenceVariables,
});

export function templateSeller(settings: {
  sellerLegalName: string;
  sellerDirectorName: string;
}): SellerSnapshot {
  return {
    legalName: settings.sellerLegalName,
    directorName: settings.sellerDirectorName,
    innKpp: 'ИНН ________ / КПП ________',
    ogrn: '________',
    bik: '________',
    correspondentAccount: '________',
    settlementAccount: '________',
    bankName: 'НАИМЕНОВАНИЕ БАНКА',
    legalAddress: 'ЮРИДИЧЕСКИЙ АДРЕС ПРОДАВЦА',
    phoneNumbers: 'ТЕЛЕФОНЫ ПРОДАВЦА',
  };
}

@Injectable()
export class ContractTemplatesService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private template(id: string) {
    const template = CONTRACT_TEMPLATES.find((item) => item.id === id);
    if (!template) throw new NotFoundException('Шаблон договора не найден.');
    return template;
  }

  private async referenceVariables(id: string) {
    try {
      return [
        ...compileTemplate(
          await readFile(bundledTemplatePath(this.template(id).filename)),
        ).tags,
      ];
    } catch {
      // This advisory reference must not make an otherwise valid upload unusable.
      return undefined;
    }
  }

  async list() {
    const states = await this.prisma.contractTemplateState.findMany();
    return CONTRACT_TEMPLATES.map((item) => ({
      ...item,
      version: states.find((state) => state.id === item.id)?.version ?? 0,
    }));
  }

  async history(id: string, beforeVersion?: number) {
    this.template(id);
    const state = await this.prisma.contractTemplateState.findUnique({
      where: { id },
    });
    const rows = await this.prisma.contractTemplateRevision.findMany({
      where: {
        templateId: id,
        ...(beforeVersion !== undefined
          ? { version: { lt: beforeVersion } }
          : {}),
      },
      orderBy: { version: 'desc' },
      take: 21,
    });
    return {
      currentVersion: state?.version ?? 0,
      items: rows.slice(0, 20).map((row) => ({
        version: row.version,
        publishedAt: row.publishedAt?.toISOString() ?? null,
        recordedAt: row.recordedAt.toISOString(),
        publisherName: row.publisherName,
        originalFilename: row.originalFilename,
        changeNote: row.changeNote,
        restoredFromVersion: row.restoredFromVersion,
      })),
      nextBeforeVersion: rows.length > 20 ? rows[19].version : null,
    };
  }

  async downloadRevision(id: string, version: number) {
    this.template(id);
    if (!Number.isSafeInteger(version) || version < 0 || version > 2147483647)
      throw new NotFoundException('Версия шаблона не найдена.');
    const row = await this.prisma.contractTemplateRevision.findUnique({
      where: { templateId_version: { templateId: id, version } },
    });
    if (!row) throw new NotFoundException('Версия шаблона не найдена.');
    let content: Buffer;
    try {
      content = await readFile(managedTemplatePath(row.storageReference));
    } catch {
      throw new NotFoundException('Файл версии шаблона недоступен.');
    }
    if (sha(content) !== row.contentHash)
      throw new BadRequestException(
        'Файл шаблона повреждён. Загрузите шаблон заново.',
      );
    return { content, filename: `${id}-v${version}.docx` };
  }

  async restore(id: string, version: number, ownerId: string) {
    const file = await this.downloadRevision(id, version);
    return this.prepare(
      id,
      ownerId,
      { originalname: file.filename, buffer: file.content },
      version,
    );
  }

  private async context(id: string, tx: Prisma.TransactionClient) {
    this.template(id);
    const settings = await tx.factorySettings.findUnique({ where: { id: 1 } });
    if (!settings) throw new NotFoundException('Настройки фабрики не найдены.');
    const variables = await tx.contractTemplateVariable.findMany({
      orderBy: { key: 'asc' },
    });
    const state = await tx.contractTemplateState.findUnique({ where: { id } });
    const customValues: TemplateValues = {
      ...factoryTemplateValues(settings),
      ...Object.fromEntries(
        variables.map((variable) => [
          variable.key,
          formatVariableValue(variable),
        ]),
      ),
    };
    const examples = {
      ...exampleTemplateValues(id, templateSeller(settings)),
      ...factoryTemplateValues(settings),
    };
    return { settings, variables, state, customValues, examples };
  }

  private fingerprint(
    context: Awaited<ReturnType<ContractTemplatesService['context']>>,
    contentHash: string,
    tags: string[],
  ) {
    const used = new Set(tags);
    return sha(
      JSON.stringify({
        contentHash,
        state: context.state?.version ?? 0,
        settings: context.settings.version,
        variables: context.variables
          .filter((variable) => used.has(variable.key))
          .map(({ id, key, version, value, type }) => ({
            id,
            key,
            version,
            value,
            type,
          })),
      }),
    );
  }

  async forRendering(id: string) {
    const context = await runSerializableTransaction(this.prisma, (tx) =>
      this.context(id, tx),
    );
    const template = context.state
      ? await readFile(managedTemplatePath(context.state.storageReference))
      : await readContractTemplate(this.template(id).filename);
    if (context.state && sha(template) !== context.state.contentHash)
      throw new BadRequestException(
        'Файл шаблона повреждён. Загрузите шаблон заново.',
      );
    return {
      settings: context.settings,
      options: { template, customValues: context.customValues },
    };
  }

  async download(id: string) {
    const template = this.template(id);
    const { options } = await this.forRendering(id);
    return { filename: template.filename, content: options.template };
  }

  async catalog(): Promise<ContractVariableDto[]> {
    const { settings, variables } = await runSerializableTransaction(
      this.prisma,
      (tx) => this.context('furniture', tx),
    );
    const usages = await this.prisma.contractTemplateVariableUsage.findMany();
    const available = new Map<string, string[]>();
    const usedBy = new Map<string, string[]>();
    for (const template of CONTRACT_TEMPLATES) {
      for (const key of new Set([
        ...Object.keys(
          exampleTemplateValues(template.id, templateSeller(settings)),
        ),
        ...Object.keys(FACTORY_VARIABLE_FIELDS),
      ]))
        available.set(key, [...(available.get(key) ?? []), template.id]);
      const active = await this.download(template.id);
      for (const key of compileTemplate(active.content).tags)
        usedBy.set(key, [...(usedBy.get(key) ?? []), template.id]);
    }
    const builtin: ContractVariableDto[] = [...available].map(
      ([key, availableIn]) => {
        const factory = Object.hasOwn(FACTORY_VARIABLE_FIELDS, key);
        return {
          id: key,
          key,
          label: BUILTIN_LABELS[key] ?? FACTORY_VARIABLE_LABELS[key] ?? key,
          source: factory ? 'factory' : 'builtin',
          type: key.startsWith('factory_') ? 'number' : 'text',
          value: factory
            ? String(factoryTemplateValues(settings)[key] ?? '') || null
            : null,
          version: null,
          availableIn,
          usedBy: usedBy.get(key) ?? [],
        };
      },
    );
    return [
      ...builtin,
      ...variables.map((variable) =>
        this.variableDto(
          variable,
          usages
            .filter((usage) => usage.variableId === variable.id)
            .map((usage) => usage.templateId),
        ),
      ),
    ];
  }

  private variableDto(
    variable: ContractTemplateVariable,
    usedBy: string[] = [],
  ): ContractVariableDto {
    return {
      id: variable.id,
      key: variable.key,
      label: variable.label,
      type: variable.type as VariableType,
      value: variable.value,
      source: 'custom',
      version: variable.version,
      availableIn: CONTRACT_TEMPLATES.map((item) => item.id),
      usedBy,
    };
  }

  async createVariable(input: CreateContractVariableDto) {
    const value = canonicalVariableValue(input.type, input.value);
    try {
      return this.variableDto(
        await this.prisma.contractTemplateVariable.create({
          data: { ...input, value, id: randomUUID() },
        }),
      );
    } catch (error) {
      if (isPrismaError(error, 'P2002'))
        throw new ConflictException(
          'Переменная с таким плейсхолдером уже существует.',
        );
      throw error;
    }
  }

  async editVariable(id: string, input: EditContractVariableDto) {
    try {
      return await runSerializableTransaction(this.prisma, async (tx) => {
        const current = await tx.contractTemplateVariable.findUnique({
          where: { id },
        });
        if (!current) throw new NotFoundException('Переменная не найдена.');
        const value = canonicalVariableValue(current.type, input.value);
        const updated = await tx.contractTemplateVariable.update({
          where: { id, version: input.version },
          data: { label: input.label, value, version: { increment: 1 } },
        });
        const usages = await tx.contractTemplateVariableUsage.findMany({
          where: { variableId: id },
        });
        return this.variableDto(
          updated,
          usages.map((usage) => usage.templateId),
        );
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025', 'P2034'))
        throw new ConflictException(VARIABLE_STALE);
      throw error;
    }
  }

  async deleteVariable(id: string, version: number) {
    try {
      await this.prisma.contractTemplateVariable.delete({
        where: { id, version },
      });
    } catch (error) {
      if (isPrismaError(error, 'P2003'))
        throw new ConflictException(
          'Переменная используется в действующих шаблонах. Сначала замените эти шаблоны.',
        );
      if (isPrismaError(error, 'P2025'))
        throw new ConflictException(VARIABLE_STALE);
      throw error;
    }
  }

  async prepare(
    id: string,
    ownerId: string,
    file: { originalname: string; buffer: Buffer } | undefined,
    restoredFromVersion?: number,
  ) {
    this.template(id);
    if (
      !file ||
      !/\.docx$/i.test(file.originalname) ||
      !file.buffer.length ||
      file.buffer.length > TEMPLATE_MAX_BYTES
    )
      throw new BadRequestException('Выберите файл DOCX размером до 5 МБ.');
    const context = await runSerializableTransaction(this.prisma, (tx) =>
      this.context(id, tx),
    );
    const tags = validateTemplate(file.buffer, [
      ...Object.keys(context.examples),
      ...Object.keys(FACTORY_VARIABLE_FIELDS),
      ...context.variables.map((variable) => variable.key),
    ]);
    const candidate: Candidate = {
      id: randomUUID(),
      templateId: id,
      ownerId,
      contentHash: sha(file.buffer),
      baseVersion: context.state?.version ?? 0,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      tags,
      referenceVariables: await this.referenceVariables(id),
      originalFilename: [
        ...file.originalname.replaceAll('\\', '/').split('/').at(-1)!.trim(),
      ]
        .filter(
          (character) =>
            character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127,
        )
        .slice(0, 255)
        .join(''),
      ...(restoredFromVersion !== undefined ? { restoredFromVersion } : {}),
    };
    await mkdir(dirname(candidateTemplatePath(candidate.id, 'json')), {
      recursive: true,
    });
    await this.cleanExpiredCandidates();
    await writeFile(candidateTemplatePath(candidate.id, 'docx'), file.buffer, {
      flag: 'wx',
      mode: 0o600,
    });
    await this.saveCandidate(candidate);
    return candidateDto(candidate);
  }

  private async saveCandidate(candidate: Candidate) {
    const target = candidateTemplatePath(candidate.id, 'json');
    const temporary = `${target}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(candidate), {
        flag: 'wx',
        mode: 0o600,
      });
      await rename(temporary, target);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  private async cleanExpiredCandidates() {
    const directory = dirname(candidateTemplatePath(randomUUID(), 'json'));
    for (const filename of await readdir(directory)) {
      if (!/^[a-f0-9-]{36}\.json$/.test(filename)) continue;
      const id = filename.slice(0, -5);
      try {
        const stored = JSON.parse(
          await readFile(candidateTemplatePath(id, 'json'), 'utf8'),
        ) as Candidate;
        if (Date.parse(stored.expiresAt) < Date.now())
          await Promise.all(
            ['json', 'docx', 'pdf'].map((extension) =>
              rm(
                candidateTemplatePath(id, extension as 'json' | 'docx' | 'pdf'),
                { force: true },
              ),
            ),
          );
      } catch (error) {
        if (!(
          error instanceof Error &&
          'code' in error &&
          error.code === 'ENOENT'
        ))
          throw error;
      }
    }
  }

  private async candidate(id: string, candidateId: string, ownerId: string) {
    this.template(id);
    if (!/^[a-f0-9-]{36}$/.test(candidateId))
      throw new NotFoundException('Черновик шаблона не найден.');
    let candidate: Candidate;
    try {
      candidate = JSON.parse(
        await readFile(candidateTemplatePath(candidateId, 'json'), 'utf8'),
      ) as Candidate;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        throw new NotFoundException('Черновик шаблона не найден.');
      throw error;
    }
    if (candidate.templateId !== id || candidate.ownerId !== ownerId)
      throw new NotFoundException('Черновик шаблона не найден.');
    if (Date.parse(candidate.expiresAt) <= Date.now())
      throw new ConflictException(
        'Срок действия черновика истёк. Загрузите шаблон заново.',
      );
    return candidate;
  }

  async preview(id: string, candidateId: string, ownerId: string) {
    const candidate = await this.candidate(id, candidateId, ownerId);
    candidate.referenceVariables = await this.referenceVariables(id);
    const context = await runSerializableTransaction(this.prisma, (tx) =>
      this.context(id, tx),
    );
    // A new preview can rebase the candidate after another administrator activates a template.
    candidate.baseVersion = context.state?.version ?? 0;
    const content = await readFile(candidateTemplatePath(candidate.id, 'docx'));
    if (sha(content) !== candidate.contentHash)
      throw new BadRequestException(
        'Файл шаблона повреждён. Загрузите шаблон заново.',
      );
    candidate.tags = validateTemplate(content, [
      ...Object.keys(context.examples),
      ...Object.keys(FACTORY_VARIABLE_FIELDS),
      ...context.variables.map((variable) => variable.key),
    ]);
    const { docx } = fillTemplate(
      content,
      { ...context.examples, ...context.customValues },
      true,
    );
    let pdf: Buffer;
    try {
      pdf = await convertDocxToPdf(docx);
    } catch {
      throw new BadRequestException(
        'Не удалось сформировать тестовый PDF. Проверьте шаблон и повторите попытку.',
      );
    }
    const pdfPath = candidateTemplatePath(candidate.id, 'pdf');
    const temporaryPdf = `${pdfPath}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPdf, pdf, { flag: 'wx', mode: 0o600 });
      await rename(temporaryPdf, pdfPath);
    } finally {
      await rm(temporaryPdf, { force: true });
    }
    candidate.previewFingerprint = this.fingerprint(
      context,
      candidate.contentHash,
      candidate.tags,
    );
    await this.saveCandidate(candidate);
    return candidateDto(candidate);
  }

  async downloadPreview(id: string, candidateId: string, ownerId: string) {
    const candidate = await this.candidate(id, candidateId, ownerId);
    const context = await runSerializableTransaction(this.prisma, (tx) =>
      this.context(id, tx),
    );
    if (
      !candidate.previewFingerprint ||
      candidate.previewFingerprint !==
        this.fingerprint(context, candidate.contentHash, candidate.tags)
    )
      throw new ConflictException(STALE);
    return readFile(candidateTemplatePath(candidate.id, 'pdf'));
  }

  async activate(
    id: string,
    candidateId: string,
    ownerId: string,
    changeNote?: string,
  ) {
    const candidate = await this.candidate(id, candidateId, ownerId);
    if (!candidate.previewFingerprint)
      throw new ConflictException(
        'Сначала сформируйте и скачайте тестовый PDF.',
      );
    const content = await readFile(candidateTemplatePath(candidate.id, 'docx'));
    if (sha(content) !== candidate.contentHash)
      throw new BadRequestException(
        'Файл шаблона повреждён. Загрузите шаблон заново.',
      );
    const stored = await persistManagedTemplate(content);
    // Capture legacy/bundled content before the first managed publication.
    const baseline =
      candidate.baseVersion === 0
        ? await persistManagedTemplate(
            await readContractTemplate(this.template(id).filename),
          )
        : undefined;
    try {
      await runSerializableTransaction(this.prisma, async (tx) => {
        const context = await this.context(id, tx);
        if (
          (context.state?.version ?? 0) !== candidate.baseVersion ||
          candidate.previewFingerprint !==
            this.fingerprint(context, candidate.contentHash, candidate.tags)
        )
          throw new ConflictException(STALE);
        validateTemplate(content, [
          ...Object.keys(context.examples),
          ...Object.keys(FACTORY_VARIABLE_FIELDS),
          ...context.variables.map((variable) => variable.key),
        ]);
        const data = {
          storageReference: stored.storageReference,
          contentHash: stored.contentHash,
        };
        if (context.state)
          await tx.contractTemplateState.update({
            where: { id, version: candidate.baseVersion },
            data: { ...data, version: { increment: 1 } },
          });
        else await tx.contractTemplateState.create({ data: { id, ...data } });
        const prior = context.state
          ? {
              storageReference: context.state.storageReference,
              contentHash: context.state.contentHash,
            }
          : baseline;
        if (!prior) throw new ConflictException(STALE);
        await tx.contractTemplateRevision.createMany({
          data: [
            {
              templateId: id,
              version: context.state?.version ?? 0,
              ...prior,
              publishedAt: context.state?.updatedAt ?? null,
            },
          ],
          skipDuplicates: true,
        });
        const publisher = await tx.user.findUnique({
          where: { id: BigInt(ownerId) },
          select: USER_NAME_SELECT,
        });
        if (!publisher) throw new ConflictException(STALE);
        await tx.contractTemplateRevision.create({
          data: {
            templateId: id,
            version: (context.state?.version ?? 0) + 1,
            ...data,
            publishedAt: new Date(),
            publishedById: BigInt(ownerId),
            publisherName: [...userDisplayName(publisher)]
              .slice(0, 255)
              .join(''),
            originalFilename: candidate.originalFilename ?? null,
            changeNote: changeNote?.trim() || null,
            restoredFromVersion: candidate.restoredFromVersion ?? null,
          },
        });
        await tx.contractTemplateVariableUsage.deleteMany({
          where: { templateId: id },
        });
        const used = context.variables.filter((variable) =>
          candidate.tags.includes(variable.key),
        );
        if (used.length)
          await tx.contractTemplateVariableUsage.createMany({
            data: used.map((variable) => ({
              templateId: id,
              variableId: variable.id,
            })),
          });
      });
    } catch (error) {
      if (isPrismaError(error, 'P2025', 'P2002', 'P2003', 'P2034'))
        throw new ConflictException(STALE);
      throw error;
    }
  }
}
