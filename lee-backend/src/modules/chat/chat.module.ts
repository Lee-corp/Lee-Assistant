import { Module } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { Opportunity } from '../opportunities/opportunity.entity';
import { OpportunityService } from '../opportunities/opportunity.service';
import { SalesforceService } from '../salesforce/salesforce.service';
import { User } from '../users/user.entity';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { Conversation } from './conversation.entity';
import { Message } from './message.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Opportunity, Conversation, User, Message]),
  ],
  controllers: [ChatController],
  providers: [OpportunityService, ChatService, SalesforceService, JwtService, AiAgentService],
  exports: [ChatService],
})
export class ChatModule {}
