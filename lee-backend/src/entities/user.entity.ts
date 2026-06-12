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
import { Account, Organization, UserOpportunity } from '.';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'first_name', nullable: true })
  firstName: string;

  @Column({ name: 'last_name', nullable: true })
  lastName: string;

  @ManyToOne(() => Organization, (organization) => organization.users, { nullable: true })
  @JoinColumn({ name: 'org_id' })
  organization: Organization;

  @Column({ name: 'organization_website', nullable: true })
  organizationWebsite: string;

  @Column({ name: 'sf_connection_token', nullable: true })
  SFConnectionToken: string;

  @Column({ name: 'sf_connection_refresh', nullable: true })
  SFConnectionRefresh: string;

  @Column({ name: 'sf_instance_url', nullable: true })
  SFInstanceUrl: string;

  @Column({ name: 'refresh_token', nullable: true })
  refreshToken: string;

  @OneToMany(() => UserOpportunity, (opportunity) => opportunity.user, { onDelete: 'CASCADE' })
  opportunities: UserOpportunity[];

  @OneToOne(() => Account, (account) => account.user)
  account: Account;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
