import {
  Body,
  Controller,
  Get,
  Inject,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { RolesGuard, SessionGuard } from '../auth/session.guard';
import {
  AssemblySettingsDto,
  FactorySettingsDto,
  LiftingSettingsDto,
  UpdateFactorySettingsDto,
  UpdateSellerSettingsDto,
} from './settings.dto';
import { SettingsService } from './settings.service';

@ApiTags('factory-settings')
@ApiCookieAuth('session')
@Controller('factory-settings')
@UseGuards(SessionGuard, RolesGuard)
export class SettingsController {
  constructor(
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  @Get()
  @ApiOkResponse({ type: FactorySettingsDto })
  get() {
    return this.settings.get();
  }

  @Get('assembly-percent')
  @ApiOkResponse({ type: AssemblySettingsDto })
  getAssemblyPercent() {
    return this.settings.getAssemblyPercent();
  }

  @Get('lifting-percent')
  @ApiOkResponse({ type: LiftingSettingsDto })
  getLiftingPercent() {
    return this.settings.getLiftingPercent();
  }

  @Patch()
  @Roles('admin')
  @ApiOkResponse({ type: FactorySettingsDto })
  update(@Body() input: UpdateFactorySettingsDto) {
    return this.settings.update(input);
  }
  @Patch('seller')
  @Roles('admin')
  @ApiOkResponse({ type: FactorySettingsDto })
  updateSeller(@Body() input: UpdateSellerSettingsDto) {
    return this.settings.updateSeller(input);
  }
}
