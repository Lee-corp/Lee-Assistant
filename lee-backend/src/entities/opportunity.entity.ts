import { SalesForceOpportunityType } from 'src/types';
import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Document, UserOpportunity } from '.';

@Entity('opportunities')
export class Opportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Using a generic name to prepare for other platforms later
  @Column({ name: 'source_id', unique: true, nullable: true })
  salesforceOpportunityId?: string;

  @Column({ name: 'name' })
  name: string;

  @Column({ name: 'description' })
  description: string;

  @Column({ name: 'stage', nullable: true })
  stage?: string;

  @Column({ name: 'client_name', nullable: true })
  clientName?: string;

  @Column({ name: 'modjo_deal_id', nullable: true })
  modjo_deal_id?: string;

  @Column({ type: 'timestamp', name: 'close_date', nullable: true })
  closeDate?: Date;

  @Column({ name: 'link', nullable: true })
  link?: string;

  @Column({ name: 'amount', type: 'decimal', precision: 10, scale: 2, nullable: true })
  amount?: number;

  @Column({ name: 'type', nullable: true })
  type?: SalesForceOpportunityType;

  @Column({ name: 'probability', nullable: true })
  probability?: number;

  @Column({ name: 'lead_source', nullable: true })
  leadSource?: string;

  @Column({ type: 'timestamp', name: 'creation_date' })
  creationDate: Date;

  @OneToMany(() => UserOpportunity, (user) => user.opportunity, { cascade: true })
  users: UserOpportunity[];

  @OneToMany(() => Document, (document) => document.opportunity)
  documents: Document[];

  // TODO: add remaining attributes and ability to have custom attributes

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
