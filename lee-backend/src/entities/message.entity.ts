import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn
} from 'typeorm';
import { Conversation } from '.';

@Entity('message')
export class Message {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'role' })
  role: 'user' | 'assistant';

  @Column({ name: 'content' })
  content: string

  @Column({ name: 'audio_base64', type: 'text', nullable: true })
  audioBase64: string | null;

  @Column({ name: 'audio_mime_type', type: 'varchar', nullable: true })
  audioMimeType: string | null;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages)
  conversation: Conversation;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

