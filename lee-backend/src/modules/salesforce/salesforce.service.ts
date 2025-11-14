import * as jsforce from '@jsforce/jsforce-node';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { SalesForceOpportunity } from 'src/types';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class SalesforceService {
  private readonly logger = new Logger(SalesforceService.name)

  constructor(
    private authService: AuthService,
  ) {}

  async getOpportunities(SFConnectionToken: string, SFConnectionRefresh: string, instanceUrl: string): Promise<SalesForceOpportunity[]> {
    try {
      const connection = this.authService.createConnection({
        instanceUrl,
        accessToken: SFConnectionToken,
        refreshToken: SFConnectionRefresh,
      });

      // Get the current user's ID
      const identity = await connection.identity();
      const userId = identity.user_id;

      const query = `SELECT
        Id, OwnerId, AccountId, CreatedById, LastModifiedById,
        Name, StageName, ForecastCategoryName,
        Amount, Type, Probability, LeadSource, ForecastCategory, NextStep, Description,
        CloseDate, CreatedDate, LastViewedDate, LastReferencedDate, LastModifiedDate, SystemModstamp,
        IsDeleted, IsClosed, IsWon, HasOpenActivity, HasOverdueTask, HasOpportunityLineItem,
        FiscalQuarter, FiscalYear, Fiscal
      FROM Opportunity ORDER BY CreatedDate DESC`;

      this.logger.log('Running query to get salesforce opportunities...')

      const result = await connection.query<SalesForceOpportunity>(query, {
        autoFetch: true,
        maxFetch: 100000,
      });

      this.logger.log(`Fetched ${result.records.length} opportunities out of ${result.totalSize} total.`)

      return result.records.map(rec => ({...rec, isOwner: rec.OwnerId === userId}))
    } catch (err: unknown) {
      this.logger.error(err)
      throw new HttpException("Unable to get opportunities", HttpStatus.BAD_REQUEST, {cause: err})
    }
  }
}
