import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../common/roles';
import { SessionGuard, RolesGuard } from '../auth/session.guard';
import type { AuthenticatedRequest } from '../auth/session.types';
import { MattressesService } from './mattresses.service';
import {
  CatalogueEntryInputDto,
  UpdateCatalogueEntryDto,
  MattressModelInputDto,
  UpdateMattressModelDto,
  MattressCatalogueDto,
} from './mattresses.dto';

@ApiTags('mattresses')
@ApiCookieAuth('session')
@Controller('mattresses')
@UseGuards(SessionGuard, RolesGuard)
export class MattressesController {
  constructor(
    @Inject(MattressesService) private readonly mattresses: MattressesService,
  ) {}

  @Get()
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  @ApiOkResponse({ type: MattressCatalogueDto })
  get(
    @Req() req: AuthenticatedRequest,
    @Query('includeArchived', new ParseBoolPipe({ optional: true }))
    includeArchived?: unknown,
  ) {
    if (includeArchived && req.currentUser?.role !== 'admin')
      throw new ForbiddenException(
        'Архив каталога доступен только администратору.',
      );
    return this.mattresses.get(includeArchived === true);
  }

  @Post('series')
  @Roles('admin')
  @ApiCreatedResponse({ type: MattressCatalogueDto })
  createSeries(@Body() input: CatalogueEntryInputDto) {
    return this.mattresses.createEntry('series', input);
  }
  @Patch('series/:id')
  @Roles('admin')
  @ApiOkResponse({ type: MattressCatalogueDto })
  updateSeries(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: UpdateCatalogueEntryDto,
  ) {
    return this.mattresses.updateEntry('series', id, input);
  }
  @Post('covers')
  @Roles('admin')
  @ApiCreatedResponse({ type: MattressCatalogueDto })
  createCover(@Body() input: CatalogueEntryInputDto) {
    return this.mattresses.createEntry('covers', input);
  }
  @Patch('covers/:id')
  @Roles('admin')
  @ApiOkResponse({ type: MattressCatalogueDto })
  updateCover(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: UpdateCatalogueEntryDto,
  ) {
    return this.mattresses.updateEntry('covers', id, input);
  }
  @Post('models')
  @ApiResponse({
    status: 413,
    description: 'Размер JSON-запроса превышает 512 КиБ.',
  })
  @Roles('admin')
  @ApiCreatedResponse({ type: MattressCatalogueDto })
  createModel(@Body() input: MattressModelInputDto) {
    return this.mattresses.saveModel(input);
  }
  @Patch('models/:id')
  @ApiResponse({
    status: 413,
    description: 'Размер JSON-запроса превышает 512 КиБ.',
  })
  @Roles('admin')
  @ApiOkResponse({ type: MattressCatalogueDto })
  updateModel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() input: UpdateMattressModelDto,
  ) {
    return this.mattresses.saveModel(input, id);
  }
}
