import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('opportunity_raw_data')
export class OpportunityRawData {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Foreign key to Opportunity - unique to avoid duplicates
  @Column({ name: 'opportunity_id', unique: true })
  opportunityId: string;

  // Timestamp of when this data was synced from Salesforce
  @Column({ type: 'timestamp', name: 'synced_at' })
  syncedAt: Date;

  // Complete raw data from Salesforce as JSONB
  @Column({ type: 'jsonb', name: 'raw_data' })
  rawData: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
