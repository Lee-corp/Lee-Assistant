import {
    Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  MessageEvent,
  Param,
  Post,
  Put,
  Query,
  Request,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  GetOpportunitiesFilters,
  OpportunityService,
  OpportunitySortField,
  OpportunitySource,
  SortOrder,
  SyncProgressEvent,
} from './opportunity.service';
import { AiExtractDto, AiCompileDto, AiChangesDto, AiConversationalExtractDto, CreateOpportunityDto, UpdateOpportunityDto } from '../../dto/opportunity.dto';
import { OpportunityAiService } from './opportunity-ai.service';

@Controller('opportunities')
export class OpportunityController {
  constructor(
    private readonly opportunityService: OpportunityService,
    private readonly opportunityAiService: OpportunityAiService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post('ai/conversational-extract')
  aiConversationalExtract(@Body() dto: AiConversationalExtractDto) {
    return this.opportunityAiService.conversationalExtract(dto.messages);
  }

  @UseGuards(JwtAuthGuard)
  @Post('ai/extract')
  aiExtract(@Body() dto: AiExtractDto) {
    return this.opportunityAiService.extractFields(dto.description);
  }

  @UseGuards(JwtAuthGuard)
  @Post('ai/compile')
  aiCompile(@Body() dto: AiCompileDto) {
    return this.opportunityAiService.compileConfirmation(dto.fields);
  }

  @UseGuards(JwtAuthGuard)
  @Post('ai/changes')
  aiChanges(@Body() dto: AiChangesDto) {
    return this.opportunityAiService.processChanges(dto.currentFields, dto.changeDescription);
  }

  @UseGuards(JwtAuthGuard)
  @Post('sync/start')
  async startSync(@Request() req): Promise<{ syncId: string }> {
    const userId = req.user.userId;
    return this.opportunityService.startAsyncSync(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('sync/last')
  async getLastSync(@Request() req) {
    return this.opportunityService.getLastSyncForUser(req.user.userId);
  }

  @Sse('sync/:syncId/progress')
  syncProgress(@Param('syncId') syncId: string): Observable<MessageEvent> {
    const subject = this.opportunityService.getSyncProgressStream(syncId);

    if (!subject) {
      throw new HttpException('Sync not found or already completed', HttpStatus.NOT_FOUND);
    }

    return subject.asObservable().pipe(
      map(
        (event: SyncProgressEvent) =>
          ({
            data: JSON.stringify(event),
          }) as MessageEvent
      )
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('sync/:syncId/status')
  async getSyncStatus(@Param('syncId') syncId: string) {
    const status = await this.opportunityService.getSyncStatus(syncId);
    if (!status) {
      throw new HttpException('Sync not found', HttpStatus.NOT_FOUND);
    }
    return status;
  }

  // Legacy sync endpoint
  @UseGuards(JwtAuthGuard)
  @Post('sync')
  sync(@Request() req) {
    const userId = req.user.userId;
    return this.opportunityService.syncWithSF(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('sf/:salesforceId')
  async getBySalesforceId(@Request() req, @Param('salesforceId') salesforceId: string) {
    const userId = req.user.userId;
    const opportunity = await this.opportunityService.getByUserAndSalesforceId(userId, salesforceId);
    if (!opportunity) {
      throw new HttpException('Opportunity not found', HttpStatus.NOT_FOUND);
    }
    return opportunity;
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@Request() req, @Body() createOpportunityDto: CreateOpportunityDto) {
    const userId = req.user.userId;
    return this.opportunityService.create(userId, createOpportunityDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  getOne(@Request() req, @Param('id') id: string) {
    const userId = req.user.userId;
    return this.opportunityService.getOpportunityByIdForUser(userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Put(':id')
  update(@Request() req, @Param('id') id: string, @Body() updateOpportunityDto: UpdateOpportunityDto) {
    const userId = req.user.userId;
    return this.opportunityService.update(userId, id, updateOpportunityDto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  delete(@Request() req, @Param('id') id: string) {
    const userId = req.user.userId;
    return this.opportunityService.delete(userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  getAll(
    @Request() req,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('onlyMine') onlyMine?: string,
    @Query('onlyClosed') onlyClosed?: string,
    @Query('onlyOpen') onlyOpen?: string,
    @Query('onlyWon') onlyWon?: string,
    @Query('onlyDiscussed') onlyDiscussed?: string,
    @Query('onlyModjoSynced') onlyModjoSynced?: string,
    @Query('onlyModjoCallsAvailable') onlyModjoCallsAvailable?: string,
    @Query('sortBy') sortBy?: OpportunitySortField,
    @Query('sortOrder') sortOrder?: SortOrder,
    @Query('source') source?: OpportunitySource
  ) {
    const userId = req.user.userId;

    const filters: GetOpportunitiesFilters = {
      cursor,
      limit: limit ? parseInt(limit, 10) : undefined,
      search,
      onlyMine: onlyMine === 'true',
      onlyClosed: onlyClosed === 'true',
      onlyOpen: onlyOpen === 'true',
      onlyWon: onlyWon === 'true',
      onlyDiscussed: onlyDiscussed === 'true',
      onlyModjoSynced: onlyModjoSynced === 'true',
      onlyModjoCallsAvailable: onlyModjoCallsAvailable === 'true',
      sortBy,
      sortOrder,
      source,
    };

    return this.opportunityService.getAllByUserId(userId, filters);
  }
}
