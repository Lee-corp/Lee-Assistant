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

  async getOpportunities(SFConnectionToken: string, SFConnectionRefresh: string, instanceUrl: string): Promise<{ opportunities: SalesForceOpportunity[], rawRecords: Record<string, any>[] }> {
    try {
      const connection = this.authService.createConnection({
        instanceUrl,
        accessToken: SFConnectionToken,
        refreshToken: SFConnectionRefresh,
      });

      // Get the current user's ID
      const identity = await connection.identity();
      const userId = identity.user_id;

      // Describe the Opportunity object to see all available fields
      this.logger.log('Describing Opportunity object to discover all fields...');
      const metadata = await connection.sobject('Opportunity').describe();
      const allFieldNames = metadata.fields.map(f => f.name);
      this.logger.log(`Found ${allFieldNames.length} fields on Opportunity object`);
      this.logger.debug(`Available fields: ${allFieldNames.join(', ')}`);

      // Build dynamic query with all fields
      const query = `SELECT ${allFieldNames.join(', ')} FROM Opportunity ORDER BY CreatedDate DESC`;

      this.logger.log('Running query to get salesforce opportunities with ALL fields...')

      const result = await connection.query<Record<string, any>>(query, {
        autoFetch: true,
        maxFetch: 100000,
      });

      this.logger.log(`Fetched ${result.records.length} opportunities out of ${result.totalSize} total.`)

      // Log one sample raw record for inspection
      if (result.records.length > 0) {
        this.logger.log('=== SAMPLE RAW OPPORTUNITY DATA (First Record) ===');
        this.logger.log(JSON.stringify(result.records[0], null, 2));
        this.logger.log('=== END SAMPLE RAW OPPORTUNITY DATA ===');
      }

      // Map to typed opportunities while keeping raw records
      const opportunities = result.records.map(rec => ({
        ...rec,
        isOwner: rec.OwnerId === userId,
      } as SalesForceOpportunity));

      return {
        opportunities,
        rawRecords: result.records,
      };
    } catch (err: unknown) {
      this.logger.error(err)
      throw new HttpException("Unable to get opportunities", HttpStatus.BAD_REQUEST, {cause: err})
    }
  }
}
