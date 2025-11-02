import { ConfigService } from '@nestjs/config';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';

// Load environment variables
config();

// const configService = new ConfigService();

export const AppDataSource =  new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST, // configService.get('DB_HOST'),
  port: +(process.env.DB_PORT || 5432), // configService.get('DB_PORT'),
  username: process.env.DB_USERNAME, // configService.get('DB_USERNAME'),
  password: process.env.DB_PASSWORD || "", // configService.get('DB_PASSWORD'),
  database: process.env.DB_NAME, // configService.get('DB_NAME'),
  entities: ['src/**/*.entity{.ts,.js}'],
  migrations: ['migrations/*{.ts,.js}'],
  synchronize: false, // Always false for migrations
});
