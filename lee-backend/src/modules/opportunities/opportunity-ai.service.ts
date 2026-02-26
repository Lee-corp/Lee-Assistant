import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI, { AzureOpenAI } from 'openai';
import { SalesForceOpportunityType } from '../../types/salesforce.types';

export interface ExtractedFields {
  name?: string;
  description?: string;
  stage?: string;
  clientName?: string;
  closeDate?: string;
  amount?: number;
  type?: SalesForceOpportunityType;
  probability?: number;
  leadSource?: string;
}

export interface MissingFieldQuestion {
  field: string;
  question: string;
}

export interface ExtractResult {
  extracted: ExtractedFields;
  missing: MissingFieldQuestion[];
}

export interface ChangesResult {
  updatedFields: ExtractedFields;
}

export interface ConversationalExtractResult {
  extracted: ExtractedFields;
  status: 'ready' | 'needs_more_info';
  followUp: string | null;
}

const FIELD_EXTRACTION_SCHEMA = {
  name: 'field_extraction',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      extracted: {
        type: 'object',
        properties: {
          name: { type: ['string', 'null'] },
          description: { type: ['string', 'null'] },
          stage: { type: ['string', 'null'] },
          clientName: { type: ['string', 'null'] },
          closeDate: { type: ['string', 'null'] },
          amount: { type: ['number', 'null'] },
          type: { type: ['string', 'null'] },
          probability: { type: ['number', 'null'] },
          leadSource: { type: ['string', 'null'] },
        },
        required: ['name', 'description', 'stage', 'clientName', 'closeDate', 'amount', 'type', 'probability', 'leadSource'],
        additionalProperties: false,
      },
      missing: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            field: { type: 'string' },
            question: { type: 'string' },
          },
          required: ['field', 'question'],
          additionalProperties: false,
        },
      },
    },
    required: ['extracted', 'missing'],
    additionalProperties: false,
  },
};

const CONVERSATIONAL_EXTRACT_SCHEMA = {
  name: 'conversational_extraction',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      extracted: {
        type: 'object',
        properties: {
          name: { type: ['string', 'null'] },
          description: { type: ['string', 'null'] },
          stage: { type: ['string', 'null'] },
          clientName: { type: ['string', 'null'] },
          closeDate: { type: ['string', 'null'] },
          amount: { type: ['number', 'null'] },
          type: { type: ['string', 'null'] },
          probability: { type: ['number', 'null'] },
          leadSource: { type: ['string', 'null'] },
        },
        required: ['name', 'description', 'stage', 'clientName', 'closeDate', 'amount', 'type', 'probability', 'leadSource'],
        additionalProperties: false,
      },
      status: { type: 'string', enum: ['ready', 'needs_more_info'] },
      followUp: { type: ['string', 'null'] },
    },
    required: ['extracted', 'status', 'followUp'],
    additionalProperties: false,
  },
};

const CHANGES_SCHEMA = {
  name: 'changes_extraction',
  strict: true,
  schema: {
    type: 'object',
    properties: {
      updatedFields: {
        type: 'object',
        properties: {
          name: { type: ['string', 'null'] },
          description: { type: ['string', 'null'] },
          stage: { type: ['string', 'null'] },
          clientName: { type: ['string', 'null'] },
          closeDate: { type: ['string', 'null'] },
          amount: { type: ['number', 'null'] },
          type: { type: ['string', 'null'] },
          probability: { type: ['number', 'null'] },
          leadSource: { type: ['string', 'null'] },
        },
        required: ['name', 'description', 'stage', 'clientName', 'closeDate', 'amount', 'type', 'probability', 'leadSource'],
        additionalProperties: false,
      },
    },
    required: ['updatedFields'],
    additionalProperties: false,
  },
};

@Injectable()
export class OpportunityAiService {
  private client: OpenAI | AzureOpenAI;

  constructor(private configService: ConfigService) {
    if (this.configService.get('LLM_PROVIDER') === 'openai') {
      this.client = new OpenAI({
        apiKey: this.configService.get('LLM_API_KEY'),
      });
    } else if (this.configService.get('LLM_PROVIDER') === 'azure') {
      this.client = new AzureOpenAI({
        apiKey: this.configService.get('LLM_API_KEY'),
        apiVersion: this.configService.get('LLM_API_VERSION'),
        baseURL: this.configService.get('LLM_ENDPOINT'),
      });
    } else {
      throw new Error(`Unsupported LLM provider: ${this.configService.get('LLM_PROVIDER')}`);
    }
  }

  async conversationalExtract(messages: Array<{ role: string; content: string }>): Promise<ConversationalExtractResult> {
    const response = await this.client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a friendly sales assistant helping create a new opportunity in a CRM. Your job is to gather opportunity details through natural conversation.

Fields to gather:
- name (REQUIRED): The opportunity name/title
- stage (REQUIRED): Sales stage — one of: "Prospecting", "Qualification", "Needs Analysis", "Value Proposition", "Id. Decision Makers", "Perception Analysis", "Proposal/Price Quote", "Negotiation/Review", "Closed Won", "Closed Lost"
- closeDate (REQUIRED): Expected close date (ISO 8601 format, e.g., "2025-03-15")
- description: A brief description of the deal
- clientName: The client/company name
- amount: Deal value in dollars
- type: One of: "New Customer", "Existing Customer - Upgrade", "Existing Customer - Replacement", "Existing Customer - Downgrade", "Channel Sale", "Resale", "Renewal", "Add-on Business", "Expansion", "Upsell", "Downsell", "Other"
- probability: Win probability (0-100)
- leadSource: How the lead was sourced

Rules:
1. Extract whatever info you can from the conversation so far into the "extracted" object.
2. If you have ALL 3 required fields (name, stage, closeDate) AND you've had a reasonable chance to ask about optional fields, set status to "ready" and followUp to null.
3. If required fields are missing OR the user just started and you haven't asked about optional fields yet, set status to "needs_more_info" and provide a friendly followUp message asking about the missing info. Ask about 2-3 fields at a time, not all at once.
4. If the user's message is vague (e.g., "I want to create a deal"), don't guess — ask for specifics.
5. Set fields to null if not mentioned or inferrable.
6. Be conversational and natural in your followUp messages.`,
        },
        ...messages.map((m) => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        })),
      ],
      response_format: {
        type: 'json_schema',
        json_schema: CONVERSATIONAL_EXTRACT_SCHEMA,
      },
    });

    const result = JSON.parse(response.choices[0].message.content!);

    // Strip null values from extracted
    const extracted: ExtractedFields = {};
    for (const [key, value] of Object.entries(result.extracted)) {
      if (value !== null) {
        extracted[key] = value;
      }
    }

    return {
      extracted,
      status: result.status,
      followUp: result.followUp,
    };
  }

  async extractFields(description: string): Promise<ExtractResult> {
    const response = await this.client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a sales opportunity data extractor. Extract opportunity fields from the user's natural language description.

Fields to extract:
- name: The opportunity name/title
- description: A brief description
- stage: The sales stage (e.g., "Prospecting", "Qualification", "Needs Analysis", "Value Proposition", "Id. Decision Makers", "Perception Analysis", "Proposal/Price Quote", "Negotiation/Review", "Closed Won", "Closed Lost")
- clientName: The client/company name
- closeDate: Expected close date (ISO 8601 format, e.g., "2025-03-15")
- amount: Deal value in dollars
- type: One of: "New Customer", "Existing Customer - Upgrade", "Existing Customer - Replacement", "Existing Customer - Downgrade", "Channel Sale", "Resale", "Renewal", "Add-on Business", "Expansion", "Upsell", "Downsell", "Other"
- probability: Win probability (0-100)
- leadSource: How the lead was sourced

Set fields to null if not mentioned. The required fields are: name, stage, closeDate. Only include these in the "missing" array when they cannot be inferred from the description. For each missing required field, provide a short, friendly question asking the user for that information.`,
        },
        { role: 'user', content: description },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: FIELD_EXTRACTION_SCHEMA,
      },
    });

    const result = JSON.parse(response.choices[0].message.content!);

    // Strip null values from extracted
    const extracted: ExtractedFields = {};
    for (const [key, value] of Object.entries(result.extracted)) {
      if (value !== null) {
        extracted[key] = value;
      }
    }

    return { extracted, missing: result.missing };
  }

  async compileConfirmation(fields: ExtractedFields): Promise<string> {
    const response = await this.client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a helpful sales assistant. Compile a clear, concise confirmation summary of the opportunity details provided. Format it nicely with labels and values. At the end, remind the user that they can change any fields after saving. Do not use markdown headers - just use plain text with line breaks.`,
        },
        {
          role: 'user',
          content: `Here are the opportunity details to summarize:\n${JSON.stringify(fields, null, 2)}`,
        },
      ],
    });

    return response.choices[0].message.content!;
  }

  async processChanges(currentFields: ExtractedFields, changeDescription: string): Promise<ExtractedFields> {
    const response = await this.client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a sales opportunity data editor. The user wants to change some fields of an existing opportunity. Given the current fields and the user's change request, return ALL fields with the requested changes applied. Keep unchanged fields at their current values. Set a field to null only if the user explicitly asks to remove it.

Current opportunity fields:
${JSON.stringify(currentFields, null, 2)}`,
        },
        { role: 'user', content: changeDescription },
      ],
      response_format: {
        type: 'json_schema',
        json_schema: CHANGES_SCHEMA,
      },
    });

    const result = JSON.parse(response.choices[0].message.content!);

    // Strip null values
    const updatedFields: ExtractedFields = {};
    for (const [key, value] of Object.entries(result.updatedFields)) {
      if (value !== null) {
        updatedFields[key] = value;
      }
    }

    return updatedFields;
  }
}
