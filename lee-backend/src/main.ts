import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createProxyMiddleware } from 'http-proxy-middleware';
import * as session from 'express-session';
import { join } from 'path';
import { readFileSync } from 'fs';
import { AppModule } from './app.module';
import { SessionConfig } from './config/session.config';
import { AllExceptionsFilter } from './filters/http-exception.filter';
import { ConsoleLogger } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: new ConsoleLogger({
      prefix: 'lee_backend',
    })
  });
  // const app = await NestFactory.create(AppModule);

  // Register global exception filter
  app.useGlobalFilters(new AllExceptionsFilter());

  // Serve static files from public directory
  app.useStaticAssets(join(__dirname, '..', 'public'));

  // Set the view engine
  app.setBaseViewsDir(join(__dirname, '../src', 'views'));
  app.setViewEngine('hbs'); // or ejs, pug, etc.

  // to be removed only for test purposes
  app.enableCors({
    origin: '*', // Allow all origins
    methods: '*', // Allow all HTTP methods
    allowedHeaders: '*', // Allow all headers
  });

  // Setting up swagger
  const config = new DocumentBuilder()
    .setTitle('Lee Extension')
    .setDescription('Salesforce Connection Middleware')
    .setVersion('1.0')
    .addTag('Lee')
    .build()
  const documentFactory = () => SwaggerModule.createDocument(app, config)
  SwaggerModule.setup('api', app, documentFactory);

  const sessionConfig = app.get(SessionConfig).getSessionConfig();
  app.use(session(sessionConfig));

  app.use('/v2', createProxyMiddleware({
    target: process.env.BACKEND_V2_URL,
    changeOrigin: true,
    pathRewrite: {
      '^/v2': '',
    }
  }))

  const configService = app.get(ConfigService);
  const port = configService.get('PORT') || 3000;
  await app.listen(port);
  console.log(`Application is running on: ${await app.getUrl()}`);
}

bootstrap();
