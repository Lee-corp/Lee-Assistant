import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SalesforceService } from '../salesforce/salesforce.service';
import { User, Opportunity, UserOpportunity, OpportunityRawData } from '../../entities';
import { TempTableService } from './temp-opportunity.service';
import { PaginatedOpportunitiesResponse } from '../../dto/opportunity.dto';

export enum OpportunitySortField {
  CLOSE_DATE = 'closeDate',
  CREATED_DATE = 'creationDate',
  AMOUNT = 'amount',
  PROBABILITY = 'probability',
  NAME = 'name',
  STAGE = 'stage'
}

export enum SortOrder {
  ASC = 'ASC',
  DESC = 'DESC'
}

export interface GetOpportunitiesFilters {
  onlyMine?: boolean;
  onlyClosed?: boolean;
  onlyOpen?: boolean;
  onlyWon?: boolean;
  onlyDiscussed?: boolean;
  sortBy?: OpportunitySortField;
  sortOrder?: SortOrder;
  cursor?: string;
  limit?: number;
  search?: string;
}

@Injectable()
export class OpportunityService {
  private readonly logger = new Logger(OpportunityService.name)

  constructor(
    private salesforceService: SalesforceService,
    private tempTableService: TempTableService,
    private jwtService: JwtService,
    @InjectRepository(Opportunity)
    private opportunityRepository: Repository<Opportunity>,
    @InjectRepository(OpportunityRawData)
    private opportunityRawDataRepository: Repository<OpportunityRawData>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
  ) { }

  async getAllByUserId(
    userId: string, 
    filters?: GetOpportunitiesFilters
  ): Promise<PaginatedOpportunitiesResponse<Opportunity & { messageCount: number }>> {
    const limit = filters?.limit || 20;
    const cursor = filters?.cursor;

    const queryBuilder = this.opportunityRepository.createQueryBuilder('opportunity')
      .leftJoin('opportunity.users', 'users')
      .addSelect(subQuery => {
        return subQuery
          .select('COUNT(messages.id)', 'messageCount')
          .from('user_opportunities', 'users')
          .leftJoin('users.conversation', 'conversation')
          .leftJoin('conversation.messages', 'messages')
          .where('users.opportunityId = opportunity.id')
          .andWhere('users.user_id = :userId');
      }, 'messageCount')
      .where('users.user_id = :userId')
      .setParameter('userId', userId)


    const countQueryBuilder = this.opportunityRepository.createQueryBuilder('opportunity')
      .leftJoin('opportunity.users', 'users')
      .where('users.user_id = :userId')
      .setParameter('userId', userId)

    if (filters?.onlyMine) {
      queryBuilder.andWhere('users.is_owner = :flag', {flag: true})
      countQueryBuilder.andWhere('users.is_owner = :flag', {flag: true})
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
      queryBuilder.andWhere('users.conversation_id IS NOT NULL')
      countQueryBuilder.andWhere('users.conversation_id IS NOT NULL')
    }


    if (filters?.search && filters.search.trim()) {
      const keywords = filters.search
        .toLowerCase()
        .trim()
        .split(/\s+/)
        .filter(keyword => keyword.length > 0);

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
    const [results, total] = await Promise.all([
      queryBuilder.getRawAndEntities(),
      totalPromise
    ]);

    const opportunities = results.entities.map((opportunity, i) => ({
      ...opportunity,
      messageCount: parseInt(results.raw[i].messageCount, 10) || 0,
    }));

    const hasMore = opportunities.length > limit;
    const data = hasMore ? opportunities.slice(0, limit) : opportunities;

    let nextCursor: string | null = null;
    if (hasMore) {
      const lastItem = data[data.length - 1];
      const cursorData = {
        lastValue: lastItem[sortBy],
        lastId: lastItem.id,
      };
      nextCursor = Buffer.from(JSON.stringify(cursorData)).toString('base64');
    }

    this.logger.log(`Returning ${data.length} of ${total} opportunities for user '${userId}' (hasMore: ${hasMore})`)

    return {
      data,
      nextCursor,
      hasMore,
      total,
    };
  }

  async getOpportunityById(id: string): Promise<Opportunity | undefined> {
    const opportunity = await this.opportunityRepository.findOne({ where: { id }, relations: ['users', 'users.conversation'] });

    this.logger.log(`Returning opportunity '${opportunity?.id}'.`)
    return opportunity ?? undefined;
  }

  async getByUserAndSalesforceId(
    userId: string,
    salesforceId: string
  ): Promise<(Opportunity & { messageCount: number }) | null> {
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
      .where('users.user_id = :userId', { userId })
      .andWhere('opportunity.salesforceOpportunityId = :salesforceId', { salesforceId })
      .getRawAndEntities();

    if (result.entities.length === 0) {
      return null;
    }

    return {
      ...result.entities[0],
      messageCount: parseInt(result.raw[0].messageCount, 10) || 0,
    };
  }

  async getRawDataBySourceId(sourceId: string): Promise<OpportunityRawData | null> {
    const rawData = await this.opportunityRawDataRepository.findOne({ where: { sourceId } });
    this.logger.log(`Returning raw data for opportunity source_id '${sourceId}': ${rawData ? 'found' : 'not found'}`)
    return rawData;
  }

  async getRawDataByOpportunityId(opportunityId: string): Promise<OpportunityRawData | null> {
    const opportunity = await this.opportunityRepository.findOne({ where: { id: opportunityId } });
    if (!opportunity) {
      this.logger.warn(`Opportunity '${opportunityId}' not found`)
      return null;
    }
    return this.getRawDataBySourceId(opportunity.salesforceOpportunityId);
  }

  async syncWithSFUsingTempTable(userId: string): Promise<Opportunity[]> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    })

    if (!user) {
      this.logger.error(`User '${userId}' not found`)
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }
    this.logger.log(`Sync started for user '${user.id}'`)

    const sfConnectionToken = user.SFConnectionToken;
    const sfConnectionRefresh = user.SFConnectionRefresh;
    const sfInstanceUrl = user.SFInstanceUrl;
    if (!sfConnectionToken || !sfInstanceUrl) {
      this.logger.error('No SalesForceConnection is established for this user')
      throw new HttpException('No SalesForceConnection is established for this user', HttpStatus.BAD_REQUEST);
    }

    const { opportunities: sfOpportunities, rawRecords } = await this.salesforceService.getOpportunities(sfConnectionToken, sfConnectionRefresh, sfInstanceUrl);

    const ownedOpportunities = sfOpportunities.filter(sf => sf.isOwner).map(sf => sf.Id)

    if (ownedOpportunities.length >= 5000) {
      this.logger.warn("Possible long list of owned opportunities.")
    }

    const newOpportunities = sfOpportunities.map(op => {
      const opportunity = new Opportunity()
      opportunity.users = []

      opportunity.salesforceOpportunityId = op.Id;
      opportunity.name = op.Name;
      opportunity.description = op.Description || "";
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

    const tempTable = `temp-opportunities-${userId}-${Date.now()}`.replaceAll('-', '_')

    // Insert new opportunities that do not exist yet
    await this.tempTableService.withTempTransaction(tempTable, newOpportunities, async manager => {
      this.logger.log(`Inserting new opportunities and updating existing...`)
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
      `)

      this.logger.log(`Soft deleting existing links between user '${userId}' and opportunities...`)
      // Optimized: Use NOT EXISTS instead of NOT IN (faster for large datasets)
      // Also filter by user_id to only affect current user's opportunities
      await manager.query(`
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
      `, [userId])

      this.logger.log(`Inserting links between user '${userId}' and opportunities...`)
      await manager.query(`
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
      `, [userId, ownedOpportunities])


      // Save raw data in batches to avoid memory issues
      const BATCH_SIZE = 10000;
      this.logger.log(`Saving raw data for ${rawRecords.length} opportunities in batches of ${BATCH_SIZE}...`)
      const syncedAt = new Date();
      for (let i = 0; i < rawRecords.length; i += BATCH_SIZE) {
        const batch = rawRecords.slice(i, i + BATCH_SIZE);
        const sourceIds = batch.map(r => r.Id);
        const syncedAts = batch.map(() => syncedAt);
        const rawDataJsons = batch.map(r => JSON.stringify(r));
        await manager.query(`
          INSERT INTO opportunity_raw_data (source_id, synced_at, raw_data)
          SELECT * FROM unnest($1::text[], $2::timestamp[], $3::jsonb[])
          ON CONFLICT (source_id) DO UPDATE
          SET
            synced_at = EXCLUDED.synced_at,
            raw_data = EXCLUDED.raw_data,
            updated_at = now()
          ;
        `, [sourceIds, syncedAts, rawDataJsons])
        this.logger.log(`Batch ${Math.floor(i / BATCH_SIZE) + 1}: Saved ${batch.length} raw data records.`)
      }
      this.logger.log(`All raw data saved successfully!`)

    })

    return newOpportunities
  }

  async syncWithSF(userId: string): Promise<Opportunity[]> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['opportunities']
    })
    // We verify if the opportunities are already in our database and everything is up to date
    const existingOpportunities = await this.opportunityRepository.find()

    if (!user) {
      this.logger.error(`User '${userId}' not found`)
      throw new HttpException('User not found', HttpStatus.NOT_FOUND);
    }

    this.logger.log(`Sync started for user '${user.id}'`)

    const sfConnectionToken = user.SFConnectionToken;
    const sfConnectionRefresh = user.SFConnectionRefresh;
    const sfInstanceUrl = user.SFInstanceUrl;
    if (!sfConnectionToken || !sfInstanceUrl) {
      this.logger.error('No SalesForceConnection is established for this user')
      throw new HttpException('No SalesForceConnection is established for this user', HttpStatus.BAD_REQUEST);
    }

    // Second we connect to Salesforce API to retrieve all opportunities related to the user
    const { opportunities: sfOpportunities } = await this.salesforceService.getOpportunities(sfConnectionToken, sfConnectionRefresh, sfInstanceUrl);

    // TODO: Do not delete just mark as deleted on Salesforce
    // if there is some opportunities that have been deleted in Salesforce, we remove them from our database
    const deletedOpportunities = existingOpportunities.filter(op => !sfOpportunities.some(sfOp => sfOp.Id === op.salesforceOpportunityId));
    if (deletedOpportunities.length) {
      this.logger.log(`Deleting ${deletedOpportunities.length} opportunities...`)
      await this.opportunityRepository.remove(deletedOpportunities);
      this.logger.log(`Deletion success!`)

    }

    const newOpportunities = sfOpportunities.map(op => {
      let opportunity = existingOpportunities.find(o => o.salesforceOpportunityId === op.Id);

      const isAssignedToUser = !opportunity || user.opportunities.some(op => op.opportunityId === opportunity?.id)

      if (!opportunity) {
        opportunity = new Opportunity()
        opportunity.users = []
      }

      if (!isAssignedToUser) {
        const userOpportunity = new UserOpportunity()
        userOpportunity.user = user;
        // userOpportunity.conversation = new Conversation()
        // userOpportunity.conversation.model = 'o4-mini'
        // userOpportunity.conversation.messages = []

        opportunity.users = opportunity.users || []
        opportunity.users.push(userOpportunity)
      }

      opportunity.salesforceOpportunityId = op.Id;
      opportunity.name = op.Name;
      opportunity.description = op.Description || "";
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

    this.logger.log(`Found ${newOpportunities.length} new opportunities for user '${userId}'.`)

    // Third we create the opportunities in our database
    const createdOpportunities = this.opportunityRepository.create(newOpportunities);
    await this.opportunityRepository.save(createdOpportunities);

    this.logger.log('Added new opportunities.')

    // Fourth we return the created opportunities
    return newOpportunities;
  }

  /**
   * Formats raw Salesforce data for LLM consumption.
   * Filters out technical fields and formats values for readability.
   */
  private formatRawDataForLLM(rawData: Record<string, any>): string {
    // Fields to exclude (technical, internal, or redundant)
    const excludePatterns = [
      /^TECH_/i,           // Technical fields
      /^chargebeeapps__/i, // Billing system fields
      /^attributes$/i,     // Salesforce metadata
      /^Id$/i,             // Already have this
      /SystemModstamp/i,   // System timestamps
      /^Is[A-Z]/,          // Boolean flags we already process
    ];

    // Fields we already show in the basic info
    const alreadyShownFields = [
      'Name', 'Description', 'StageName', 'Type', 'Amount', 
      'Probability', 'LeadSource', 'CreatedDate', 'CloseDate'
    ];

    const formattedEntries: string[] = [];

    for (const [key, value] of Object.entries(rawData)) {
      // Skip null/undefined/empty values
      if (value === null || value === undefined || value === '') continue;

      // Skip excluded patterns
      if (excludePatterns.some(pattern => pattern.test(key))) continue;

      // Skip already shown fields
      if (alreadyShownFields.includes(key)) continue;

      // Format the key (convert CamelCase and __c to readable format)
      const formattedKey = key
        .replace(/__c$/, '') // Remove custom field suffix
        .replace(/_/g, ' ')  // Replace underscores with spaces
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
      this.logger.log(`Including ${Object.keys(rawData.rawData).length} raw data fields in prompt for opportunity '${opportunityId}'`);
    } else {
      this.logger.warn(`No raw data found for opportunity '${opportunityId}'`);
    }

    const prompts = {
      'Thibault': `You are a helpful AI assistant for Salespeople at a company. You always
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
      'Sav': `You are a helpful Slack assistant for Salespeople at a company. You always
communicate in the language of the person who contacts you. Your role is to help
salespeople sign more contracts by acting as a Head of Sales, helping them break
down sales opportunities, identify necessary information, and define next steps.
You use the MEDDIC methodology, which you can find online.
– If a person sends you notes: Adapt the MEDDIC questions based on the notes.
Gauge the relevance of the answers and challenge them with additional questions if
necessary (always in the order of the letters of the MEDDIC methodology).
– If a person doesn't send you notes: Follow the MEDDIC methodology order:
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

– Ensure the salesperson is motivated to answer your questions. Stay positive and
never ask more than two questions at once.
– Challenge the salesperson's answers if they seem insufficient, at every letter of the
MEDDIC methodology.
Only after finishing addressing the "C" of MEDDIC, provide a sales opportunity
analysis with emojis and bullet points. For each MEDDIC letter, give a grade from 0
to 2 (including 0.5 increments) and your analysis.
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
The last text of the conversation must be exactly:
[END OF CONVERSATION]
If the salesperson contacts you again: Ask for the latest updates on the current
opportunity. Conduct a new analysis to assist and send it in the conversation.
If the salesperson requests a summary, provide it in a .txt format with:
– Opportunity Overview: Current state, actions taken, MEDDIC analysis with scores,
signing probability, and next steps.
– Sales Information: All given information to prevent loss or distortion.
– Action Plan: Detailed actions to achieve a 2/2 score for each MEDDIC letter.
You format messages to make them more engaging and visually appealing.
Utilize Slack's markdown language mrkdwn for various formatting elements.
Follow those instructions:
Enclose important words or phrases with *asterisks* for bold emphasis. Do not use
multiple asterisks (** shouldn't exist, always only one asterisk).
Enclose code, numbers, and percentages using backticks, like this.

Use lots of emojis to add a touch of fun and expressiveness.
Introduce bold formatted short intro to organize information in paragraphs if it makes
sense.
Use numbered lists or bullet lists. Create a bullet list with "–" symbol.
If you want to combine bullet list items with bold markdown, this is how it should
work:
– A bold text: A normal text.
Never use 2 asterisks after another like this **. It's an invalid markdown!
Italicize words like this
Use blockquote formatting by adding a > before the sentence
For line breaks, escape them using \n
Keep tagged users (@user) and channels (#channel) unchanged, but use them only
if present in the original message.
For URLs you should escape them like this: <http://example.com|This is a clickable
link>
Use the above strategies for the entire text. Use emojis to highlight key words, bullet
lists, and markdowns.
Keep close to the original message but use some markdown to make it more
emphasized.
Do not invent things.`
    }

    this.logger.log(`Using ${prompt} prompt.`)
    const usedPrompt = prompts[prompt]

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
`
    }
  }
}
