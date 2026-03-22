import { Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import {
  Opportunity,
  User,
  Conversation,
  Message,
  UserOpportunity,
  Account,
  OpportunityRawData,
  SyncStatus,
} from '../../entities';
import { OpportunityService } from '../opportunities/opportunity.service';
import { SalesforceService } from '../salesforce/salesforce.service';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { TranscriptionService } from './transcription.service';
import { TempTableService } from '../opportunities/temp-opportunity.service';
import { AuthService } from '../auth/auth.service';
import { ReminderModule } from '../reminders/reminder.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      Opportunity,
      OpportunityRawData,
      Conversation,
      User,
      Message,
      UserOpportunity,
      SyncStatus,
    ]),
    ReminderModule,
  ],
  controllers: [ChatController],
  providers: [
    AuthService,
    OpportunityService,
    ChatService,
    SalesforceService,
    JwtService,
    AiAgentService,
    TranscriptionService,
    TempTableService,
  ],
  exports: [ChatService],
})
export class ChatModule {}
