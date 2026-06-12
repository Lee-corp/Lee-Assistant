import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OpportunityController } from './opportunity.controller';

import { JwtModule } from '@nestjs/jwt';
import { jwtConstants } from 'src/config/constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SalesforceService } from '../salesforce/salesforce.service';
import { OpportunityService } from './opportunity.service';
import { Conversation, User, Opportunity, Account, OpportunityRawData, SyncStatus, Organization } from '../../entities';
import { OpportunityAiService } from './opportunity-ai.service';
import { TempTableService } from './temp-opportunity.service';
import { AuthService } from '../auth/auth.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Account, Opportunity, OpportunityRawData, User, Conversation, SyncStatus, Organization]),
    ConfigModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('SESSION_SECRET') || jwtConstants.secret,
        signOptions: { expiresIn: '60m' },
      }),
    }),
  ],
  controllers: [OpportunityController],
  providers: [AuthService, OpportunityService, OpportunityAiService, JwtAuthGuard, SalesforceService, TempTableService],
  exports: [OpportunityService],
})
export class OpportunityModule {}
