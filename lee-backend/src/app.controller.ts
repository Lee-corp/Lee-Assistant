import { Controller, Get, Render } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getServerStatus(): string {
    return this.appService.getServerStatus();
  }

  @Get('oauth/callback')
  @Render('index') // Looks for views/index.hbs (or .ejs, etc.)
  getHome() {
    return { 
      header: 'Open Lee Extension',
      title: 'Salesforce Connection Middleware' };
  }
}
