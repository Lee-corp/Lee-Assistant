import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { TypeOrmModule } from '@nestjs/typeorm';
import { join } from 'path';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { createDatabaseConfig } from './config/database.config';
import { SessionConfig } from './config/session.config';

import { JwtModule } from '@nestjs/jwt';
import { jwtConstants } from './config/constants';
import { AuthModule, ChatModule, OpportunityModule, UsersModule } from './modules';
import SFOAuthConfig from './config/salesforce-oauth.config';
import { ReminderModule } from './modules/reminders/reminder.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [SFOAuthConfig],
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '../src', 'views'),
    }),
    JwtModule.register({
      secret: jwtConstants.secret,
      signOptions: { expiresIn: '60m' },
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => createDatabaseConfig(configService),
    }),
    UsersModule,
    AuthModule,
    OpportunityModule,
    ChatModule,
    ReminderModule,
  ],
  controllers: [AppController],
  providers: [AppService, SessionConfig],
})
export class AppModule {}
