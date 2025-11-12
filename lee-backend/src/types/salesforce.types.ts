export enum SalesForceOpportunityStageStatus {
  won = 'won',
  lost = 'lost',
  open = 'open',
}

export enum SalesForceOpportunityType  {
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
};

export type SalesForceAccount = {
    Id: string;
    Name: string;
    Type?: string;
    Industry?: string;
    Rating?: string;
    Phone?: string;
    Website?: string;
    AnnualRevenue?: number;
    NumberOfEmployees?: number;
    OwnerId?: string;
  
    BillingStreet?: string;
    BillingCity?: string;
    BillingState?: string;
    BillingPostalCode?: string;
    BillingCountry?: string;
  
    ShippingStreet?: string;
    ShippingCity?: string;
    ShippingState?: string;
    ShippingPostalCode?: string;
    ShippingCountry?: string;
  
    Description?: string;
    CreatedDate?: Date; 
    LastModifiedDate?: Date; 

  // Custom fields to be added
  [key: string]: any;
};

export type SalesForceOpportunity = {
  // IDs
  Id: string;
  CampaignId?: string;
  OwnerId?: string;
  AccountId: string,
  CreatedById: string,
  LastModifiedById: string,
  isOwner?: boolean,

  // Names
  Name: string;
  StageName: string; // to be remapped with enum
  ForecastCategoryName: string,

  // Other
  Amount?: number;
  Account?: SalesForceAccount; // Related Account
  Type?: SalesForceOpportunityType;
  Probability?: number;
  LeadSource?: string;
  ForecastCategory?: string;
  NextStep?: string;
  Description?: string;
  // attributes?: {
  //   type?: string;
  //   url?: string;
  // };

  // dates
  CloseDate: Date;
  CreatedDate: Date; 
  LastViewedDate: Date,
  LastReferencedDate: Date,
  LastModifiedDate?: Date;
  SystemModstamp: Date,

  // status flags
  IsDeleted: boolean,
  IsClosed: boolean,
  IsWon: boolean,
  HasOpenActivity: boolean,
  HasOverdueTask: boolean,
  HasOpportunityLineItem: boolean,

  // Custom fields to be added
  [key: string]: any;

  // Fiscal
  FiscalQuarter: number,
  FiscalYear: number,
  Fiscal: string,
};

export type SalesForceOpportunityResponse = {
  records: SalesForceOpportunity[];
  done: boolean;
  totalSize: number;
}
