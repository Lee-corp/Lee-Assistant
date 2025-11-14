import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SalesforceService } from './salesforce.service';
import { AuthService } from '../auth/auth.service';

@Module({
  imports: [ConfigService],
  providers: [SalesforceService, AuthService],
  exports: [SalesforceService],
})
export class SalesforceModule {}
