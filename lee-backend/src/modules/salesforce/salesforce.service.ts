import * as jsforce from '@jsforce/jsforce-node';
import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { SalesForceOpportunity } from 'src/types';

@Injectable()
export class SalesforceService {
  private readonly logger = new Logger(SalesforceService.name)

  async getOpportunities(SFConnectionToken: string, instanceUrl: string): Promise<SalesForceOpportunity[]> {
    try {
      const connection = new jsforce.Connection({
        instanceUrl,
        accessToken: SFConnectionToken,
      });

      // Get the current user's ID
      // const identity = await connection.identity();
      // const userId = identity.user_id;

      const query = `SELECT
        Id, OwnerId, AccountId, CreatedById, LastModifiedById,
        Name, StageName, ForecastCategoryName,
        Amount, Type, Probability, LeadSource, ForecastCategory, NextStep, Description,
        CloseDate, CreatedDate, LastViewedDate, LastReferencedDate, LastModifiedDate, SystemModstamp,
        IsDeleted, IsClosed, IsWon, HasOpenActivity, HasOverdueTask, HasOpportunityLineItem,
        FiscalQuarter, FiscalYear, Fiscal
      FROM Opportunity`;

      this.logger.log('Running query to get salesforce opportunities...')

      const result = await connection.query<SalesForceOpportunity>(query, {
        autoFetch: true,
        maxFetch: 100000
      });

      // Added for debugging purposes
      if (result.records.length !== result.totalSize) {
        console.log("done", result.done)
        console.log("nextRecordsUrl", result.nextRecordsUrl)
        console.log("length", result.records.length)
        console.log("totalSize", result.totalSize)
        console.log("--------")
      }
      return result.records
    } catch (err: unknown) {
      this.logger.error(err)
      throw new HttpException("Unable to get opportunities", HttpStatus.BAD_REQUEST, {cause: err})
    }
  }
}
