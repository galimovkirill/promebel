import { MattressesModule } from './modules/mattresses/mattresses.module';
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SettingsModule } from './modules/settings/settings.module';
import { ShowroomsModule } from './modules/showrooms/showrooms.module';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { BlacklistModule } from './modules/blacklist/blacklist.module';
import { StatisticsModule } from './modules/statistics/statistics.module';

@Module({
  imports: [
    PrismaModule,
    MattressesModule,
    AuthModule,
    UsersModule,
    CustomersModule,
    DocumentsModule,
    OrdersModule,
    PaymentsModule,
    SettingsModule,
    ShowroomsModule,
    AttachmentsModule,
    BlacklistModule,
    StatisticsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
