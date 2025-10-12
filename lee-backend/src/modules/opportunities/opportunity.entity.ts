import { SalesForceOpportunityType } from 'src/types';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Conversation } from '../chat/conversation.entity';
import { Document } from '../documents/document.entity';
import { User } from '../users/user.entity';

@Entity('opportunities')
export class Opportunity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'salesforce_opportunity_id' })
  salesforceOpportunityId: string;

  @Column({ name: 'name' })
  name: string;

  @Column({ name: 'description' })
  description: string;

  @Column({ name: 'stage' })
  stage: string;

  @Column({ name: 'client_name', nullable: true })
  clientName?: string;

  @Column({ type: 'timestamp', name: 'close_date' })
  closeDate: Date;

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

  @ManyToOne(() => User, (user) => user.opportunities)
  user: User;

  @OneToMany(() => Document, (document) => document.opportunity)
  documents: Document[];

  // TODO: add remaining attributes and ability to have custom attributes

  @OneToOne(() => Conversation, (thread) => thread.opportunity, { cascade: true })
  @JoinColumn({ name: 'conversation_id' })
  conversation: Conversation;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  
}
