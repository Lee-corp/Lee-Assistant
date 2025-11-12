import { Column, Entity, JoinColumn, ManyToOne, OneToOne, PrimaryColumn } from 'typeorm'
import { Conversation, Opportunity, User } from '.';

@Entity('user_opportunities')
export class UserOpportunity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'opportunity_id', type: 'uuid'})
  opportunityId: string;

  @ManyToOne(() => User, (user) => user.opportunities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Opportunity, (opp) => opp.users, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'opportunity_id' })
  opportunity: Opportunity;

  @OneToOne(() => Conversation, { nullable: true, cascade: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'conversation_id' }) // This adds the FK to *this* table
  conversation?: Conversation | null;

  @Column({ name: 'is_deleted_from_source', default: false })
  isDeletedFromSource: boolean;

  @Column({ name: 'is_owner', default: false })
  isOwner: boolean;
}
