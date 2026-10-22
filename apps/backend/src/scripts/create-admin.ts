import 'reflect-metadata';
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline/promises';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from '../modules/users/users.dto';
import { UsersService } from '../modules/users/users.service';

async function main() {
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
  let email = process.env.ADMIN_EMAIL;
  let firstName = process.env.ADMIN_FIRST_NAME;
  let lastName = process.env.ADMIN_LAST_NAME;
  let middleName = process.env.ADMIN_MIDDLE_NAME;
  let password = process.env.ADMIN_PASSWORD;
  try {
    if (
      (!email || !firstName || !lastName || !password) &&
      !process.stdin.isTTY
    ) {
      throw new Error(
        'Run interactively or provide ADMIN_EMAIL, ADMIN_FIRST_NAME, ADMIN_LAST_NAME and ADMIN_PASSWORD.',
      );
    }
    email ??= await prompt.question('Admin email: ');
    lastName ??= await prompt.question('Admin last name: ');
    firstName ??= await prompt.question('Admin first name: ');
    if (process.stdin.isTTY)
      middleName ??= await prompt.question('Admin middle name (optional): ');
    if (!password) {
      process.stdout.write('Admin password (hidden): ');
      muted = true;
      password = await prompt.question('');
      muted = false;
      process.stdout.write('\n');
    }
  } finally {
    prompt.close();
  }
  const input = plainToInstance(CreateUserDto, {
    email,
    firstName,
    lastName,
    middleName,
    password,
    role: 'admin',
  });
  const errors = await validate(input);
  if (errors.length)
    throw new Error(
      errors
        .map((error) => Object.values(error.constraints ?? {}).join(', '))
        .join('; '),
    );
  const prisma = new PrismaService();
  try {
    if (await prisma.user.count({ where: { role: 'admin' } })) {
      throw new Error(
        'An admin already exists. Create additional accounts through the admin page.',
      );
    }
    await new UsersService(prisma).create(input);
    console.log('Initial admin created. You can now sign in.');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'Unable to create admin.',
  );
  process.exitCode = 1;
});
