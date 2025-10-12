import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SalesforceService } from './salesforce.service';

@Module({
  imports: [ConfigService],
  providers: [SalesforceService],
  exports: [SalesforceService],
})
export class SalesforceModule {}