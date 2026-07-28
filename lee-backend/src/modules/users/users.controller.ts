import { Controller, Get, HttpException, HttpStatus, Post, Request, Sse, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';
import { SFOAuthConfig } from 'src/config/salesforce-oauth.config';
import { Observable } from 'rxjs';
import { ConfigService } from '@nestjs/config';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly configService: ConfigService
  ) {}

  // @UseGuards(JwtAuthGuard)
  // @Post('/connect')
  // async connect(@Request() req: any) {
  //   const userId = req.user.userId;
  //   const token = req.body.token;
  //   const instanceUrl = req.body.instanceUrl;
  //   if (!token) {
  //     throw new HttpException('Token is required, SF Connection Failed', HttpStatus.BAD_REQUEST);
  //   }
  //   if (!instanceUrl) {
  //     throw new HttpException('Instance URL is required, SF Connection Failed', HttpStatus.BAD_REQUEST);
  //   }
  //   return await this.usersService.connectToSF(userId, token, instanceUrl);
  // }

  @UseGuards(JwtAuthGuard)
  @Post('/disconnect')
  async disconnect(@Request() req: any) {
    const userId = req.user.userId;

    return await this.usersService.disconnectSF(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('/test_sf_connection')
  async testSFConnection(@Request() req: any) {
    return await this.usersService.testSFConnection();
  }

  @UseGuards(JwtAuthGuard)
  @Get('/info')
  async getUserInfo(@Request() req: any) {
    const userId = req.user.userId;
    const user = await this.usersService.getUserInfo(userId);

    return {
      id: user.id,
      isConnectedToSF: !!user.SFConnectionToken,
      SFInstanceUrl: user.SFInstanceUrl,
      orgId: user.organization?.id,
      createdAt: user.createdAt,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Sse('/check-sf-connection')
  async getSfConnectionState(@Request() req: any): Promise<Observable<{ type: 'success' }>> {
    const userId = req.user.userId;

    return new Observable((subscriber) => {
      this.configService.get<SFOAuthConfig>('SFOAuth')!.on('connected', (...args) => {
        console.log(args);
        const id = args.findIndex((arg) => arg.userId === userId);

        if (id !== -1) {
          subscriber.next({ type: 'success' });
          subscriber.complete();
        }
      });
    });
  }
}
