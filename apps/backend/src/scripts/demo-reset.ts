import 'reflect-metadata';
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline/promises';
import { hash } from 'bcryptjs';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { addCalendarMonths } from '../common/installment-schedule';

const CONFIRMATION = 'УДАЛИТЬ ВСЕ ДАННЫЕ';
const MOSCOW_TIME_ZONE = 'Europe/Moscow';

const firstNames = [
  'Александр',
  'Михаил',
  'Дмитрий',
  'Андрей',
  'Алексей',
  'Иван',
  'Максим',
  'Сергей',
  'Анна',
  'Мария',
  'Елена',
  'Ольга',
  'Наталья',
  'Ирина',
  'Светлана',
  'Екатерина',
];
const lastNames = [
  'Иванов',
  'Петров',
  'Смирнов',
  'Кузнецов',
  'Попов',
  'Васильев',
  'Соколов',
  'Михайлов',
  'Новиков',
  'Фёдоров',
  'Морозов',
  'Волков',
];
const middleNames = [
  'Александрович',
  'Михайлович',
  'Сергеевич',
  'Андреевич',
  'Александровна',
  'Михайловна',
  'Сергеевна',
  'Андреевна',
];

function uuid(scope: number, index: number) {
  return `00000000-0000-4000-${(0x8000 + scope).toString(16)}-${index
    .toString(16)
    .padStart(12, '0')}`;
}

function moscowToday() {
  const values = new Intl.DateTimeFormat('en-CA', {
    timeZone: MOSCOW_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    values.find((value) => value.type === type)?.value;
  return new Date(
    `${part('year')}-${part('month')}-${part('day')}T00:00:00.000Z`,
  );
}

function daysBefore(today: Date, days: number, hour = 0) {
  const result = new Date(today);
  result.setUTCDate(result.getUTCDate() - days);
  result.setUTCHours(hour, 0, 0, 0);
  return result;
}

function customerSnapshot(
  customer: Prisma.CustomerCreateManyInput,
  address: string,
): Prisma.InputJsonValue {
  if (customer.type === 'legalEntity') {
    return {
      type: customer.type,
      id: customer.id,
      legalName: customer.legalName,
      inn: customer.inn,
      kpp: customer.kpp,
      ogrn: customer.ogrn,
      bik: customer.bik,
      settlementAccount: customer.settlementAccount,
      bankName: customer.bankName,
      directorName: customer.directorName,
      address,
    } as Prisma.InputJsonValue;
  }
  return {
    type: 'individual',
    id: customer.id,
    firstName: customer.firstName,
    lastName: customer.lastName,
    middleName: customer.middleName,
    phoneNumber: customer.phoneNumber,
    email: customer.email,
    passportNumber: customer.passportNumber,
    passportIssuedBy: customer.passportIssuedBy,
    address,
  } as Prisma.InputJsonValue;
}

function money(value: number | string | Prisma.Decimal) {
  return new Prisma.Decimal(value).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP,
  );
}

async function readOptions() {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) process.stdout.write(chunk);
      callback();
    },
  });
  const prompt = createInterface({
    input: process.stdin,
    output,
    terminal: Boolean(process.stdin.isTTY),
  });
  let email = process.env.DEMO_ADMIN_EMAIL?.trim().toLowerCase();
  let password = process.env.DEMO_PASSWORD;
  let confirmation = process.env.DEMO_RESET_CONFIRM;
  try {
    if ((!email || !password || !confirmation) && !process.stdin.isTTY) {
      throw new Error(
        'Use an interactive terminal or set DEMO_ADMIN_EMAIL, DEMO_PASSWORD and DEMO_RESET_CONFIRM.',
      );
    }
    if (!email) {
      email = (await prompt.question('Почта нового администра: '))
        .trim()
        .toLowerCase();
    }
    if (!password) {
      process.stdout.write('Пароль всех демо-сотрудников (ввод скрыт): ');
      muted = true;
      password = await prompt.question('');
      muted = false;
      process.stdout.write('\n');
    }
    if (!confirmation) {
      confirmation = await prompt.question(
        `Введите «${CONFIRMATION}» для подтверждения: `,
      );
    }
  } finally {
    prompt.close();
  }
  if (!email || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    throw new Error('Укажите корректную почту администра.');
  }
  if (
    ['designer.one@example.test', 'designer.two@example.test'].includes(email)
  ) {
    throw new Error(
      'Почта администра не должна совпадать с почтой демо-сотрудника.',
    );
  }
  const passwordBytes = Buffer.byteLength(password ?? '', 'utf8');
  if (passwordBytes < 8 || passwordBytes > 72) {
    throw new Error('Пароль должен занимать от 8 до 72 байт.');
  }
  if (confirmation !== CONFIRMATION) {
    throw new Error('Подтверждение не совпало. Данные не изменены.');
  }
  return { email, password: password as string };
}

async function resetDemoData(email: string, password: string) {
  const prisma = new PrismaService();
  const today = moscowToday();
  const passwordHash = await hash(password, 12);
  const employeeInputs = [
    {
      firstName: 'Алексей',
      lastName: 'Демонстрационный',
      middleName: 'Андреевич',
      email,
      passwordHash,
      role: 'admin',
    },
    {
      firstName: 'Мария',
      lastName: 'Волкова',
      middleName: 'Сергеевна',
      email: 'designer.one@example.test',
      passwordHash,
      role: 'designer',
    },
    {
      firstName: 'Иван',
      lastName: 'Петров',
      middleName: 'Александрович',
      email: 'designer.two@example.test',
      passwordHash,
      role: 'designer',
    },
  ] satisfies Prisma.UserCreateManyInput[];

  const showrooms = [
    [
      'MSK-01',
      'Салон на Ленинском',
      'Москва, Ленинский проспект, 45',
      '+74951001001',
    ],
    [
      'MSK-02',
      'Салон на Кутузовском',
      'Москва, Кутузовский проспект, 18',
      '+74951001002',
    ],
    [
      'SPB-01',
      'Салон на Невском',
      'Санкт-Петербург, Невский проспект, 72',
      '+78121001003',
    ],
    ['KZN-01', 'Салон на Баумана', 'Казань, улица Баумана, 31', '+78431001004'],
  ].map(([code, name, address, phoneNumber], index) => ({
    id: uuid(1, index + 1),
    code,
    name,
    address,
    phoneNumber,
    isActive: true,
    createdAt: daysBefore(today, 500 - index, 9),
    updatedAt: daysBefore(today, 500 - index, 9),
  })) satisfies Prisma.ShowroomCreateManyInput[];

  const customers: Prisma.CustomerCreateManyInput[] = [];
  for (let index = 0; index < 36; index += 1) {
    customers.push({
      id: uuid(2, index + 1),
      type: 'individual',
      firstName: firstNames[index % firstNames.length],
      lastName: lastNames[(index * 5) % lastNames.length],
      middleName: middleNames[index % middleNames.length],
      phoneNumber: `+79${String(100000000 + index * 7919).padStart(9, '0')}`,
      email: index % 3 === 0 ? `customer.${index + 1}@example.test` : null,
      passportNumber:
        index % 4 === 0 ? `${4500 + index} ${123456 + index}` : null,
      passportIssuedBy: index % 4 === 0 ? 'ГУ МВД России по г. Москве' : null,
      createdAt: daysBefore(today, 420 - index * 3, 10),
      updatedAt: daysBefore(today, 420 - index * 3, 10),
    });
  }
  for (let index = 0; index < 4; index += 1) {
    customers.push({
      id: uuid(2, 37 + index),
      type: 'legalEntity',
      legalName: `ООО «Демо-клиент ${index + 1}»`,
      inn: `770${String(1000000 + index).slice(-7)}`,
      kpp: `77010${String(index + 1).padStart(4, '0')}`,
      ogrn: `10277${String(10000000 + index).slice(-8)}`,
      bik: `044525${String(index + 1).padStart(3, '0')}`,
      settlementAccount: `40702810${String(100000000000 + index).slice(-12)}`,
      bankName: `Демо-банк ${index + 1}`,
      directorName: `${lastNames[index]} ${firstNames[index]} ${middleNames[index]}`,
      createdAt: daysBefore(today, 300 - index * 15, 10),
      updatedAt: daysBefore(today, 300 - index * 15, 10),
    });
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await tx.session.deleteMany();
        await tx.blacklistRequest.deleteMany();
        await tx.blacklistEntry.deleteMany();
        await tx.installmentPaymentAllocation.deleteMany();
        await tx.contractPayment.deleteMany({ where: { direction: 'refund' } });
        await tx.contractPayment.deleteMany();
        await tx.contractDocument.deleteMany();
        await tx.orderAttachment.deleteMany();
        await tx.order.deleteMany();
        await tx.customer.deleteMany();
        await tx.showroom.deleteMany();
        await tx.user.deleteMany();
        await tx.factorySettings.deleteMany();

        await tx.factorySettings.create({
          data: {
            id: 1,
            sellerLegalName: 'ООО «Мебельная фабрика Демо»',
            sellerDirectorName: 'Иванов Алексей Сергеевич',
            prepaymentPercent: money(70),
            installmentPrepaymentPercent: money(50),
            assemblyPercent: money(8),
            liftingPercent: money(1),
            installmentMaxValue: money(500000),
          },
        });
        await tx.user.createMany({ data: employeeInputs });
        const employees = await tx.user.findMany({
          select: { id: true, email: true, role: true },
          orderBy: { id: 'asc' },
        });
        const administrators = employees.filter(({ role }) => role === 'admin');
        const designers = employees.filter(({ role }) => role === 'designer');
        const creators = [...administrators, ...designers];
        await tx.showroom.createMany({ data: showrooms });
        await tx.customer.createMany({ data: customers });

        const orders: Prisma.OrderCreateManyInput[] = [];
        const contracts: Prisma.ContractCreateManyInput[] = [];
        const serviceLines: Prisma.ServiceContractLineCreateManyInput[] = [];
        const mattressDetails: Prisma.MattressContractDetailsCreateManyInput[] =
          [];
        const installmentPlans: Prisma.InstallmentPlanCreateManyInput[] = [];
        const scheduleItems: Prisma.InstallmentScheduleItemCreateManyInput[] =
          [];
        const paymentAllocations: Prisma.InstallmentPaymentAllocationCreateManyInput[] =
          [];
        const payments: Prisma.ContractPaymentCreateManyInput[] = [];
        const refunds: Prisma.ContractPaymentCreateManyInput[] = [];
        const sellerSnapshot = {
          legalName: 'ООО «Мебельная фабрика Демо»',
          directorName: 'Иванов Алексей Сергеевич',
        } satisfies Prisma.InputJsonValue;

        for (let index = 0; index < 72; index += 1) {
          const orderId = uuid(3, index + 1);
          const customer = customers[index % customers.length];
          const legal = customer.type === 'legalEntity';
          const hasFurniture = index % 6 !== 0;
          const installment = hasFurniture && !legal && index % 4 === 0;
          const orderDate = daysBefore(today, (index * 11) % 365, 0);
          const createdAt = daysBefore(today, (index * 11) % 365, 10);
          const number = `ДЕМО-${String(index + 1).padStart(4, '0')}`;
          const address = `${['Москва', 'Химки', 'Балашиха', 'Одинцово'][index % 4]}, ул. Демонстрационная, д. ${index + 1}`;
          const creator = creators[index % creators.length];
          const showroom = showrooms[index % showrooms.length];
          orders.push({
            id: orderId,
            address,
            floor: index % 12,
            elevator: ['none', 'passenger', 'freight'][index % 3],
            orderDate,
            deliveryDateFrom: new Date(orderDate.getTime() + 30 * 86400000),
            deliveryDateTo: new Date(
              orderDate.getTime() + (30 + (index % 8)) * 86400000,
            ),
            productionDays: 15 + (index % 31),
            createdAt,
            updatedAt: createdAt,
            createdById: creator.id,
            // Every order requires both assignments, including service-only orders.
            customerId: customer.id,
            showroomId: showroom.id,
          });
          const snapshot = customerSnapshot(customer, address);
          let furnitureId: string | undefined;
          if (hasFurniture) {
            furnitureId = uuid(4, index + 1);
            const total = money(85000 + (index % 12) * 27500 + index * 137);
            const prepayment = money(
              total.mul(legal || installment ? 0.5 : 0.7),
            );
            contracts.push({
              id: furnitureId,
              orderId,
              kind: 'furniture',
              number: legal
                ? `${number}/ЮР`
                : installment
                  ? `${number}/Р`
                  : number,
              contractDate: orderDate,
              totalAmount: total,
              requiredPrepayment: prepayment,
              paymentScheme: installment ? 'installment' : 'regular',
              customerSnapshot: snapshot,
              sellerSnapshot,
              createdAt,
              updatedAt: createdAt,
            });
            if (installment) {
              const period = 2 + (index % 7);
              const financed = money(total.minus(prepayment));
              const monthlyPayment = money(financed.div(period));
              installmentPlans.push({
                contractId: furnitureId,
                period,
                financedAmount: financed,
                monthlyPayment,
                firstPaymentDate: addCalendarMonths(orderDate, 1),
              });
              for (
                let scheduleIndex = 0;
                scheduleIndex < period;
                scheduleIndex += 1
              ) {
                scheduleItems.push({
                  id: uuid(13, index * 10 + scheduleIndex + 1),
                  contractId: furnitureId,
                  sequence: scheduleIndex + 1,
                  dueDate: addCalendarMonths(orderDate, scheduleIndex + 1),
                  amount:
                    scheduleIndex === period - 1
                      ? financed.minus(monthlyPayment.mul(period - 1))
                      : monthlyPayment,
                });
              }
              const hasActiveFullPrepayment =
                index % 3 !== 1 && index % 19 !== 0;
              if (index % 8 === 0 && hasActiveFullPrepayment) {
                const installmentReceiptId = uuid(14, index + 1);
                payments.push({
                  id: installmentReceiptId,
                  contractId: furnitureId,
                  amount: monthlyPayment,
                  direction: 'receipt',
                  receivedAt: addCalendarMonths(orderDate, 1),
                  method: 'QR-код',
                  purpose: 'Рассрочка',
                  recordedById: designers[index % designers.length].id,
                  createdAt: addCalendarMonths(orderDate, 1),
                });
                paymentAllocations.push({
                  paymentId: installmentReceiptId,
                  scheduleItemId: uuid(13, index * 10 + 1),
                  amount: monthlyPayment,
                  selected: true,
                });
              }
            }
            if (index % 3 !== 1) {
              const receiptId = uuid(8, index + 1);
              payments.push({
                id: receiptId,
                contractId: furnitureId,
                amount: prepayment,
                direction: 'receipt',
                receivedAt: new Date(createdAt.getTime() + 86400000),
                method: ['Банковская карта', 'QR-код', 'Наличные'][index % 3],
                purpose: 'Предоплата',
                recordedById: designers[index % designers.length].id,
                createdAt: new Date(createdAt.getTime() + 86400000),
              });
              if (index % 19 === 0) {
                refunds.push({
                  id: uuid(9, index + 1),
                  contractId: furnitureId,
                  amount: prepayment,
                  direction: 'refund',
                  receivedAt: new Date(createdAt.getTime() + 172800000),
                  purpose: 'Отмена платежа',
                  reversesId: receiptId,
                  recordedById: administrators[0].id,
                  createdAt: new Date(createdAt.getTime() + 172800000),
                });
              }
            }
          }
          const delivery = money(2500 + (index % 6) * 450);
          const assembly = hasFurniture
            ? money(6800 + (index % 8) * 850)
            : money(0);
          const lifting = money((index % 10) * 500);
          const serviceId = uuid(5, index + 1);
          contracts.push({
            id: serviceId,
            orderId,
            kind: 'services',
            number: legal ? `${number}/ЮР/У` : `${number}/У`,
            contractDate: orderDate,
            totalAmount: money(delivery.plus(assembly).plus(lifting)),
            requiredPrepayment: money(0),
            paymentScheme: 'regular',
            customerSnapshot: snapshot,
            sellerSnapshot,
            createdAt,
            updatedAt: createdAt,
          });
          [
            ['delivery', delivery],
            ['assembly', assembly],
            ['lifting', lifting],
          ].forEach(([kind, amount], lineIndex) => {
            serviceLines.push({
              id: uuid(6 + lineIndex, index + 1000),
              contractId: serviceId,
              kind: kind as 'delivery' | 'assembly' | 'lifting',
              quantity: 1,
              unitPrice: amount as Prisma.Decimal,
              lineTotal: amount as Prisma.Decimal,
            });
          });
          if (!legal && hasFurniture && index % 5 === 0) {
            const mattressId = uuid(10, index + 1);
            const quantity = 1 + (index % 2);
            const unitPrice = money(28000 + (index % 4) * 4000);
            const total = money(unitPrice.mul(quantity));
            contracts.push({
              id: mattressId,
              orderId,
              kind: 'mattress',
              sequence: 1,
              number: `${number}/М-1`,
              contractDate: orderDate,
              totalAmount: total,
              requiredPrepayment: money(total.mul(0.5)),
              paymentScheme: 'regular',
              customerSnapshot: snapshot,
              sellerSnapshot,
              createdAt,
              updatedAt: createdAt,
            });
            mattressDetails.push({
              contractId: mattressId,
              series: ['Комфорт', 'Премиум', 'Баланс'][index % 3],
              widthMm: [900, 1400, 1600, 1800][index % 4],
              lengthMm: 2000,
              cover: ['Трикотаж', 'Жаккард'][index % 2],
              quantity,
              unitPrice,
            });
          }
        }

        await tx.order.createMany({ data: orders });
        await tx.contract.createMany({ data: contracts });
        await tx.serviceContractLine.createMany({ data: serviceLines });
        await tx.mattressContractDetails.createMany({ data: mattressDetails });
        await tx.installmentPlan.createMany({ data: installmentPlans });
        await tx.installmentScheduleItem.createMany({ data: scheduleItems });
        await tx.contractPayment.createMany({ data: payments });
        await tx.contractPayment.createMany({ data: refunds });
        await tx.installmentPaymentAllocation.createMany({
          data: paymentAllocations,
        });
        await tx.blacklistEntry.createMany({
          data: [
            {
              id: uuid(12, 1),
              customerId: customers[0].id,
              lastName: customers[0].lastName!,
              firstName: customers[0].firstName!,
              middleName: customers[0].middleName,
              phoneNumber: customers[0].phoneNumber,
              address: orders[0].address,
              orderNumber: 'ДЕМО-0001',
              reason: 'Неоднократное нарушение условий договора.',
              createdById: administrators[0].id,
              createdAt: daysBefore(today, 3, 12),
            },
            {
              id: uuid(12, 2),
              lastName: 'Сидоров',
              firstName: 'Николай',
              middleName: 'Павлович',
              phoneNumber: '+79995554433',
              reason: 'Зафиксирована попытка мошенничества.',
              createdById: administrators[0].id,
              createdAt: daysBefore(today, 1, 15),
            },
          ],
        });
        await tx.blacklistRequest.createMany({
          data: [
            {
              id: uuid(13, 1),
              lastName: 'Петров',
              firstName: 'Иван',
              phoneNumber: '+79990000001',
              reason: 'Требуется проверка обстоятельств.',
              createdById: designers[0].id,
              createdAt: daysBefore(today, 1, 10),
            },
            {
              id: uuid(13, 2),
              customerId: customers[0].id,
              lastName: customers[0].lastName!,
              firstName: customers[0].firstName!,
              middleName: customers[0].middleName,
              phoneNumber: customers[0].phoneNumber,
              address: orders[0].address,
              orderNumber: 'ДЕМО-0001',
              reason: 'Неоднократное нарушение условий договора.',
              status: 'approved',
              createdById: designers[0].id,
              createdAt: daysBefore(today, 4, 10),
              reviewedById: administrators[0].id,
              reviewedAt: daysBefore(today, 3, 12),
              entryId: uuid(12, 1),
            },
            {
              id: uuid(13, 3),
              lastName: 'Кузнецов',
              firstName: 'Алексей',
              phoneNumber: '+79990000002',
              reason: 'Спорная ситуация при оплате.',
              status: 'rejected',
              createdById: designers[1].id,
              createdAt: daysBefore(today, 2, 10),
              reviewedById: administrators[0].id,
              reviewedAt: daysBefore(today, 1, 11),
              rejectionReason: 'Оснований для блокировки недостаточно.',
            },
          ],
        });
      },
      { timeout: 60000 },
    );
    console.log(
      `Готово: ${employeeInputs.length} сотрудников, ${showrooms.length} салона, ${customers.length} клиентов, 72 заказа и 2 записи ЧС, 3 заявки.`,
    );
    console.log(`Вход администра: ${email}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  if (process.env.PROMEBEL_DATABASE_CHANGES_APPROVED !== '1') {
    throw new Error(
      'Database approval is required. Run make db ACTION=reset after approval.',
    );
  }
  const { email, password } = await readOptions();
  await resetDemoData(email, password);
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Не удалось создать демо-данные.',
  );
  process.exitCode = 1;
});
