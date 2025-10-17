import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn
} from 'typeorm';
import { Message, UserOpportunity } from '.';

@Entity('conversation')
export class Conversation {
  // Using threadId provided by the OpenAI API as primary key.
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'timestamp', name: 'conversation_start_date', nullable: true })
  conversationStartDate?: Date;

  @Column({ name: 'model' })
  model: string;

  @OneToOne(() => UserOpportunity, (opportunity) => opportunity.conversation)
  userOpportunity: UserOpportunity;

  @OneToMany(() => Message, (message) => message.conversation, { cascade: true })
  @JoinColumn()
  messages: Message[]

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @Column({ name: 'last_response_id', nullable: true })
  lastResponseId?: string

  @Column({ type: 'timestamp', name: 'last_message_timestamp', nullable: true })
  lastMessageTimestamp?: Date;
}
