import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpportunityController } from './opportunity.controller';

import { JwtModule } from '@nestjs/jwt';
import { jwtConstants } from 'src/config/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SalesforceService } from '../salesforce/salesforce.service';
import { OpportunityService } from './opportunity.service';
import { Conversation, User, Opportunity } from '../../entities';
import { TempTableService } from './temp-opportunity.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Opportunity, User, Conversation]),
    JwtModule.register({
      secret: jwtConstants.secret,
      signOptions: { expiresIn: '60m' },
    }),
  ],
  controllers: [OpportunityController],
  providers: [OpportunityService, JwtAuthGuard, SalesforceService, TempTableService],
  exports: [OpportunityService],
})
export class OpportunityModule {}
