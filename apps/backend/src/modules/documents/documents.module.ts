import { ContractTemplatesController } from './contract-templates.controller';
import { ContractTemplatesService } from './contract-templates.service';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DocumentStorageService } from './document-storage.service';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';

@Module({
  imports: [AuthModule],
  controllers: [DocumentsController, ContractTemplatesController],
  providers: [
    DocumentsService,
    DocumentStorageService,
    ContractTemplatesService,
  ],
  exports: [DocumentStorageService],
})
export class DocumentsModule {}
