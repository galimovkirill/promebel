import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RolesGuard, SessionGuard } from './session.guard';
import { SessionStoreService } from './session-store.service';

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 5 }])],
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, RolesGuard, SessionStoreService],
  exports: [SessionGuard, RolesGuard],
})
export class AuthModule {}
