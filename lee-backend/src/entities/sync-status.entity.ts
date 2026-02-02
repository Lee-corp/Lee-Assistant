import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type SyncStatusType = 'pending' | 'fetching_ids' | 'fetching_records' | 'saving' | 'completed' | 'failed';

@Entity('sync_status')
export class SyncStatus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ default: 'pending' })
  status: SyncStatusType;

  @Column({ name: 'total_records', default: 0 })
  totalRecords: number;

  @Column({ name: 'saved_records', default: 0 })
  savedRecords: number;

  @Column({ name: 'current_batch', default: 0 })
  currentBatch: number;

  @Column({ name: 'total_batches', default: 0 })
  totalBatches: number;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @CreateDateColumn({ name: 'started_at' })
  startedAt: Date;

  @Column({ type: 'timestamp', name: 'completed_at', nullable: true })
  completedAt: Date | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
