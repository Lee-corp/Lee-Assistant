import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpportunityController } from './opportunity.controller';

import { JwtModule } from '@nestjs/jwt';
import { jwtConstants } from 'src/config/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Conversation } from '../chat/conversation.entity';
import { SalesforceService } from '../salesforce/salesforce.service';
import { User } from '../users/user.entity';
import { Opportunity } from './opportunity.entity';
import { OpportunityService } from './opportunity.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Opportunity, User, Conversation]),
    JwtModule.register({
      secret: jwtConstants.secret,
      signOptions: { expiresIn: '60m' },
    }),
  ],
  controllers: [OpportunityController],
  providers: [OpportunityService, JwtAuthGuard, SalesforceService],
  exports: [OpportunityService],
})
export class OpportunityModule {}
