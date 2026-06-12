import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '.';

export enum OrgFeatures {
  Modjo = 'modjo',
}

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ name: 'email_suffixes', type: 'text', array: true, default: [] })
  emailSuffixes: string[];

  @Column({ nullable: true })
  website: string;

  @Column({
    type: 'text',
    array: true,
    default: [],
  })
  features: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => User, (user) => user.organization)
  users: User[];
}
