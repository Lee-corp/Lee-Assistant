import { Controller, Get, Post, Query, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { GetOpportunitiesFilters, OpportunityService, OpportunitySortField, SortOrder } from './opportunity.service';

@Controller('opportunities')
export class OpportunityController {
  constructor(private readonly opportunityService: OpportunityService) {}

  @UseGuards(JwtAuthGuard)
  @Post('sync')
  sync(@Request() req) {
    const userId = req.user.userId;
    return this.opportunityService.syncWithSFUsingTempTable(userId);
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
    @Query('sortBy') sortBy?: OpportunitySortField,
    @Query('sortOrder') sortOrder?: SortOrder,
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
      sortBy,
      sortOrder,
    };

    return this.opportunityService.getAllByUserId(userId, filters);
  }
}
