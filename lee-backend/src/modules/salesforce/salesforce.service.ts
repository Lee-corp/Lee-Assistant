import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { SalesForceOpportunity } from 'src/types';
import { AuthService } from '../auth/auth.service';

export interface SyncBatchResult {
  phase: 'fetching_ids' | 'fetching_records' | 'completed' | 'error';
  progress: number;
  totalRecords?: number;
  currentBatch?: number;
  totalBatches?: number;
  records?: SalesForceOpportunity[];
  rawRecords?: Record<string, any>[];
  message?: string;
}

@Injectable()
export class SalesforceService {
  private readonly logger = new Logger(SalesforceService.name);

  constructor(private authService: AuthService) {}

  /**
   * AsyncGenerator that yields opportunities batch-by-batch for real-time sync progress. Use this for async sync where
   * you want to save batches incrementally.
   *
   * @param parallelBatchSize - Number of IDs to fetch per batch (default: 100)
   * @param concurrency - Number of parallel requests per wave (default: 5)
   */
  async *getOpportunitiesInBatches(
    SFConnectionToken: string,
    SFConnectionRefresh: string,
    instanceUrl: string,
    parallelBatchSize: number = 100,
    concurrency: number = 5
  ): AsyncGenerator<SyncBatchResult> {
    try {
      const connection = this.authService.createConnection({
        instanceUrl,
        accessToken: SFConnectionToken,
        refreshToken: SFConnectionRefresh,
      });

      const identity = await connection.identity();
      const userId = identity.user_id;

      this.logger.log('Describing Opportunity object to discover all fields...');
      const metadata = await connection.sobject('Opportunity').describe();
      const allFieldNames = metadata.fields.map((f) => f.name);
      allFieldNames.push('Account.Name');
      this.logger.log(`Found ${allFieldNames.length} fields on Opportunity object (including Account.Name)`);

      yield { phase: 'fetching_ids', progress: 0 };

      this.logger.log('Fetching all Opportunity IDs...');
      const allIds: string[] = [];
      const idQuery = 'SELECT Id FROM Opportunity ORDER BY CreatedDate DESC';
      let idResult = await connection.query<{ Id: string }>(idQuery);
      let idChunk = 1;

      this.logger.log(`ID Chunk ${idChunk}: Fetched ${idResult.records.length} IDs (Total: ${idResult.totalSize})`);

      while (true) {
        allIds.push(...idResult.records.map((r) => r.Id));

        if (idResult.done || !idResult.nextRecordsUrl) {
          break;
        }

        idChunk++;
        idResult = await connection.queryMore<{ Id: string }>(idResult.nextRecordsUrl);
        this.logger.log(`ID Chunk ${idChunk}: Fetched ${idResult.records.length} IDs`);
      }

      this.logger.log(`${allIds.length} IDs fetched in ${idChunk} chunks`);

      if (allIds.length === 0) {
        yield { phase: 'completed', progress: 100, totalRecords: 0 };
        return;
      }

      yield {
        phase: 'fetching_ids',
        progress: 0,
        totalRecords: allIds.length,
      };

      const idBatches: string[][] = [];
      for (let i = 0; i < allIds.length; i += parallelBatchSize) {
        idBatches.push(allIds.slice(i, i + parallelBatchSize));
      }

      const totalBatches = idBatches.length;
      const fieldsClause = allFieldNames.join(', ');
      let completedBatches = 0;
      let hasLoggedSample = false;

      this.logger.log(`Fetching full records (${totalBatches} batches, ${concurrency} concurrent)...`);

      // Process in waves of 'concurrency' batches at a time
      for (let i = 0; i < idBatches.length; i += concurrency) {
        const wave = idBatches.slice(i, i + concurrency);

        const wavePromises = wave.map(async (batch) => {
          const idsForQuery = batch.map((id) => `'${id}'`).join(',');
          const fullQuery = `SELECT ${fieldsClause} FROM Opportunity WHERE Id IN (${idsForQuery})`;
          const result = await connection.query<Record<string, any>>(fullQuery);
          return result.records;
        });

        const waveResults = await Promise.all(wavePromises);

        const waveOpportunities: SalesForceOpportunity[] = [];
        const waveRawRecords: Record<string, any>[] = [];

        for (const records of waveResults) {
          for (const rec of records) {
            waveRawRecords.push(rec);
            waveOpportunities.push({
              ...rec,
              isOwner: rec.OwnerId === userId,
            } as SalesForceOpportunity);

            if (!hasLoggedSample) {
              this.logger.log('=== SAMPLE RAW OPPORTUNITY DATA ===');
              this.logger.log(JSON.stringify(rec, null, 2));
              hasLoggedSample = true;
            }
          }
          completedBatches++;
        }

        const progress = Math.round((completedBatches / totalBatches) * 100);
        this.logger.log(`Progress: ${completedBatches}/${totalBatches} batches (${progress}%)`);

        yield {
          phase: 'fetching_records',
          progress,
          totalRecords: allIds.length,
          currentBatch: completedBatches,
          totalBatches,
          records: waveOpportunities,
          rawRecords: waveRawRecords,
        };
      }

      yield { phase: 'completed', progress: 100, totalRecords: allIds.length };
    } catch (err: unknown) {
      this.logger.error('Error in getOpportunitiesInBatches:', err);
      yield {
        phase: 'error',
        progress: 0,
        message: err instanceof Error ? err.message : 'Unknown error fetching opportunities',
      };
    }
  }

  /**
   * Original synchronous method - fetches all opportunities at once. Kept for backward compatibility. Use
   * getOpportunitiesInBatches for async sync.
   */
  async getOpportunities(
    SFConnectionToken: string,
    SFConnectionRefresh: string,
    instanceUrl: string,
    parallelBatchSize: number = 100,
    concurrency: number = 5
  ): Promise<{ opportunities: SalesForceOpportunity[]; rawRecords: Record<string, any>[] }> {
    const allOpportunities: SalesForceOpportunity[] = [];
    const allRawRecords: Record<string, any>[] = [];

    for await (const batch of this.getOpportunitiesInBatches(
      SFConnectionToken,
      SFConnectionRefresh,
      instanceUrl,
      parallelBatchSize,
      concurrency
    )) {
      if (batch.records) {
        allOpportunities.push(...batch.records);
      }
      if (batch.rawRecords) {
        allRawRecords.push(...batch.rawRecords);
      }
      if (batch.phase === 'error') {
        throw new HttpException(batch.message || 'Unable to get opportunities', HttpStatus.BAD_REQUEST);
      }
    }

    return { opportunities: allOpportunities, rawRecords: allRawRecords };
  }

  /**
   * Legacy method - fetches all opportunities in a single query using autoFetch. This is the original implementation
   * before the concurrency enhancement. Used by the legacy /sync endpoint for backward compatibility.
   */
  async getOpportunitiesLegacy(
    SFConnectionToken: string,
    SFConnectionRefresh: string,
    instanceUrl: string
  ): Promise<SalesForceOpportunity[]> {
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
        Id, OwnerId, AccountId, Account.Name, CreatedById, LastModifiedById,
        Name, StageName, ForecastCategoryName,
        Amount, Type, Probability, LeadSource, ForecastCategory, NextStep, Description,
        CloseDate, CreatedDate, LastViewedDate, LastReferencedDate, LastModifiedDate, SystemModstamp,
        IsDeleted, IsClosed, IsWon, HasOpenActivity, HasOverdueTask, HasOpportunityLineItem,
        FiscalQuarter, FiscalYear, Fiscal
      FROM Opportunity WHERE OwnerId = '${userId}' ORDER BY CreatedDate DESC`;

      this.logger.log('Running query to get salesforce opportunities...');

      const result = await connection.query<SalesForceOpportunity>(query, {
        autoFetch: true,
        maxFetch: 1000,
      });

      this.logger.log(`Fetched ${result.records.length} opportunities out of ${result.totalSize} total.`);

      return result.records.map((rec) => ({ ...rec, isOwner: rec.OwnerId === userId }));
    } catch (err: unknown) {
      this.logger.error(err);
      throw new HttpException('Unable to get opportunities', HttpStatus.BAD_REQUEST, { cause: err });
    }
  }
}
