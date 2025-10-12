import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SessionConfig {
  constructor(private configService: ConfigService) {}

  getSessionConfig() {
    return {
      secret: this.configService.get<string>('SESSION_SECRET') || 'your-secret-key',
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 86400000,
        secure: this.configService.get<string>('NODE_ENV') === 'production',
      },
    };
  }
}
