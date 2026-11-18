// file to be refactored

export type AuthenticationPayload = {
  username: string;
  password: string;
};

export type AuthTokensResponse = {
  access_token: string;
  refresh_token: string;
  requires_verification?: boolean;
};

export type RegistrationPayload = {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  organizationWebsite?: string;
};

export type ValidateUserPayload = {
  token: string;
}

export enum SalesForceOpportunityType {
  NewCustomer = "New Customer",
  ExistingCustomerUpgrade = "Existing Customer - Upgrade",
  ExistingCustomerReplacement = "Existing Customer - Replacement",
  ExistingCustomerDowngrade = "Existing Customer - Downgrade",
  ChannelSale = "Channel Sale",
  Resale = "Resale",
  Renewal = "Renewal",
  AddOnBusiness = "Add-on Business",
  Expansion = "Expansion",
  Upsell = "Upsell",
  Downsell = "Downsell",
  Other = "Other"
}

export interface Conversation {
  id: string;
  conversationStartDate?: Date;
  model: string;
  opportunity: Opportunity;
  messages: Message[];
  createdAt: Date;
  lastResponseId?: string;
  lastMessageTimestamp?: Date;
}

export interface IntegrationInfo {
  key: string;
  isEnabled: boolean;
  isAvailable: boolean;
  comingSoon: boolean;
}

export interface McpConnectionInfo {
  enabled: boolean;
  serverUrl: string | null;
  transport: string;
  auth: string;
  tools: string[];
}

export interface User {
  id: string;

  isConnectedToSF: boolean,
  has_modjo_access?: boolean,
  hasGoogleAccount?: boolean,
  hasGmailAccess?: boolean,
  gmailReauthRequired?: boolean,
  gmailAccount?: string | null,

  integrations?: IntegrationInfo[];
  hasCompletedOnboarding?: boolean;
  orgId?: string | null;

  opportunities: Opportunity[];

  SFInstanceUrl?: string;

  account: Account;

  createdAt: Date;

  updatedAt: Date;
}

export interface Account {
  id: string;
  username: string;
  hashedPassword: string;

  user: User;

  createdAt: Date;
  updatedAt: Date;
}
export interface Opportunity {
  id: string;
  salesforceOpportunityId?: string;
  name: string;
  description: string;
  stage?: string;
  clientName?: string;
  closeDate?: Date;
  link?: string;
  amount?: number;
  type?: SalesForceOpportunityType;
  probability?: number;
  leadSource?: string;
  meddic_analysis?: string;
  modjo_deal_id?: string;
  has_modjo_calls?: boolean;
  creationDate?: Date;

  user?: User;

  documents?: Document[];

  messageCount?: number;

  createdAt?: Date;
  updatedAt?: Date;
}

export interface CreateOpportunityDto {
  name: string;
  description?: string;
  stage: string;
  clientName?: string;
  closeDate: Date | string;
  amount?: number;
  type?: SalesForceOpportunityType;
  probability?: number;
  leadSource?: string;
}

export interface UpdateOpportunityDto {
  name?: string;
  description?: string;
  stage?: string;
  clientName?: string;
  closeDate?: Date | string;
  amount?: number;
  type?: SalesForceOpportunityType;
  probability?: number;
  leadSource?: string;
}
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  conversation: Conversation;
  createdAt: Date;
}

export interface FollowUpButton {
  label: string,
  action: string
}

export interface ChatMessage {
  id: string,
  conversation_id: string,
  role: string,
  type?: string,
  content: string,
  created_at?: string,
  buttons?: FollowUpButton[],
  // Chat attachment fields (feature-flagged, see ~Shared/Attachments)
  attachments?: { name: string, size?: number, type?: string }[],
  // Event message fields
  reminder_title?: string,
  reminder_description?: string | null,
  reminder_date?: string,
  dismissed_at?: string,
  // visualization?: Visualization[]
}


export type SalesforceConnectionPayload = {
  accessToken: string;
  instanceUrl: string;
}

// AI Opportunity Creation types

export type CreateOpportunityPhase =
  | 'describe'
  | 'extracting'
  | 'compiling'
  | 'confirming'
  | 'saving'
  | 'saved'
  | 'updating';

export type CreateOppMessageType = 'request' | 'resolution' | 'finish';

export interface OpportunityFields {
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

export interface AiExtractResult {
  extracted: OpportunityFields;
  missing: MissingFieldQuestion[];
}

export interface ConversationalExtractResult {
  extracted: OpportunityFields;
  status: 'ready' | 'needs_more_info';
  followUp: string | null;
}
