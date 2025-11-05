import { Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { Opportunity, User, Conversation, Message, UserOpportunity } from '../../entities';
import { OpportunityService } from '../opportunities/opportunity.service';
import { SalesforceService } from '../salesforce/salesforce.service';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { TempTableService } from '../opportunities/temp-opportunity.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Opportunity, Conversation, User, Message, UserOpportunity]),
  ],
  controllers: [ChatController],
  providers: [OpportunityService, ChatService, SalesforceService, JwtService, AiAgentService, TempTableService],
  exports: [ChatService],
})
export class ChatModule {}
