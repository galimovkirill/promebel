import type { HttpError } from '@refinedev/core';

let csrfToken: string | undefined;
let sessionGeneration = 0;
const inFlightGets = new Map<string, Promise<unknown>>();

export function setCsrfToken(token?: string) {
  csrfToken = token;
  sessionGeneration += 1;
  inFlightGets.clear();
}

export class ApiError extends Error implements HttpError {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'Ошибка';
  }
}

export function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = options.method?.toUpperCase() ?? 'GET';
  if (method !== 'GET') return executeRequest(path, options, method);

  const key = `${sessionGeneration}:${path}`;
  const existing = inFlightGets.get(key);
  if (existing) return existing as Promise<T>;

  const request = executeRequest<T>(path, options, method);
  inFlightGets.set(key, request);
  void request
    .finally(() => {
      if (inFlightGets.get(key) === request) inFlightGets.delete(key);
    })
    .catch(() => undefined);
  return request;
}

export async function downloadApiFile(path: string, fallbackFilename: string) {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(
      0,
      'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.',
    );
  }
  if (!response.ok) {
    throw new ApiError(
      response.status,
      response.status === 404
        ? 'Файл не найден.'
        : 'Не удалось скачать файл. Попробуйте ещё раз.',
    );
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
  const filename = encodedName
    ? decodeURIComponent(encodedName)
    : quotedName || fallbackFilename;
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function executeRequest<T>(
  path: string,
  options: RequestInit,
  method: string,
): Promise<T> {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !csrfToken) {
    const token = await api<{ csrfToken: string }>('/auth/csrf');
    csrfToken = token.csrfToken;
  }
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken)
    headers.set('X-CSRF-Token', csrfToken);
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...options,
      method,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(
      0,
      'Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.',
    );
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
    };
    const messages: Record<number, string> = {
      400: path.startsWith('/contract-templates')
        ? 'Некорректный шаблон DOCX. Используйте переменные исходного шаблона и файл размером до 5 МБ.'
        : path.includes('/attachments')
          ? 'Проверьте файл и его название и попробуйте ещё раз.'
          : path.startsWith('/users')
            ? 'Проверьте данные пользователя и попробуйте ещё раз.'
            : path.startsWith('/orders')
              ? body.message === 'Invalid customer assignment.'
                ? 'Выбранный покупатель недоступен. Выберите другого покупателя и попробуйте ещё раз.'
                : body.message === 'Invalid showroom assignment.'
                  ? 'Выбранный салон недоступен. Выберите другой салон и попробуйте ещё раз.'
                  : 'Проверьте данные заказа и попробуйте ещё раз.'
              : path.includes('/payments') &&
                  body.message ===
                    'Payment cannot exceed the remaining installment balance.'
                ? 'Сумма превышает общий остаток по графику рассрочки.'
                : path.includes('/payments') &&
                    body.message === 'Select an installment schedule payment.'
                  ? 'Выберите платёж по графику.'
                  : path.includes('/payments') &&
                      body.message ===
                        'Payment amount cannot be less than the required installment amount.'
                    ? 'Сумма не может быть меньше обязательного платежа по графику.'
                    : path.includes('/payments') &&
                        body.message ===
                          'Installment payments must be recorded in schedule order.'
                      ? 'Сначала необходимо оплатить предыдущий платёж по графику.'
                      : path.includes('/payments') &&
                          body.message ===
                            'Installment contracts require schedule payments after prepayment.'
                        ? 'После предоплаты вносите платежи по графику рассрочки.'
                        : path.includes('/payments') &&
                            body.message ===
                              'A payment purpose is required for furniture and mattress contracts.'
                          ? 'Выберите назначение платежа.'
                          : path.includes('/payments') &&
                              body.message ===
                                'The required prepayment must be fully paid before additional or installment payments.'
                            ? 'Сначала полностью внесите обязательную предоплату.'
                            : path.includes('/payments') &&
                                body.message ===
                                  'Prepayment cannot exceed the remaining required prepayment.'
                              ? 'Сумма превышает остаток обязательной предоплаты.'
                              : 'Проверьте введённые данные и попробуйте ещё раз.',
      401:
        path === '/auth/login'
          ? 'Неверная электронная почта или пароль.'
          : 'Сеанс завершён. Войдите в систему снова.',
      403:
        typeof body.message === 'string' &&
        body.message.startsWith('Invalid request token.')
          ? 'Сеанс изменился. Обновите страницу и повторите действие.'
          : path === '/orders' && method === 'POST'
            ? 'Создавать заказы могут только дизайнер и администратор.'
            : 'У вас нет доступа к этому разделу.',
      404: 'Запрашиваемые данные не найдены.',
      409:
        path.startsWith('/blacklist/requests/') &&
        body.message === 'Заявка уже рассмотрена. Обновите список.'
          ? 'Заявка уже рассмотрена. Обновите список.'
          : path.startsWith('/orders') &&
              body.message === 'Customer is blacklisted.'
            ? 'Нельзя сохранить заказ: клиент находится в чёрном списке.'
            : path.startsWith('/orders') &&
                body.message ===
                  'Installment schedule cannot be changed after an installment payment.'
              ? 'После внесения первого платежа по рассрочке условия и график изменить нельзя.'
              : path.startsWith('/orders') &&
                  body.message === 'Installment schedule already exists.'
                ? 'График платежей уже сформирован.'
                : path.startsWith('/orders') &&
                    body.message ===
                      'Legacy payment history cannot be reconciled with the installment schedule.'
                  ? 'Историю платежей нельзя однозначно распределить по графику. Проверьте назначения и суммы платежей.'
                  : path === '/factory-settings'
                    ? 'Настройки уже изменены другим администратором. Загрузите актуальные настройки перед сохранением.'
                    : path.startsWith('/customers/') &&
                        body.message === 'Customer has linked orders.'
                      ? 'Нельзя удалить клиента, у которого есть заказы.'
                      : path.startsWith('/customers/') &&
                          body.message ===
                            'Customer has changed. Reload before editing.'
                        ? 'Клиент уже изменён другим сотрудником. Закройте форму, обновите список и откройте клиента снова.'
                        : path === '/showrooms'
                          ? 'Салон с таким кодом уже существует.'
                          : path.startsWith('/showrooms/')
                            ? 'Салон уже изменён другим администратором. Закройте форму, обновите список и откройте салон снова.'
                            : path.startsWith('/users') &&
                                body.message ===
                                  'Пользователь с такой почтой уже существует.'
                              ? 'Пользователь с такой электронной почтой уже существует.'
                              : path.startsWith('/users') &&
                                  body.message ===
                                    'Нельзя удалить пользователя, связанного с историей работы.'
                                ? 'Нельзя удалить пользователя, связанного с заказами, платежами или документами.'
                                : path.startsWith('/users') &&
                                    typeof body.message === 'string'
                                  ? body.message
                                  : path.startsWith('/orders') &&
                                      body.message ===
                                        'An order or contract with this number already exists.'
                                    ? 'Заказ с таким номером договора уже существует. Укажите другой номер.'
                                    : path.startsWith('/orders') &&
                                        body.message ===
                                          'Issued contracts cannot be deleted.'
                                      ? 'Нельзя удалить ранее сформированный договор. Его данные можно изменить и сформировать заново.'
                                      : path.startsWith('/orders')
                                        ? 'Заказ уже изменён другим сотрудником. Закройте форму, обновите список и откройте заказ снова.'
                                        : path.includes('/payments') &&
                                            body.message ===
                                              'The selected installment is already fully paid.'
                                          ? 'Выбранный платёж по графику уже полностью оплачен.'
                                          : path.includes('/payments') &&
                                              body.message ===
                                                'The required prepayment is already fully paid.'
                                            ? 'Обязательная предоплата уже полностью оплачена.'
                                            : 'Данные изменились. Обновите страницу и повторите действие.',
      413: path.startsWith('/mattresses')
        ? 'Данные каталога слишком велики. Максимальный размер запроса — 512 КиБ.'
        : 'Файл слишком большой. Максимальный размер — 50 МБ.',
      429: 'Слишком много запросов. Подождите минуту и попробуйте ещё раз.',
    };
    const catalogueMessages = [
      'Каталог уже изменён. Загрузите актуальные данные.',
      'Запись с таким названием или сочетанием характеристик уже существует.',
      'Выбранная серия или чехол не найдены.',
      'Размер и чехол повторяются в таблице цен.',
      'Цена должна быть больше нуля.',
      'Выберите матрас из каталога.',
      'Выбранный матрас больше недоступен. Обновите каталог и выберите другой вариант.',
      'Цена матраса изменилась. Обновите каталог и выберите вариант повторно.',
      'Цена сохранённого матраса недоступна для ручного изменения.',
    ];
    const catalogueMessage =
      (path.startsWith('/mattresses/') || path.startsWith('/orders')) &&
      [400, 409].includes(response.status) &&
      typeof body.message === 'string' &&
      catalogueMessages.includes(body.message)
        ? body.message
        : undefined;
    const templateMessage =
      path.startsWith('/contract-templates') &&
      [400, 404, 409].includes(response.status) &&
      typeof body.message === 'string' &&
      /^(Версия шаблона не найдена\.|Файл версии шаблона недоступен\.|Неизвестные переменные: |Не заполнены переменные: |Некорректный шаблон DOCX\.|Выберите файл DOCX |Настройки или шаблон изменились\.|Переменная уже изменена\.|Переменная с таким плейсхолдером |Переменная используется |Сначала сформируйте |Срок действия черновика |Не удалось сформировать тестовый PDF\.|Файл шаблона повреждён\.|Укажите значение переменной |Введите число: |Для нескольких строк |Черновик шаблона не найден\.|Переменная не найдена\.)/.test(
        body.message,
      )
        ? body.message
        : undefined;
    const documentMessage =
      path.startsWith('/contracts/') &&
      response.status === 409 &&
      body.message ===
        'Данные заказа изменились. Обновите список и проверьте договор заново.'
        ? body.message
        : undefined;
    const message =
      documentMessage ??
      templateMessage ??
      catalogueMessage ??
      messages[response.status] ??
      'Не удалось выполнить запрос. Попробуйте ещё раз позже.';
    // Refetch the token on the next mutation after session expiration or rotation in another tab.
    if (response.status === 403) csrfToken = undefined;
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return response.json().catch(() => {
    throw new ApiError(
      response.status,
      'Сервер вернул некорректный ответ. Попробуйте ещё раз.',
    );
  }) as Promise<T>;
}
