import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocumentsModule } from '../documents/documents.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { AttachmentsModule } from '../attachments/attachments.module';

@Module({
  imports: [AuthModule, DocumentsModule, AttachmentsModule],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
