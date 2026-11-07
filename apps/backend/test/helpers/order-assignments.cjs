const { randomUUID } = require('node:crypto');

async function createOrderAssignments(prisma, suffix) {
  const customer = await prisma.customer.create({
    data: {
      id: randomUUID(),
      firstName: 'Тестовый',
      lastName: 'Покупатель',
      phoneNumber: '+79990000001',
    },
  });
  const showroom = await prisma.showroom.create({
    data: { id: randomUUID(), code: `TEST-${suffix}`, name: 'Тестовый салон' },
  });
  return { customerId: customer.id, showroomId: showroom.id };
}

async function deleteOrderAssignments(prisma, assignments) {
  if (!assignments) return;
  await prisma.customer.delete({ where: { id: assignments.customerId } });
  await prisma.showroom.delete({ where: { id: assignments.showroomId } });
}

module.exports = { createOrderAssignments, deleteOrderAssignments };
