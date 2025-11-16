import { BadRequestException, Body, Controller, Get, Post, Query, Render, Request, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import { SFOAuthConfig } from 'src/config/salesforce-oauth.config';
import { LoginDto, RegisterDto, ValidUserDto, RefreshTokenDto } from '../../dto/auth.dto';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
// Then in the controller class:

@Controller('auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private userService: UsersService,
    private configService: ConfigService,
  ) {}

  @Post('login')
  async login(@Body() loginDto: LoginDto) {
    try {
      return await this.authService.login(loginDto);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post('validate')
  async verifySession(@Body() validation: ValidUserDto) {
    try {
      return await this.authService.validateSession(validation.token);
    } catch (error) {
      console.log(error)
      throw new BadRequestException(error.message);
    }
  }

  @Post('refresh')
  async refreshToken(@Body() refreshTokenDto: RefreshTokenDto) {
    try {
      return await this.authService.refreshAccessToken(refreshTokenDto.refresh_token);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @Post('register')
  async register(@Body() registerDto: RegisterDto) {
    try {
      return await this.authService.register(registerDto);
    } catch (error) {
      throw error; // Let NestJS exception filters handle the exception
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('all')
  async getAll() {
    return this.authService.getAll();
  }

  @UseGuards(JwtAuthGuard)
  @Get('salesforce')
  async redirectToSalesforce(
    @Request() req: any,
    @Res() res: Response,
  ) {

    const authUrl = await this.authService.getAuthUrl({ username: req.user.username, sub: req.user.userId})
    return res.redirect(authUrl)
  }

  @Get('salesforce/callback')
  @Render('index') // Looks for views/index.hbs (or .ejs, etc.)
  async handleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
  ) {
    const { userId } = await this.authService.validateSession(state)
    const tokenData = await this.authService.authorizeWithCode(code)

    await this.userService.connectToSF(userId, tokenData.accessToken, tokenData.refreshToken, tokenData.instanceUrl)

    console.log('emitting connected event')
    this.configService.get<SFOAuthConfig>('SFOAuth')!.emit('connected', {userId})

    return { 
      header: 'Open Lee Extension',
      title: 'Salesforce Connection Middleware' };
  }
}
