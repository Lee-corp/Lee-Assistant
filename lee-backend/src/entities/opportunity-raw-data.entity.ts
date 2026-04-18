import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Opportunity } from './opportunity.entity';

@Entity('opportunity_raw_data')
export class OpportunityRawData {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'opportunity_id', type: 'uuid' })
  opportunityId: string;

  // Logically one-to-one, but no DB unique constraint (matches lee-backend-v2 schema).
  // Application code enforces single raw_data row per opportunity via the upsert in
  // OpportunityService.saveBatchToDatabase / bulk insert paths.
  @ManyToOne(() => Opportunity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity: Opportunity;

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
