# Заказы

> The contract aggregate is the source of truth for contractual numbers, amounts, payment terms and service lines. The API keeps the established flat response fields for client compatibility, but derives them from furniture and services contracts. Approved migration `202610180001_order_contract_cleanup` verifies aggregate parity and removes the duplicated order columns. See [order and contract aggregate](proposals/order-contract-aggregate.md).

Document generation supports seven independent templates: mandatory, standard furniture, installment furniture, mattress, individual services, legal-entity furniture and legal-entity services. `ОБЯЗАТЕЛЬНО К ЛЮБОМУ ДОГОВОРУ` is a separate versioned document and is never embedded in another contract. It uses the furniture contract as its base when one exists, otherwise the order's services contract. Administrators and designers can generate a document by choosing it from the order's download list; every authenticated employee can download a current stored PDF. Main and mandatory documents have independent revision sequences. Editable sources are stored in `apps/backend/templates`: the backend reads the selected DOCX, replaces `{{ placeholder }}` values, and converts the populated document to PDF with LibreOffice Writer. Template changes affect only PDFs generated afterwards; previous immutable revisions remain unchanged. Material order edits make both document variants current only after an administrator or designer generates new revisions.

Статус, назначения сотрудников и дата/время установки удалены из интерфейса, API и рабочей БД согласованной миграцией 10.10.2026. Создатель заказа хранится отдельно как неизменяемая обязательная связь с сотрудником: это аудит создания, а не назначение ответственного дизайнера. Точный SQL хранится в файле миграции, а сведения о применении и резервной копии — в [журнале миграций](history/migrations.md).

The API returns order lists and mutation results; `GET /api/v1/orders/:id`
has been removed. Unused response fields were removed: order `servicesCost`,
`createdAt`, `updatedAt` and `installmentFirstPaymentDate`; contract `sequence`,
`contractDate`, `balance` and `serviceLines`; nested installment-plan `period`,
`financedAmount` and `monthlyPayment`; and order-showroom `address`. Latest-PDF
`revision`, `templateVersion` and `generatedAt` are exposed again for document
identification, alongside its ID. Order-level installment terms,
calendar schedules, document identity/readiness and optimistic `version` remain.
Persistence still retains contract dates, versions, audit timestamps and document
revision metadata. Both document-generation POST endpoints return `204` with no
body; downloading the latest PDF uses the existing GET endpoints.

The order's document list distinguishes «Сформировать PDF», «Скачать PDF» and
«Создать новую редакцию». Generation shows a review of the contract number,
customer, amount and prepayment before creating/downloading the PDF. A stored
document shows its revision, generation date in Moscow time and expandable
template identifier. When a material order edit clears readiness but preserves
the previous PDF, the list warns that data changed and offers a separate
«Скачать сохранённый PDF» action without generating another revision. Generation
permissions and existing document endpoints are unchanged.

Before generation, read-only `GET /api/v1/contracts/:id/documents/check` (or
`documents/mandatory/check`) returns the customer name saved in the contract,
amounts, order version and warnings for missing fields used by the selected
template. Warnings preserve zero values and do not make optional passports,
email or delivery fields mandatory. The review links to order fields and the
customer list, explaining that customer-card edits require saving the order to
refresh its contractual snapshot. Only admins see template/shared-value links.

Both generation POST bodies accept optional integer `expectedOrderVersion`
from 0 to 2147483647. The UI submits the preflight version. A mismatch before
conversion or under a short order-row lock in the existing persistence
transaction returns 409 without a new revision; a PDF prepared before the
conflict is deleted. The lock is not held during conversion, order versions are
not incremented by this check, and saved PDFs are unchanged. Old empty-body
clients remain compatible. Conflict recovery refreshes data and requires a new
review/confirmation; it never automatically repeats generation.

Order comments are optional (`orders.comment`, nullable `TEXT`). Create/update APIs
accept `comment` as text up to 5,000 characters or `null`; surrounding whitespace
is trimmed and blank text becomes `NULL`. Omitting it on PATCH preserves the
saved value. List and mutation responses include `comment`. The «Заказ» tab has
a multiline «Комментарий» field in both creation and editing forms.

## Интерфейс и права

Весь интерфейс CRM — на русском: подписи, сообщения, ошибки и средства доступности. Числа отображаются в `ru-RU`. Сырые сообщения сервера не показываются пользователю.

Страница `/orders` доступна обеим поддерживаемым ролям сотрудников. Все сотрудники могут просматривать и редактировать заказы и выбирать/создавать заказчиков. Создавать заказы могут администратор и дизайнер; удалять — только администратор. Права проверяются в интерфейсе и API; управление пользователями остаётся у администратора. См. [матрицу прав](roles.md).

Таблица с серверной пагинацией использует общий BASE договоров как публичный
номер агрегата. Отдельного номера и поля `orders.number` у заказа нет. Таблица
содержит:

1. Базовый номер договора.
2. Дата оформления.
3. Имя сотрудника, создавшего заказ.
4. Стоимость заказа.
5. Оплаченная сумма.
6. Действия — компактные иконки редактирования, платежей, договоров и удаления с русскими подсказками.

Строку заказа можно раскрыть отдельной кнопкой. В подробностях отображаются
заказчик, салон и создатель, параметры доставки, разбивка стоимости и оплаты,
условия рассрочки, состав и суммы всех договоров заказа, а также сгруппированная
по договорам история платежей.

Поле «Тип изделия» обязательно при создании и редактировании любого заказа:
«Корпусная мебель» (`cabinetFurniture`) или «Кровать» (`bed`). Значение по
умолчанию не выбирается. API требует `productType` в POST и PATCH; в ответах
исторических заказов оно может быть `null` до первого редактирования.
В раскрытых подробностях строки таблицы отображается «Тип изделия»; для
исторических заказов без значения — «Не указан».

Форма создания/редактирования содержит вкладки «Клиент», «Заказ» и «Матрасы».
На вкладке заказа находятся базовый номер договора, изменяемая дата оформления,
необязательный мебельный договор, стоимость доставки, сборки и подъёма, а также
необязательные адрес, этаж и лифт. Для мебельного договора дополнительно нужны
срок изготовления, стоимость изделия и условия предоплаты. Статуса, технолога,
дизайнера и даты/времени установки в форме, таблице и контракте API нет.

Базовый номер договора, дата, доставка и сборка обязательны в форме создания;
подъём по умолчанию равен 0. Стоимость изделия и предоплата обязательны только
при выбранном мебельном договоре. Плейсхолдер номера — «Например, НШ2801».
Пробелы по краям удаляются, регистр сохраняется. Для физического лица сервер
добавляет к мебельному договору `/Р` при рассрочке, а для юридического лица —
`/ЮР`; договор услуг получает `/У` после соответствующего базового суффикса.
Форма показывает итоговый номер заранее. Каждый итоговый номер уникален и не
длиннее 255 символов. При дубликате API отвечает 409, форма показывает русскую
ошибку и сохраняет введённые данные.

Поля стоимости группируют разряды точками и используют запятую для копеек: `500000` → `500.000`, `125000,50` → `125.000,50`. В таблице цены отображаются как рубли в `ru-RU`. У исторических заказов неизвестная цена изделия остаётся NULL и отображается как «Не указана»; при редактировании её можно оставить незаполненной.

При создании заказа стоимость сборки автоматически рассчитывается как стоимость изделия × `factory_settings.assembly_percent` / 100 и округляется до копеек. Любой ручной ввод в поле сборки, включая очистку или ввод 0, отключает пересчёт до открытия новой формы создания. Ошибка сохранения и создание заказчика сохраняют этот выбор. При редактировании существующего заказа автоматического пересчёта нет. Если процент не задан, сборка вводится вручную; при ошибке загрузки показаны русское пояснение и кнопка повторной загрузки.

Стоимость подъёма рассчитывается аналогично из `factory_settings.lifting_percent` (по умолчанию 1%). Ручное изменение или очистка подъёма отключает только его автоматический пересчёт; режимы сборки и подъёма независимы.

Внизу вкладки «Заказ» после разделителя находится блок оплаты. При создании предоплата автоматически рассчитывается из стоимости изделия и `factory_settings.prepayment_percent`, а при выбранной рассрочке — из `factory_settings.installment_prepayment_percent`, с округлением до копеек. Пользователь может увеличить предоплату, но не уменьшить её ниже рассчитанного минимума и не превысить стоимость изделия. «Доплата» доступна только для чтения и вычисляется как стоимость изделия минус предоплата. В БД хранится только обязательная предоплата; историческим заказам миграция устанавливает `0.00`.

Для нового заказа в рассрочку сервер формирует неизменяемый график на сумму
`productCost - prepayment`. Дата первого платежа равна дате оформления плюс
один календарный месяц; следующие даты рассчитываются от исходного дня месяца,
а для короткого месяца используется его последний день. Последняя сумма
устраняет копеечную погрешность округления. После первого платежа с назначением
«Рассрочка» дата заказа, стоимость изделия, предоплата, схема и срок рассрочки
не изменяются. Исторический график без даты однократно
формирует администратор или дизайнер.

Для юридического лица рассрочка и матрасы недоступны. Предоплата мебельного
договора выбирается как 50% или 100% стоимости изделия. Номер такого договора
оканчивается на `/ЮР`, а отдельного договора услуг — на `/ЮР/У`.

На вкладке «Матрасы» физического лица можно добавить несколько договоров. Для
каждого выбираются серия, модель, ширина, длина и чехол из активного каталога.
Можно выбрать только существующие сочетания; цена за единицу подставляется
автоматически и недоступна для ручного изменения. Пользователь задаёт количество
и обязательную предоплату. Описание модели показывается рядом с выбором.
Смена серии, модели или размера сбрасывает зависимые поля и цену.
Сбой загрузки каталога позволяет повторить запрос, не теряя заказ.
Если цена изменилась до сохранения, сервер возвращает 409: форма автоматически
обновляет каталог, после чего нужно явно применить актуальную цену. Отдельной
кнопки обновления каталога в форме нет; при сбое загрузки доступна кнопка повтора. Архивный вариант добавить нельзя.
В договор сохраняются ссылка на вариант и снимок названия серии, модели,
описания, размеров, чехла и цены. Изменения каталога не меняют сохранённый снимок.
Исторические договоры без каталожной ссылки сохраняют прежние данные и показывают
их только для чтения в форме; заменить матрас можно выбором из каталога.
Повторный выбор сохранённого варианта возвращает согласованные характеристики
и цену. Кнопка «Оставить сохранённый матрас» отменяет замену без потери других
правок, количества и предоплаты. Если при обновлении каталога выбранный вариант
или его серия, модель либо чехол стали недоступны, форма сбрасывает только
недоступный выбор и зависимые характеристики; количество, предоплата и другие
строки сохраняются. Сохранённые договорные характеристики от этого не меняются.
При удалении варианта очищается только ссылка, а договор и его снимок остаются. Одинаковые позиции объединяются в один
договор с количеством; разные характеристики образуют отдельные договоры с
номерами `BASE/М-1`, `BASE/М-2` и далее. Рассрочка для матрасов недоступна.
Мебельный договор можно не добавлять: допустим заказ только на услуги или на
матрасы и услуги.

Историю фактических платежей по каждому договору могут просматривать все вошедшие сотрудники. Создавать платежи могут только администраторы и дизайнеры. Платёж дизайнера автоматически закрепляется за ним; администратор обязан выбрать принявшего оплату администратора или дизайнера из полного списка. В истории отображается этот сотрудник. «Способ оплаты» принимает только значения «Наличные», «Безналичные», «QR-код». Для договоров изделия и матраса «Назначение платежа» обязательно и в интерфейсе, и в API. Для обычных договоров доступны значения «Предоплата» и «Доплата»; для изделия в рассрочку после формирования графика — «Предоплата» и «Рассрочка». Пока обязательная предоплата не внесена полностью, выбрать можно только «Предоплату»; несколько её частичных платежей допустимы. При выборе «Предоплаты» форма подставляет её оставшуюся обязательную сумму и показывает этот остаток под полем суммы; сумму можно уменьшить для частичной оплаты, но нельзя превысить остаток. После полной оплаты обязательной предоплаты выбрать её повторно нельзя. Обычный договор принимает «Доплату», а договор рассрочки — только платежи «Рассрочка» по графику; «Доплата» для него отклоняется, чтобы остатки договора и графика не расходились. Для рассрочки форма автоматически подставляет первый незакрытый платёж как заблокированное поле с порядковым номером и датой. Пропустить предыдущий платёж нельзя, а сумма не может быть меньше его текущего остатка. Сумма сначала закрывает этот месяц, затем распределяет превышение от последнего незакрытого месяца к более ранним. Один фактический платёж связан только с автоматически выбранной датой, а внутренние распределения сохраняются отдельно. При формировании графика для исторической рассрочки платежи «Доплата» распределяются по нему по тем же правилам; неоднозначная история отклоняется без частичной записи. API проверяет порядок, минимальную сумму, полную оплату предоплаты, назначение, договор, график и общий остаток транзакционно. Для договора услуг поле назначения скрыто, а сервер сохраняет значение «Оплата». Для остальных ролей окно платежей доступно только для чтения.

Платежи не содержат произвольного текстового примечания. История
показывает только сумму, дату и время, способ, назначение и принявшего оплату
сотрудника.

`GET /api/v1/factory-settings/assembly-percent` доступен всем вошедшим сотрудникам независимо от роли и возвращает только `assemblyPercent`. Полные настройки также могут читать все сотрудники через `GET /api/v1/factory-settings`; страница настроек и их изменение доступны только администратору. Настройки и существующие заказы при расчёте не изменяются.

`GET /api/v1/factory-settings/lifting-percent` доступен тем же сотрудникам и возвращает `liftingPercent`.

Дата оформления (`orderDate`) передаётся как `YYYY-MM-DD` и хранится в `DATE`, без часового пояса. При каждом открытии новой формы используется текущая дата по Москве; подъём по умолчанию 0. Таблица показывает `DD.MM.YYYY` независимо от часового пояса браузера. При редактировании используется сохранённая дата; технический `created_at` не меняется.

Срок изготовления (`productionDays`) хранится в заказе как целое число рабочих дней от 1 до 365. Новым и существующим заказам по умолчанию устанавливается 25. Поле можно изменить при создании и редактировании; сохранённое значение подставляется в стандартный договор на изделие, договор рассрочки и договор на изделие для юридического лица. Ранее сформированные PDF не изменяются.

## Заказчик

Салон оформления обязателен для каждого заказа. При создании поле `showroomId`
обязательно; при редактировании отсутствие поля сохраняет текущую связь, а NULL
и пустое значение отклоняются. Для нового назначения
сервер принимает только работающий салон; уже выбранный архивный салон
сохраняется в истории заказа, пока сотрудник не изменит его вручную. Все
вошедшие сотрудники могут читать справочник салонов, а создавать, изменять и
архивировать салоны может только администратор.

Общая форма клиента поддерживает физическое или юридическое лицо. Для
физического лица она содержит необязательные паспортные поля «Серия и номер
паспорта» (32 символа) и «Кем выдан» (255 символов). Для юридического лица она
показывает обязательные регистрационные и банковские реквизиты. Подробные
правила описаны в [документации клиентов](clients.md).

Обязательное поле «Покупатель» поддерживает поиск по ФИО, телефону, электронной
почте, наименованию и реквизитам юридического лица. Кнопка «Создать заказчика»
внутри списка открывает общую форму клиента. Для физического лица имя, фамилия
и телефон обязательны; телефон вводится по российской маске
`+7 (XXX) XXX-XX-XX` и сохраняется как `+7XXXXXXXXXX`. Для юридического лица
обязательны реквизиты, перечисленные в
[документации клиентов](clients.md).

После создания заказчик выбирается автоматически; черновик заказа сохраняется. Отмена и ошибки не сбрасывают данные заказа. Созданный заказчик хранится отдельно, даже если создание заказа затем отменено. Адрес, этаж и лифт находятся в форме заказа, отдельно от заказчика. «Адрес»
ограничен 1000 символами; «Этаж» — целое число, включая 0 и отрицательные
значения; «Лифт» — «Нет», «Грузовой», «Не грузовой» или неизвестное значение.
Пустые значения передаются как NULL. Выбор и создание заказчика сохраняют
сведения доставки в черновике заказа. Поля перенесены в контракт API заказа;
хранение реализовано в модели Order. Согласованная миграция
`202610100005_order_delivery_details` копирует текущие сведения клиента в каждый
связанный заказ, затем удаляет эти поля клиента. У заказов без клиента остаются
NULL. PATCH без полей доставки сохраняет их; явный NULL очищает. Реализация и
проверки во временных базах были согласованы и выполнены. Миграция применена к
рабочей БД; её журнал повторно проверен чтением 20.10.2026. См. [описание переноса](proposals/order-delivery-details.md) и [журнал миграций](history/migrations.md).

## Редактирование и удаление

Редактирование открывает заполненную форму с кнопкой «Сохранить изменения». Идентификатор и дата создания сохраняются. Каждое сохранение увеличивает `version`; если версия уже изменилась, API возвращает 409 без перезаписи. Форма просит закрыть окно, обновить список и открыть заказ снова. При ошибке введённые значения сохраняются.

Удаление доступно только администратору. Подтверждение содержит номер договора; отмена сохраняет заказ, ошибка оставляет окно открытым для повторной попытки. Восстановление через интерфейс не предусмотрено.

## Файлы заказа

Все вошедшие сотрудники могут просматривать, прикреплять, переименовывать и
скачивать файлы заказа. В таблице заказов действие «Файлы заказа» открывает
отдельное окно со списком файлов, именем загрузившего сотрудника, размером и
датой загрузки. При загрузке сотрудник задаёт отображаемое название; по
умолчанию форма подставляет исходное имя без расширения. Переименование меняет
только отображаемое название и не перезаписывает содержимое файла.

Поддерживаются произвольные форматы размером до 50 МБ. Файлы всегда выдаются
как вложения для скачивания и не исполняются и не отображаются внутри CRM.
Исходное имя и расширение сохраняются отдельно, поэтому скачиваемый файл
получает отображаемое название с исходным расширением. Метаданные находятся в
`order_attachments`, а содержимое — вне PostgreSQL под
`ATTACHMENT_STORAGE_DIR`. Физические имена формируются сервером, целостность
проверяется по SHA-256. При удалении заказа его метаданные и физические файлы
удаляются вместе с ним. Удаление отдельного файла в текущей версии не
предусмотрено.

## API и хранение

Все маршруты требуют авторизации; изменяющие запросы также требуют CSRF-токен.

| Маршрут                                                    | Назначение                              |
| ---------------------------------------------------------- | --------------------------------------- |
| `GET /api/v1/orders`                                       | Список с пагинацией                     |
| `GET /api/v1/orders/filter-options`                        | Салоны и создатели для фильтров         |
| `POST /api/v1/orders`                                      | Создание администратором или дизайнером |
| `PATCH /api/v1/orders/:id`                                 | Сохранение с текущей `version`          |
| `DELETE /api/v1/orders/:id`                                | Удаление администратором, ответ 204     |
| `GET /api/v1/orders/:id/attachments`                       | Список файлов заказа                    |
| `POST /api/v1/orders/:id/attachments`                      | Загрузка файла до 50 МБ                 |
| `PATCH /api/v1/orders/:id/attachments/:attachmentId`       | Переименование файла                    |
| `GET /api/v1/orders/:id/attachments/:attachmentId/content` | Скачивание файла                        |
| `GET /api/v1/customers?search=…`                           | Поиск заказчиков, до 50 результатов     |
| `POST /api/v1/customers`                                   | Создание заказчика любым сотрудником    |
| `GET /api/v1/contracts/:contractId/payments`               | История платежей по договору            |
| `POST /api/v1/contracts/:contractId/payments`              | Платёж администратора или дизайнера     |
| `GET /api/v1/showrooms`                                    | Список салонов для выбора               |

Маршрут поиска назначаемых сотрудников `/orders/assignees` удалён. Запросы с полями `status`, `designerId`, `techId`, `installationAt` отклоняются с кодом 400. Старые открытые формы потребуется обновить после развёртывания.

Список заказов поддерживает фильтры `number` (частичное совпадение номера
любого договора без учёта регистра), `customerId` (точный идентификатор
заказчика, выбранного в выпадающем списке с поиском по ФИО физического лица или
наименованию юридического лица),
`showroomId`, `createdById`, `hasInstallment` (`true` или `false`),
`orderDateFrom` и `orderDateTo` (границы
включительно, формат `YYYY-MM-DD`), а также `installmentPaymentDateFrom` и
`installmentPaymentDateTo`. Последняя пара выбирает заказы с рассрочкой, у
которых хотя бы один ещё не полностью оплаченный плановый платёж имеет дату в
указанном включительном диапазоне. Частично оплаченный платёж остаётся в
выборке, полностью оплаченный исключается. Варианты фильтров содержат только салоны и создателей, уже
связанные с заказами; email сотрудников не возвращается.

Каждый заказ имеет обязательного неизменяемого создателя `createdBy`. При создании сервер использует сотрудника из авторизованной сессии и не принимает идентификатор создателя от клиента. API возвращает только идентификатор, имя и роль создателя, без email. Миграция существующих заказов назначает им сотрудника с минимальным ID; новые записи без `created_by_id` запрещены ограничением базы данных.

Суммы хранятся как `NUMERIC(12,2)` в договорах, строках услуг, заказе и плане рассрочки
и передаются десятичными строками: `productCost`, `prepayment`, `deliveryCost`,
`assemblyCost`, `liftingCost`, `installmentSum`, `installmentMonthlyPayment`, а
также `unitPrice` и `requiredPrepayment` для матрасов. Диапазон — от 0 до
9 999 999 999,99 ₽; более двух знаков после запятой отклоняются без округления.
Плоские финансовые поля ответа вычисляются из агрегата договоров.
`liftingCost` хранится в `orders.lifting_cost` и показывается только в форме
создания/редактирования и раскрытых деталях заказа. Это справочное значение:
оно не входит в договоры, итоговую стоимость, остатки, статистику и цены в документах.
Исторические платежи сохраняются; после уменьшения старых договоров избыток
показывается как переплата. Стоимость услуг равна
доставке плюс сборке; подъём в неё не входит. Отдельное поле ответа
`servicesCost` удалено. Доплата вычисляется как
`productCost - prepayment`; для рассрочки это значение хранится в
`installment_plans.financed_amount`.

Installment orders require `installmentPeriod` from 2 through 8 months. The server calculates and stores `installmentSum = productCost - prepayment` and `installmentMonthlyPayment = installmentSum / installmentPeriod` in the furniture contract's installment plan, rounding the monthly payment half-up to kopecks. The installment sum must not exceed `factory_settings.installment_max_value`; a zero setting disables this upper limit. Database constraints verify both calculations. Regular furniture contracts have no installment plan.

`installmentPlan.firstPaymentDate` and `installmentPlan.schedule` expose the
generated calendar. Each row contains its original amount, allocated
receipts, balance, latest receipt timestamp and status. Status values
are `upcoming`, `partial`, `due_today`, `overdue` and `paid`. A past-due
installment with any remaining balance is `overdue`, including when it was
partially paid.
The expanded order details render the same data in Russian. Payment creation
uses `installmentScheduleItemId` only when `purpose` is `Рассрочка`.

POST без новых полей получает текущую московскую дату, срок изготовления 25 рабочих дней и подъём 0. PATCH без `orderDate`/`productionDays`/`liftingCost` сохраняет их. Невозможные даты, дата со временем, NULL и срок изготовления вне диапазона 1–365 отклоняются. Миграция `202610100003_order_date_lifting_customer_passport` старым заказам устанавливает дату из `created_at` по Москве и подъём 0, клиентам добавляет nullable паспортные поля. См. [журнал миграций](history/migrations.md).

Связи `orders.customer_id` и `orders.showroom_id` обязательны и защищены NOT NULL и внешними ключами. API всегда возвращает `customer` и `showroom`. При создании обязательны `customerId` и `showroomId`; явный NULL, пустая строка и некорректный UUID отклоняются. Отсутствие поля при редактировании сохраняет связь. Сервер проверяет существование заказчика. Идентификаторы заказов и заказчиков хранятся как нативные UUID PostgreSQL. Мебельный договор необязателен; если он выбран, его номер и стоимость изделия обязательны. Договор услуг создаётся для каждого заказа.

Ранее применённые миграции остаются неизменными. Согласованная миграция `202610100001_order_fields_removal` удалила четыре столбца вместе с относящимися к ним ограничениями/индексами. Значения удалённых столбцов сохранены в резервной копии и отдельном CSV. Остальные данные проверены и сохранены.

## Проверка

`make verify` проверяет интерфейс без БД: все пять ролей, отсутствие удалённых полей, создание/редактирование, цены и суммы, уникальность, рассрочку, компактные действия, ошибки и заказчиков на desktop/mobile с языком браузера `en-US`. Проверки API и миграций во временных базах требуют явного согласования пользователя до запуска соответствующей команды Make. См. [workflow](workflow.md).

Delivery date range (`deliveryDateFrom`, `deliveryDateTo`) belongs to the order.
Both endpoints are required on creation and serialized as `YYYY-MM-DD` calendar
dates without a timezone. The end may equal the start but cannot precede it.
PATCH omission preserves the stored endpoint; NULL is rejected. The order tab
places the required «Дата доставки» range beside «Стоимость доставки» in a
two-column desktop grid, stacking on mobile. The table shows the formatted
range after «К оплате». Existing orders receive order date +30 to +37 calendar
days through migration `202611070001_order_delivery_range`; these are provisional
backfill values, not a calculated delivery commitment. Existing generated
contract documents are unchanged.

The delivery-date filter accepts optional `deliveryDateFrom` and `deliveryDateTo`
query parameters (`YYYY-MM-DD`). It matches inclusive overlap: the order's end
must be on/after the filter start, and its start must be on/before the filter
end. Either API boundary may be omitted; a reversed or invalid range is rejected.
The Russian «Дата доставки» range control combines with other filters, counts
as one active filter, and resets together with them. Filtering uses the existing
columns in both standard and unpaid-installment queries; no schema, index or
data changes are needed.
