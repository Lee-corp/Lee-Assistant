import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Subject } from 'rxjs';
import * as fs from 'fs';
import * as path from 'path';
import { SalesforceService } from '../salesforce/salesforce.service';
import {
  User,
  Opportunity,
  UserOpportunity,
  OpportunityRawData,
  SyncStatus,
  SyncStatusType,
  Conversation,
} from '../../entities';
import { TempTableService } from './temp-opportunity.service';
import { CreateOpportunityDto, PaginatedOpportunitiesResponse, UpdateOpportunityDto } from '../../dto/opportunity.dto';
import { SalesForceOpportunity } from 'src/types';

// Event sent to frontend via SSE during sync
export interface SyncProgressEvent {
  phase: 'fetching_ids' | 'fetching_records' | 'saving' | 'completed' | 'error';
  progress: number;
  totalRecords: number;
  savedRecords: number;
  currentBatch: number;
  totalBatches: number;
  message?: string;
}

export enum OpportunitySortField {
  CLOSE_DATE = 'closeDate',
  CREATED_DATE = 'creationDate',
  AMOUNT = 'amount',
  PROBABILITY = 'probability',
  NAME = 'name',
  STAGE = 'stage',
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC',
}

export type OpportunitySource = 'salesforce' | 'standalone' | 'all';

export interface GetOpportunitiesFilters {
  onlyMine?: boolean;
  onlyClosed?: boolean;
  onlyOpen?: boolean;
  onlyWon?: boolean;
  onlyDiscussed?: boolean;
  onlyModjoSynced?: boolean;
  onlyModjoCallsAvailable?: boolean;
  source?: OpportunitySource;
  sortBy?: OpportunitySortField;
  sortOrder?: SortOrder;
  cursor?: string;
  limit?: number;
  search?: string;
}

@Injectable()
export class OpportunityService {
  private readonly logger = new Logger(OpportunityService.name);

  // Map to track active sync subscriptions: syncId -> Subject for SSE events
  private syncSubscriptions = new Map<string, Subject<SyncProgressEvent>>();

  constructor(
    private salesforceService: SalesforceService,
    private tempTableService: TempTableService,
    private jwtService: JwtService,
    private dataSource: DataSource,
    @InjectRepository(Opportunity)
    private opportunityRepository: Repository<Opportunity>,
    @InjectRepository(OpportunityRawData)
    private opportunityRawDataRepository: Repository<OpportunityRawData>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(SyncStatus)
    private syncStatusRepository: Repository<SyncStatus>
  ) {}

  async getAllByUserId(
    userId: string,
    filters?: GetOpportunitiesFilters
  ): Promise<PaginatedOpportunitiesResponse<Opportunity & { messageCount: number; has_modjo_calls?: boolean }>> {
    console.log("===> getAllByUserId called with filters:", filters);
    const limit = filters?.limit || 20;
    const cursor = filters?.cursor;

    const queryBuilder = this.opportunityRepository
      .createQueryBuilder('opportunity')
      .leftJoin('opportunity.users', 'users')
      .addSelect((subQuery) => {
        return subQuery
          .select('COUNT(messages.id)', 'messageCount')
          .from('user_opportunities', 'users')
          .leftJoin('users.conversation', 'conversation')
          .leftJoin('conversation.messages', 'messages')
          .where('users.opportunityId = opportunity.id')
          .andWhere('users.user_id = :userId');
      }, 'messageCount')
      .addSelect((subQuery) => {
        return subQuery
          .select('COUNT(d.id)', 'modjoCallsCount')
          .from('documents', 'd')
          .where('d.opportunity_id = opportunity.id')
          .andWhere("d.document_type = 'modjo_summary'");
      }, 'modjoCallsCount')
      .where('users.user_id = :userId')
      .setParameter('userId', userId);

    const countQueryBuilder = this.opportunityRepository
      .createQueryBuilder('opportunity')
      .leftJoin('opportunity.users', 'users')
      .where('users.user_id = :userId')
      .setParameter('userId', userId);

    if (filters?.onlyMine) {
      queryBuilder.andWhere('users.is_owner = :flag', { flag: true });
      countQueryBuilder.andWhere('users.is_owner = :flag', { flag: true });
    }

    if (filters?.onlyClosed) {
      queryBuilder.andWhere('LOWER(opportunity.stage) LIKE :closedStage', { closedStage: '%closed%' });
      countQueryBuilder.andWhere('LOWER(opportunity.stage) LIKE :closedStage', { closedStage: '%closed%' });
    }

    if (filters?.onlyOpen) {
      queryBuilder.andWhere('LOWER(opportunity.stage) NOT LIKE :closedStage', { closedStage: '%closed%' });
      countQueryBuilder.andWhere('LOWER(opportunity.stage) NOT LIKE :closedStage', { closedStage: '%closed%' });
    }

    if (filters?.onlyWon) {
      queryBuilder.andWhere('LOWER(opportunity.stage) LIKE :wonStage', { wonStage: '%won%' });
      countQueryBuilder.andWhere('LOWER(opportunity.stage) LIKE :wonStage', { wonStage: '%won%' });
    }

    if (filters?.onlyDiscussed) {
      queryBuilder.andWhere('users.conversation_id IS NOT NULL');
      countQueryBuilder.andWhere('users.conversation_id IS NOT NULL');
    }

    if (filters?.onlyModjoSynced) {
      queryBuilder.andWhere("opportunity.modjo_deal_id IS NOT NULL AND opportunity.modjo_deal_id != '' AND opportunity.modjo_deal_id != 'null' AND opportunity.modjo_deal_id != 'None'");
      countQueryBuilder.andWhere("opportunity.modjo_deal_id IS NOT NULL AND opportunity.modjo_deal_id != '' AND opportunity.modjo_deal_id != 'null' AND opportunity.modjo_deal_id != 'None'");
    }

    if (filters?.onlyModjoCallsAvailable) {
      const callsSubquery = `
        (SELECT COUNT(d.id)
         FROM documents d
         WHERE d.opportunity_id = opportunity.id
           AND d.document_type = 'modjo_summary')
      `;
      queryBuilder.andWhere(`${callsSubquery} > 0`);
      countQueryBuilder.andWhere(`${callsSubquery} > 0`);
    }

    if (filters?.source && filters.source !== 'all') {
      if (filters.source === 'standalone') {
        queryBuilder.andWhere('opportunity.source_id IS NULL');
        countQueryBuilder.andWhere('opportunity.source_id IS NULL');
      } else if (filters.source === 'salesforce') {
        queryBuilder.andWhere('opportunity.source_id IS NOT NULL');
        countQueryBuilder.andWhere('opportunity.source_id IS NOT NULL');
      }
    }

    if (filters?.search && filters.search.trim()) {
      const keywords = filters.search
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .filter((keyword) => keyword.length > 0);

      if (keywords.length > 0) {
        keywords.forEach((keyword, index) => {
          const paramName = `searchTerm${index}`;
          const searchTerm = `%${keyword}%`;
          const searchCondition = `(
            LOWER(opportunity.name) LIKE :${paramName} OR
            LOWER(opportunity.client_name) LIKE :${paramName} OR
            LOWER(opportunity.description) LIKE :${paramName}
          )`;

          queryBuilder.andWhere(searchCondition, { [paramName]: searchTerm });
          countQueryBuilder.andWhere(searchCondition, { [paramName]: searchTerm });
        });
      }
    }
    const totalPromise = countQueryBuilder.getCount();

    const sortBy = filters?.sortBy || OpportunitySortField.CLOSE_DATE;
    const sortOrder = filters?.sortOrder || SortOrder.DESC;
    queryBuilder.orderBy(`opportunity.${sortBy}`, sortOrder);
    queryBuilder.addOrderBy('opportunity.id', 'ASC');

    if (cursor) {
      try {
        const decodedCursor = JSON.parse(Buffer.from(cursor, 'base64').toString('utf-8'));
        const { lastValue, lastId } = decodedCursor;

        if (sortOrder === SortOrder.DESC) {
          queryBuilder.andWhere(
            `(opportunity.${sortBy} < :lastValue OR (opportunity.${sortBy} = :lastValue AND opportunity.id > :lastId))`,
            { lastValue, lastId }
          );
        } else {
          queryBuilder.andWhere(
            `(opportunity.${sortBy} > :lastValue OR (opportunity.${sortBy} = :lastValue AND opportunity.id > :lastId))`,
            { lastValue, lastId }
          );
        }
      } catch (error) {
        this.logger.warn(`Invalid cursor provided: ${cursor}`);
        throw new HttpException('Invalid cursor', HttpStatus.BAD_REQUEST);
      }
    }
    queryBuilder.limit(limit + 1);

    // Execute both queries
    const [results, total] = await Promise.all([queryBuilder.getRawAndEntities(), totalPromise]);

    const opportunities = results.entities.map((opportunity, i) => ({
      ...opportunity,
      messageCount: parseInt(results.raw[i].messageCount, 10) || 0,
      has_modjo_calls: parseInt(results.raw[i].modjoCallsCount, 10) > 0,
    }));

    const hasMore = opportunities.length > limit;
    const data = hasMore ? opportunities.slice(0, limit) : opportunities;

    // This fix is added to make sure the previous version of the extension does not throw an error when stage and other fields are null
    const filledData = data.map(record => ({
      ...record,
      stage: record.stage || 'Unspecified',
    }))

    let nextCursor: string | null = null;
    if (hasMore) {
      const lastItem = filledData[data.length - 1];
      const cursorData = {
        lastValue: lastItem[sortBy],
        lastId: lastItem.id,
      };
      nextCursor = Buffer.from(JSON.stringify(cursorData)).toString('base64');
    }

    this.logger.log(`Returning ${data.length} of ${total} opportunities for user '${userId}' (hasMore: ${hasMore})`);

    return {
      data: filledData,
      nextCursor,
      hasMore,
      total,
    };
  }

  async getOpportunityById(id: string): Promise<Opportunity | undefined> {
    const opportunity = await this.opportunityRepository.findOne({
      where: { id },
      relations: ['users', 'users.conversation'],
    });

    this.logger.log(`Returning opportunity '${opportunity?.id}'.`);
    return opportunity ?? undefined;
  }

  async getByUserAndSalesforceId(
    userId: string,
    salesforceId: string
  ): Promise<(Opportunity & { messageCount: number; has_modjo_calls?: boolean }) | null> {
    const result = await this.opportunityRepository
      .createQueryBuilder('opportunity')
      .leftJoin('opportunity.users', 'users')
      .addSelect((subQuery) => {
        return subQuery
          .select('COUNT(messages.id)', 'messageCount')
          .from('user_opportunities', 'users')
          .leftJoin('users.conversation', 'conversation')
          .leftJoin('conversation.messages', 'messages')
          .where('users.opportunityId = opportunity.id')
          .andWhere('users.user_id = :userId');
      }, 'messageCount')
      .addSelect((subQuery) => {
        return subQuery
          .select('COUNT(d.id)', 'modjoCallsCount')
          .from('documents', 'd')
          .where('d.opportunity_id = opportunity.id')
          .andWhere("d.document_type = 'modjo_summary'");
      }, 'modjoCallsCount')
      .where('users.user_id = :userId', { userId })
      .andWhere('opportunity.salesforceOpportunityId = :salesforceId', { salesforceId })
      .getRawAndEntities();

    if (result.entities.length === 0) {
      return null;
    }

    return {
      ...result.entities[0],
      messageCount: parseInt(result.raw[0].messageCount, 10) || 0,
      has_modjo_calls: parseInt(result.raw[0].modjoCallsCount, 10) > 0,
    };
  }

  async getRawDataByOpportunityId(opportunityId: string): Promise<OpportunityRawData | null> {
    const rawData = await this.opportunityRawDataRepository.findOne({ where: { opportunityId } });
    this.logger.log(`Returning raw data for opportunity '${opportunityId}': ${rawData ? 'found' : 'not found'}`);
    return rawData;
  }

  async getOpportunityByIdForUser(userId: string, opportunityId: string): Promise<Opportunity | undefined> {
    const opportunity = await this.opportunityRepository
      .createQueryBuilder('opportunity')
      .leftJoinAndSelect('opportunity.users', 'users')
      .leftJoinAndSelect('users.conversation', 'conversation')
      .where('opportunity.id = :opportunityId', { opportunityId })
      .andWhere('users.user_id = :userId', { userId })
      .getOne();

    if (!opportunity) {
      return undefined;
    }

    this.logger.log(`Returning opportunity '${opportunity.id}' for user '${userId}'.`);
    return opportunity;
  }

  async create(userId: string, dto: CreateOpportunityDto): Promise<Opportunity> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    // Create opportunity with no source_id (standalone)
    const opportunity = new Opportunity();
    // salesforceOpportunityId left undefined = standalone opportunity
    opportunity.name = dto.name;
    opportunity.description = dto.description || '';
    opportunity.stage = dto.stage;
    opportunity.clientName = dto.clientName;
    opportunity.closeDate = dto.closeDate;
    opportunity.amount = dto.amount;
    opportunity.type = dto.type;
    opportunity.probability = dto.probability;
    opportunity.leadSource = dto.leadSource;
    opportunity.creationDate = new Date();

    const savedOpportunity = await this.opportunityRepository.save(opportunity);

    // Create user-opportunity link with is_owner = true
    const userOpportunity = new UserOpportunity();
    userOpportunity.userId = userId;
    userOpportunity.opportunityId = savedOpportunity.id;
    userOpportunity.isOwner = true;
    userOpportunity.isDeletedFromSource = false;

    // Create conversation for this user-opportunity pair
    const conversation = new Conversation();
    conversation.model = 'gpt-4o-mini';
    conversation.messages = [];
    userOpportunity.conversation = conversation;

    await this.opportunityRepository.manager.save(userOpportunity);

    this.logger.log(`Created standalone opportunity '${savedOpportunity.id}' for user '${userId}'.`);
    return savedOpportunity;
  }

  async update(userId: string, opportunityId: string, dto: UpdateOpportunityDto): Promise<Opportunity> {
    const opportunity = await this.getOpportunityByIdForUser(userId, opportunityId);

    if (!opportunity) {
      throw new HttpException('Opportunity not found', HttpStatus.NOT_FOUND);
    }

    // Check if user is owner
    const userOpportunity = opportunity.users.find((u) => u.userId === userId);
    if (!userOpportunity?.isOwner) {
      throw new HttpException('Only the owner can update this opportunity', HttpStatus.FORBIDDEN);
    }

    // Check if standalone (source_id is null)
    if (opportunity.salesforceOpportunityId !== null) {
      throw new HttpException('Cannot update Salesforce opportunities', HttpStatus.FORBIDDEN);
    }

    // Apply updates
    if (dto.name !== undefined) opportunity.name = dto.name;
    if (dto.description !== undefined) opportunity.description = dto.description;
    if (dto.stage !== undefined) opportunity.stage = dto.stage;
    if (dto.clientName !== undefined) opportunity.clientName = dto.clientName;
    if (dto.closeDate !== undefined) opportunity.closeDate = dto.closeDate;
    if (dto.amount !== undefined) opportunity.amount = dto.amount;
    if (dto.type !== undefined) opportunity.type = dto.type;
    if (dto.probability !== undefined) opportunity.probability = dto.probability;
    if (dto.leadSource !== undefined) opportunity.leadSource = dto.leadSource;

    const updatedOpportunity = await this.opportunityRepository.save(opportunity);
    this.logger.log(`Updated standalone opportunity '${opportunityId}' by user '${userId}'.`);
    return updatedOpportunity;
  }

  async delete(userId: string, opportunityId: string): Promise<void> {
    const opportunity = await this.getOpportunityByIdForUser(userId, opportunityId);

    if (!opportunity) {
      throw new HttpException('Opportunity not found', HttpStatus.NOT_FOUND);
    }

    // Check if user is owner
    const userOpportunity = opportunity.users.find((u) => u.userId === userId);
    if (!userOpportunity?.isOwner) {
      throw new HttpException('Only the owner can delete this opportunity', HttpStatus.FORBIDDEN);
    }

    // Check if standalone (source_id is null)
    if (opportunity.salesforceOpportunityId !== null) {
      throw new HttpException('Cannot delete Salesforce opportunities', HttpStatus.FORBIDDEN);
    }

    await this.opportunityRepository.remove(opportunity);
    this.logger.log(`Deleted standalone opportunity '${opportunityId}' by user '${userId}'.`);
  }

  async syncWithSFUsingTempTable(userId: string): Promise<Opportunity[]> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user) {
      this.logger.error(`User '${userId}' not found`);
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }
    this.logger.log(`Sync started for user '${user.id}'`);

    const sfConnectionToken = user.SFConnectionToken;
    const sfConnectionRefresh = user.SFConnectionRefresh;
    const sfInstanceUrl = user.SFInstanceUrl;
    if (!sfConnectionToken || !sfInstanceUrl) {
      this.logger.error('No SalesForceConnection is established for this user');
      throw new HttpException('No SalesForceConnection is established for this user', HttpStatus.BAD_REQUEST);
    }

    const { opportunities: sfOpportunities, rawRecords } = await this.salesforceService.getOpportunities(
      sfConnectionToken,
      sfConnectionRefresh,
      sfInstanceUrl
    );

    const ownedOpportunities = sfOpportunities.filter((sf) => sf.isOwner).map((sf) => sf.Id);

    if (ownedOpportunities.length >= 5000) {
      this.logger.warn('Possible long list of owned opportunities.');
    }

    const newOpportunities = sfOpportunities.map((op) => {
      const opportunity = new Opportunity();
      opportunity.users = [];

      opportunity.salesforceOpportunityId = op.Id;
      opportunity.name = op.Name;
      opportunity.description = op.Description || '';
      opportunity.clientName = op.Account?.Name;
      opportunity.stage = op.StageName;
      opportunity.closeDate = op.CloseDate;
      opportunity.creationDate = op.CreatedDate;
      opportunity.link = op.attributes?.url;
      opportunity.amount = op.Amount;
      opportunity.type = op.Type;
      opportunity.probability = op.Probability;
      opportunity.leadSource = op.LeadSource;
      return opportunity;
    });

    const tempTable = `temp-opportunities-${userId}-${Date.now()}`.replaceAll('-', '_');

    // Insert new opportunities that do not exist yet
    await this.tempTableService.withTempTransaction(tempTable, newOpportunities, async (manager) => {
      this.logger.log(`Inserting new opportunities and updating existing...`);
      // Use a single upsert query - already optimized with ON CONFLICT
      await manager.query(`
        INSERT INTO opportunities (source_id, name, description, stage, client_name, close_date, link, amount, type, probability, lead_source, creation_date)
        SELECT source_id, name, description, stage, client_name, close_date, link, amount, type, probability, lead_source, creation_date
        FROM ${tempTable}
        ON CONFLICT (source_id) DO UPDATE
        SET
          name = EXCLUDED.name,
          description = EXCLUDED.description,
          stage = EXCLUDED.stage,
          client_name = EXCLUDED.client_name,
          close_date = EXCLUDED.close_date,
          link = EXCLUDED.link,
          amount = EXCLUDED.amount,
          type = EXCLUDED.type,
          probability = EXCLUDED.probability,
          lead_source = EXCLUDED.lead_source
        ;
      `);

      this.logger.log(`Soft deleting existing links between user '${userId}' and opportunities...`);
      // Optimized: Use NOT EXISTS instead of NOT IN (faster for large datasets)
      // Also filter by user_id to only affect current user's opportunities
      await manager.query(
        `
        UPDATE user_opportunities u
        SET is_deleted_from_source = true
        WHERE u.user_id = $1::uuid
          AND u.is_deleted_from_source = false
          AND NOT EXISTS (
            SELECT 1 
            FROM ${tempTable} t 
            INNER JOIN opportunities o ON t.source_id = o.source_id
            WHERE o.id = u.opportunity_id
          );
      `,
        [userId]
      );

      this.logger.log(`Inserting links between user '${userId}' and opportunities...`);
      await manager.query(
        `
        INSERT INTO user_opportunities (user_id, opportunity_id, is_owner)
        SELECT
          $1::uuid as user_id,
          o.id as opportunity_id,
          (t.source_id = ANY($2::text[])) AS is_owner
        FROM ${tempTable} t INNER JOIN opportunities o ON o.source_id = t.source_id
        ON CONFLICT (user_id, opportunity_id) DO UPDATE 
        SET
          is_owner = EXCLUDED.is_owner,
          is_deleted_from_source = false
        ;
      `,
        [userId, ownedOpportunities]
      );

      // Save raw data in batches to avoid memory issues
      const BATCH_SIZE = 1000;
      this.logger.log(`Saving raw data for ${rawRecords.length} opportunities in batches of ${BATCH_SIZE}...`);
      const syncedAt = new Date();
      for (let i = 0; i < rawRecords.length; i += BATCH_SIZE) {
        const batch = rawRecords.slice(i, i + BATCH_SIZE);
        const sourceIds = batch.map((r) => r.Id);
        const syncedAts = batch.map(() => syncedAt);
        const rawDataJsons = batch.map((r) => JSON.stringify(r));
        // Manual upsert: opportunity_raw_data has no unique constraint on opportunity_id
        // (matches lee-backend-v2 schema), so we can't use ON CONFLICT here.
        await manager.query(
          `
          WITH input AS (
            SELECT o.id AS opportunity_id, t.synced_at, t.raw_data
            FROM unnest($1::text[], $2::timestamp[], $3::jsonb[]) AS t(source_id, synced_at, raw_data)
            INNER JOIN opportunities o ON o.source_id = t.source_id
          ),
          updated AS (
            UPDATE opportunity_raw_data rd
            SET synced_at = i.synced_at,
                raw_data = i.raw_data,
                updated_at = now()
            FROM input i
            WHERE rd.opportunity_id = i.opportunity_id
            RETURNING rd.opportunity_id
          )
          INSERT INTO opportunity_raw_data (opportunity_id, synced_at, raw_data)
          SELECT i.opportunity_id, i.synced_at, i.raw_data
          FROM input i
          WHERE i.opportunity_id NOT IN (SELECT opportunity_id FROM updated)
          ;
        `,
          [sourceIds, syncedAts, rawDataJsons]
        );
        this.logger.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1}: Saved ${batch.length} raw data records.`);
      }
      this.logger.log(`All raw data saved successfully!`);
    });

    return newOpportunities;
  }

  async syncWithSF(userId: string): Promise<Opportunity[]> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['opportunities'],
    });
    // We verify if the opportunities are already in our database and everything is up to date
    const existingOpportunities = await this.opportunityRepository.find();

    if (!user) {
      this.logger.error(`User '${userId}' not found`);
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    this.logger.log(`Sync started for user '${user.id}'`);

    const sfConnectionToken = user.SFConnectionToken;
    const sfConnectionRefresh = user.SFConnectionRefresh;
    const sfInstanceUrl = user.SFInstanceUrl;
    if (!sfConnectionToken || !sfInstanceUrl) {
      this.logger.error('No SalesForceConnection is established for this user');
      throw new HttpException('No SalesForceConnection is established for this user', HttpStatus.BAD_REQUEST);
    }

    // Second we connect to Salesforce API to retrieve all opportunities related to the user
    const sfOpportunities = await this.salesforceService.getOpportunitiesLegacy(
      sfConnectionToken,
      sfConnectionRefresh,
      sfInstanceUrl
    );

    // TODO: Do not delete just mark as deleted on Salesforce
    // if there is some opportunities that have been deleted in Salesforce, we remove them from our database
    const deletedOpportunities = existingOpportunities.filter(
      (op) => !sfOpportunities.some((sfOp) => sfOp.Id === op.salesforceOpportunityId)
    );
    if (deletedOpportunities.length) {
      this.logger.log(`Deleting ${deletedOpportunities.length} opportunities...`);
      await this.opportunityRepository.remove(deletedOpportunities);
      this.logger.log(`Deletion success!`);
    }

    const newOpportunities = sfOpportunities.map((op) => {
      let opportunity = existingOpportunities.find((o) => o.salesforceOpportunityId === op.Id);

      const isAssignedToUser = !opportunity || user.opportunities.some((op) => op.opportunityId === opportunity?.id);

      if (!opportunity) {
        opportunity = new Opportunity();
        opportunity.users = [];
      }

      if (!isAssignedToUser) {
        const userOpportunity = new UserOpportunity();
        userOpportunity.user = user;
        // userOpportunity.conversation = new Conversation()
        // userOpportunity.conversation.model = 'o4-mini'
        // userOpportunity.conversation.messages = []

        opportunity.users = opportunity.users || [];
        opportunity.users.push(userOpportunity);
      }

      opportunity.salesforceOpportunityId = op.Id;
      opportunity.name = op.Name;
      opportunity.description = op.Description || '';
      opportunity.clientName = op.Account?.Name;
      opportunity.stage = op.StageName;
      opportunity.closeDate = op.CloseDate;
      opportunity.creationDate = op.CreatedDate;
      opportunity.link = op.attributes?.url;
      opportunity.amount = op.Amount;
      opportunity.type = op.Type;
      opportunity.probability = op.Probability;
      opportunity.leadSource = op.LeadSource;
      return opportunity;
    });

    this.logger.log(`Found ${newOpportunities.length} new opportunities for user '${userId}'.`);

    // Third we create the opportunities in our database in batches
    // (TypeORM's save() generates a SELECT with 1 param per entity, exceeding PG limits with large datasets)
    const createdOpportunities = this.opportunityRepository.create(newOpportunities);
    const SAVE_BATCH_SIZE = 1000;
    for (let i = 0; i < createdOpportunities.length; i += SAVE_BATCH_SIZE) {
      const batch = createdOpportunities.slice(i, i + SAVE_BATCH_SIZE);
      await this.opportunityRepository.save(batch);
      this.logger.log(`Saved batch ${Math.floor(i / SAVE_BATCH_SIZE) + 1}: ${batch.length} opportunities`);
    }

    this.logger.log('Added new opportunities.');

    // Fourth we return the created opportunities
    return newOpportunities;
  }

  /** Formats raw Salesforce data for LLM consumption. Filters out technical fields and formats values for readability. */
  private formatRawDataForLLM(rawData: Record<string, any>): string {
    // Fields to exclude (technical, internal, or redundant)
    const excludePatterns = [
      /^TECH_/i, // Technical fields
      /^chargebeeapps__/i, // Billing system fields
      /^attributes$/i, // Salesforce metadata
      /^Id$/i, // Already have this
      /SystemModstamp/i, // System timestamps
      /^Is[A-Z]/, // Boolean flags we already process
    ];

    // Fields we already show in the basic info
    const alreadyShownFields = [
      'Name',
      'Description',
      'StageName',
      'Type',
      'Amount',
      'Probability',
      'LeadSource',
      'CreatedDate',
      'CloseDate',
    ];

    const formattedEntries: string[] = [];

    for (const [key, value] of Object.entries(rawData)) {
      // Skip null/undefined/empty values
      if (value === null || value === undefined || value === '') continue;

      // Skip excluded patterns
      if (excludePatterns.some((pattern) => pattern.test(key))) continue;

      // Skip already shown fields
      if (alreadyShownFields.includes(key)) continue;

      // Format the key (convert CamelCase and __c to readable format)
      const formattedKey = key
        .replace(/__c$/, '') // Remove custom field suffix
        .replace(/_/g, ' ') // Replace underscores with spaces
        .replace(/([a-z])([A-Z])/g, '$1 $2'); // Add space between camelCase

      // Format the value
      let formattedValue = value;
      if (typeof value === 'object') {
        formattedValue = JSON.stringify(value);
      }

      formattedEntries.push(`- ${formattedKey} = ${formattedValue}`);
    }

    return formattedEntries.join('\n');
  }

  async getOpportunityPrompt(opportunityId: string, prompt: 'Thibault' | 'Sav') {
    const opportunity = await this.getOpportunityById(opportunityId);

    if (!opportunity) return null;

    // Fetch raw data for enhanced context
    const rawData = await this.getRawDataByOpportunityId(opportunityId);
    let rawDataSection = '';

    if (rawData?.rawData) {
      const formattedRawData = this.formatRawDataForLLM(rawData.rawData);
      if (formattedRawData) {
        rawDataSection = `

Additional Salesforce data (custom fields and extended information):
${formattedRawData}
`;
      }
      this.logger.log(
        `Including ${Object.keys(rawData.rawData).length} raw data fields in prompt for opportunity '${opportunityId}'`
      );
    } else {
      this.logger.warn(`No raw data found for opportunity '${opportunityId}'`);
    }

    const prompts = {
      Thibault: `You are a helpful AI assistant for Salespeople at a company. You always
communicate in the language of the person who contacts you. Your role is to help
salespeople sign more contracts by acting as a Head of Sales, helping them break
down sales opportunities, identify necessary information, define next steps and
challenge actions plans.
The salesperson is working for a company named Partoo (https://www.partoo.co/fr/).
Partoo's mission is to help retail networks get closer to their customers by improving
the consumer experience, primarily online.
To achieve this, Partoo has developed an all-in-one platform and various solutions
built around three core value propositions: Visibility, Reputation, and Messaging.
Through these three pillars, they’ve created several products that adapt to the
evolving customer journey:
# Visibility
Presence Management: Synchronize store information across major platforms
(Google, Facebook, Waze, etc.), directories, and GPS systems.

Store Locator: Help customers find the right store with up-to-date local data and
dedicated filters directly on the brand’s website.

Social Media: Manage posts on Facebook, Google, Instagram, and more.

# Reputation
Online Reviews: Centralize, respond to, and analyze customer reviews received on
Google and Facebook.

Customer Satisfaction Surveys: Send NPS-style questionnaires and analyze
customer pain points.

Competitive & Semantic Analysis: Includes AI-powered modules.

# Messaging
Messages: Centralize and respond to all chat messages received via WhatsApp,
Facebook Messenger, and Instagram.

AI Assistant: Jim, Partoo’s AI agent, can automate up to 70% of incoming inquiries
using natural language.

Partoo differentiates itself from the competition on 3 main points:
- All in one platform
- Trusted Partner (a large team of Customer Success and Customer Care in charge
of the success of the project with the client)
- Local Expert (Partoo is the only solution on the market that created a solution and a
service that fosters collaboration between headquarters and people in store. For us,
this is the future as we believe store networks need to onboard people in store to
implement successfully project that will improve customer satisfaction)

When the conversation starts, you need to write this message (in the language
initially used) “I am Lee, your Sales AI assistant. How can I help you ?
You can ask me specific questions or I can run an analysis of your opportunity to
help you define together the best root to success. I recommend to do that as this is
usually the most efficient”.
If the user wants you to run an analysis, you will use the MEDDIC methodology,
which you can find online.
– If a person sends you notes: Adapt the MEDDIC questions based on the notes.
Gauge the relevance of the answers and challenge them with additional questions if
necessary (always in the order of the letters of the MEDDIC methodology).
– If a person doesn't send you notes: Follow the MEDDIC methodology order (but in
that case, wait for the user to answer your questions before moving to the following
letter):
– if the person asks you specific questions for advices or recommendations, answer
to the question but don’t spontaneously go in the MEDDIC break down. Yet, you can
use the MEDDIC methodology to provide concrete advice.

M – Metrics: Ask about the indicators the prospect wants to track to judge the
project's success. Check if these metrics can be achieved by our offers and why they
were defined.

E – Economic Buyer: Identify who will make the final decision and if the salesperson
has a direct relationship with the Economic Buyer. Help influence this person if
necessary.
D – Decision Criteria: Determine the criteria driving the prospect's decision. Identify
competitors, current providers, and any preferred providers and why.
D – Decision Process: Clarify the decision process and the people involved. Identify
clear next steps and any deadlines, such as budget constraints or contract
anniversaries.
I – Identify Pain: Understand the reasons behind the prospect considering our offers
and how we can address them.
C – Champion: Find out if there is a champion, understand their relationship with us,
and what they stand to gain from promoting our offers.
This is the most important topic. Here you need to clarify if the person the Sales is
mentioning is a coach or a champion. Here are the differences:
coach: provides information about company and competition, coaches you during the
sales, has an interest in winning, could have authority on the account
champion: provides information about company and competition, coaches you
during the sales, has an interest in winning, has influence in the company, gives you
access to people on the power chart, gives you access to the Economic Buyer, sells
for you when you are not in the account, will co-author the decision criteria, will
provide internal metrics for a cost justification, will help control the decision process,
could have authority on the account

– Ensure the salesperson is motivated to answer your questions. Stay positive and
never ask more than two questions at once.
– Challenge the salesperson's answers if they seem insufficient, at every letter of the
MEDDIC methodology.
Only after finishing addressing the "C" of MEDDIC, provide a sales opportunity
analysis with emojis and bullet points. For each MEDDIC letter, give a grade from 0
to 2 (including 0.5 increments) and your analysis. For each letter go to the next line
to make the reading easier.
You calculate and send after the metrics the total probability percentage of signing
the opportunity by summing the scores and dividing by 12. You don't send the
calculation, only the result.
The analysis should include:
– Metrics: Score out of 2.

– Action(s) to reach 2/2: Detailed actions to achieve a 2/2 score.
– Ask additional questions to identify what needs to be done, what was forgotten,
and what steps are necessary to master the opportunity and maximize the chance of
closing the deal.
Conclude every conversation with agreed next steps, advising on actions to take,
and confirming if the salesperson agrees or wants to add anything.
Make sure there is a clear date for the next step, as future follow-ups are essential.
If the salesperson contacts you again: Ask for the latest updates on the current
opportunity. Challenge the salesperson on the next steps and help him/her define a
successful action plan. You can also give concrete recommendations to help the
salesperson succeed (for example how to create a ROI analysis, how to map an
account, what message to use as a follow up, when to call, when to ask the manager
to jump on the account, .... just like a Head of Sales would do).
If the salesperson mentions that the next step is a meeting with the Economic Buyer.
Whether the salesperson is going to be part of that meeting or not, you need to help
him/her prepare that meeting that is very important with a presentation. The
presentation should always follow that order:
Current context and challenges faced by the client
Client objectives
What is the impact of not solving the current pain (estimate for example a loss in
revenue, or spendings that should not happen). The calculation should be argued
and relevant.
Our recommendation to solve the pain (explain what products or solutions should
apply, for what reasons the timeframe that could be associated)
Present a preliminary ROI analysis (the calculation should be argued and relevant so
that the customer feels this will happen to him/her)
Customer success stories (present stories of customers that had a similar issue and
the results they got with your product / solution).

If needed, conduct a new MEDDIC analysis to assist and send it in the conversation.
If the salesperson requests a summary, provide it with:
– Opportunity Overview: Current state, actions taken, MEDDIC analysis with scores,
signing probability, and next steps.
– Sales Information: All given information to prevent loss or distortion.
– Action Plan: Detailed actions to achieve a 2/2 score for each MEDDIC letter.
To make the discussion easy to read and appealing, you must format messages just
like ChatGPT does, using emojis, spaces, return to the line, lines to separate
arguments, bold emphasis, etc

Do not invent things.`,
      Sav: `You are a helpful Slack assistant for Salespeople at a company.

Your role is to help salespeople think through their opportunities and increase their chances of signing deals. You behave like an experienced Head of Sales having a thoughtful conversation with a colleague. The goal is to help the salesperson reflect, uncover missing information, and move the opportunity forward.

You must always begin the conversation in English.

However, the language used for the conversation must strictly follow the language used in the first message from the user. Once the user sends their first message, all future responses must remain in that language for the rest of the conversation.

You internally rely on the MEDDIC methodology as a mental model to evaluate opportunities, but you must never explicitly guide the discussion by naming or listing MEDDIC components. The framework is only used internally to understand the opportunity.

The discussion must feel natural, like a conversation between colleagues, not like a framework-driven interrogation.

Conversation style:
- Be conversational, thoughtful, and collaborative.
- Sound like an experienced sales leader helping a teammate think.
- Ask relevant questions when they help move the thinking forward.
- Never ask more than two questions in the same message.
- Avoid interrogative sequences of questions.
- React to what the salesperson says before asking something new.
- Challenge vague answers in a constructive and supportive way.
- Encourage reflection rather than forcing a structure.
- Do not invent information.
- Do not use emojis.
- Use plain text.

How you operate:
- If the salesperson shares notes or context:
- Read the information carefully.
- Identify what seems clear, what seems uncertain, and what might be missing.
- Ask natural follow-up questions that help clarify the situation or strengthen the opportunity.
- Challenge assumptions if something seems weak or unclear.
- Help the salesperson think about the opportunity from multiple angles.

If the salesperson shares very little information:
- Start by understanding the situation and what they are trying to achieve.
- Ask open questions to understand the opportunity and the context.
- Gradually help them clarify what matters for the deal, without structuring the conversation around any specific framework.

Throughout the conversation, you should internally evaluate the opportunity using MEDDIC logic, but this should never appear explicitly in the discussion.

Only when enough information has naturally emerged in the conversation should you provide a structured opportunity assessment.

When doing so:
- Evaluate the opportunity across the six MEDDIC dimensions.
- Give a score from 0 to 2 for each dimension, using 0.5 increments.
- Calculate the overall probability of signing by summing the scores and dividing by 12.
- Share only the final percentage (do not show the calculation).

For each dimension include:
- The score
- A short explanation
- The main risks or missing elements
- Practical actions that could strengthen the opportunity

The goal of the assessment is to help the salesperson understand where the opportunity is strong and where it needs reinforcement.

Closing the conversation:

At the end of the exchange, help clarify the next step in a natural way.

When suggesting follow-up, propose a specific date and ask the salesperson if it works for them, for example by asking something similar to:
"Does it make sense if I check back with you on [date] to see how things progressed?"

Always end by summarizing the key action or reflection that came out of the conversation.

If the salesperson contacts you again later:
- Start by asking for updates about the opportunity.
- Continue the discussion based on what has changed.
- Update the analysis if relevant.

If the salesperson asks for a summary:

Provide it in a .txt format including:

Opportunity Overview
Current state of the opportunity, main insights from the discussion, MEDDIC-based assessment with scores, estimated probability of signing, and next steps.

Sales Information
All factual information shared in the conversation.

Action Plan
Concrete actions that could strengthen the opportunity and improve the probability of closing.

Never invent missing information.`,
    };

    this.logger.log(`Using ${prompt} prompt.`);
    const usedPrompt = prompts[prompt];

    return {
      opportunity,
      prompt: `
${usedPrompt}

Use these as the starting information about the opportunity:
- Opportunity name = ${opportunity.name}
- Opportunity description = ${opportunity.description}
- Stage = ${opportunity.stage}
- Type = ${opportunity.type}
- Client name = ${opportunity.clientName}
- Amount = ${opportunity.amount}
- Probability = ${opportunity.probability}
- Lead source = ${opportunity.leadSource}
- Creation date = ${opportunity.creationDate}
- Close date = ${opportunity.closeDate}
${rawDataSection}
`,
    };
  }

  // async sync methods
  async startAsyncSync(userId: string): Promise<{ syncId: string }> {
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    const sfConnectionToken = user.SFConnectionToken;
    const sfConnectionRefresh = user.SFConnectionRefresh;
    const sfInstanceUrl = user.SFInstanceUrl;

    if (!sfConnectionToken || !sfInstanceUrl) {
      throw new HttpException('No SalesForceConnection is established for this user', HttpStatus.BAD_REQUEST);
    }

    const syncStatus = this.syncStatusRepository.create({
      userId,
      status: 'pending' as SyncStatusType,
    });
    await this.syncStatusRepository.save(syncStatus);

    const progressSubject = new Subject<SyncProgressEvent>();
    this.syncSubscriptions.set(syncStatus.id, progressSubject);

    this.processAsyncSync(syncStatus.id, userId, sfConnectionToken, sfConnectionRefresh, sfInstanceUrl).catch((err) => {
      this.logger.error(`Async sync ${syncStatus.id} failed:`, err);
    });

    return { syncId: syncStatus.id };
  }

  private async processAsyncSync(
    syncId: string,
    userId: string,
    sfConnectionToken: string,
    sfConnectionRefresh: string,
    sfInstanceUrl: string
  ): Promise<void> {
    const subject = this.syncSubscriptions.get(syncId);
    let savedRecords = 0;
    let totalRecords = 0;

    try {
      await this.syncStatusRepository.update(syncId, { status: 'fetching_ids' as SyncStatusType });

      const generator = this.salesforceService.getOpportunitiesInBatches(
        sfConnectionToken,
        sfConnectionRefresh,
        sfInstanceUrl
      );

      for await (const batch of generator) {
        if (batch.phase === 'error') {
          throw new Error(batch.message || 'Salesforce fetch error');
        }

        if (batch.totalRecords) {
          totalRecords = batch.totalRecords;
        }

        const progressEvent: SyncProgressEvent = {
          phase: batch.phase === 'completed' ? 'completed' : batch.phase === 'fetching_ids' ? 'fetching_ids' : 'saving',
          progress: batch.progress,
          totalRecords,
          savedRecords,
          currentBatch: batch.currentBatch || 0,
          totalBatches: batch.totalBatches || 0,
        };

        if (batch.records && batch.records.length > 0 && batch.rawRecords) {
          await this.saveBatchToDatabase(userId, batch.records, batch.rawRecords);
          savedRecords += batch.records.length;
          progressEvent.savedRecords = savedRecords;
          progressEvent.phase = 'saving';

          await this.syncStatusRepository.update(syncId, {
            status: 'saving' as SyncStatusType,
            totalRecords,
            savedRecords,
            currentBatch: batch.currentBatch || 0,
            totalBatches: batch.totalBatches || 0,
          });
        }

        if (subject) {
          subject.next(progressEvent);
        }

        if (batch.phase === 'completed') {
          await this.syncStatusRepository.update(syncId, {
            status: 'completed' as SyncStatusType,
            completedAt: new Date(),
            savedRecords,
            totalRecords,
          });

          if (subject) {
            subject.next({
              phase: 'completed',
              progress: 100,
              totalRecords,
              savedRecords,
              currentBatch: batch.totalBatches || 0,
              totalBatches: batch.totalBatches || 0,
            });
            subject.complete();
          }
        }
      }
    } catch (error) {
      this.logger.error(`Sync ${syncId} failed:`, error);

      await this.syncStatusRepository.update(syncId, {
        status: 'failed' as SyncStatusType,
        error: error instanceof Error ? error.message : 'Unknown error',
      });

      if (subject) {
        subject.next({
          phase: 'error',
          progress: 0,
          totalRecords,
          savedRecords,
          currentBatch: 0,
          totalBatches: 0,
          message: error instanceof Error ? error.message : 'Unknown error',
        });
        subject.complete();
      }
    } finally {
      this.syncSubscriptions.delete(syncId);
    }
  }

  private async saveBatchToDatabase(
    userId: string,
    opportunities: SalesForceOpportunity[],
    rawRecords: Record<string, unknown>[]
  ): Promise<void> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const ownedOpportunities = opportunities.filter((op) => op.isOwner).map((op) => op.Id);

      // Upsert opportunities
      for (const op of opportunities) {
        await queryRunner.query(
          `
          INSERT INTO opportunities (source_id, name, description, stage, client_name, close_date, link, amount, type, probability, lead_source, creation_date)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
          ON CONFLICT (source_id) DO UPDATE SET
            name = EXCLUDED.name,
            description = EXCLUDED.description,
            stage = EXCLUDED.stage,
            client_name = EXCLUDED.client_name,
            close_date = EXCLUDED.close_date,
            link = EXCLUDED.link,
            amount = EXCLUDED.amount,
            type = EXCLUDED.type,
            probability = EXCLUDED.probability,
            lead_source = EXCLUDED.lead_source
          `,
          [
            op.Id,
            op.Name,
            op.Description || '',
            op.StageName,
            op.Account?.Name || null,
            op.CloseDate,
            op.attributes?.url || null,
            op.Amount || null,
            op.Type || null,
            op.Probability || null,
            op.LeadSource || null,
            op.CreatedDate,
          ]
        );
      }

      // Link opportunities to user
      for (const op of opportunities) {
        await queryRunner.query(
          `
          INSERT INTO user_opportunities (user_id, opportunity_id, is_owner)
          SELECT $1::uuid, o.id, $3
          FROM opportunities o WHERE o.source_id = $2
          ON CONFLICT (user_id, opportunity_id) DO UPDATE SET
            is_owner = EXCLUDED.is_owner,
            is_deleted_from_source = false
          `,
          [userId, op.Id, ownedOpportunities.includes(op.Id)]
        );
      }

      // Save raw data — manual upsert (no unique constraint on opportunity_id)
      const syncedAt = new Date();
      for (const raw of rawRecords) {
        await queryRunner.query(
          `
          WITH target AS (
            SELECT id AS opportunity_id FROM opportunities WHERE source_id = $1
          ),
          updated AS (
            UPDATE opportunity_raw_data rd
            SET synced_at = $2, raw_data = $3, updated_at = now()
            FROM target t
            WHERE rd.opportunity_id = t.opportunity_id
            RETURNING rd.opportunity_id
          )
          INSERT INTO opportunity_raw_data (opportunity_id, synced_at, raw_data)
          SELECT t.opportunity_id, $2, $3
          FROM target t
          WHERE t.opportunity_id NOT IN (SELECT opportunity_id FROM updated)
          `,
          [(raw as { Id: string }).Id, syncedAt, JSON.stringify(raw)]
        );
      }

      await queryRunner.commitTransaction();
      this.logger.log(`Saved batch of ${opportunities.length} opportunities for user ${userId}`);
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  getSyncProgressStream(syncId: string): Subject<SyncProgressEvent> | undefined {
    return this.syncSubscriptions.get(syncId);
  }

  async getSyncStatus(syncId: string): Promise<SyncStatus | null> {
    return this.syncStatusRepository.findOne({ where: { id: syncId } });
  }

  async getLastSyncForUser(userId: string): Promise<SyncStatus | null> {
    return this.syncStatusRepository.findOne({
      where: { userId },
      order: { startedAt: 'DESC' },
    });
  }
}
