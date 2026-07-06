import { Injectable, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config'; // Import ConfigService
import { InjectRepository } from '@nestjs/typeorm';
import axios from 'axios';
import { Repository } from 'typeorm';
import { Account, User } from '../../entities';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import * as jsforce from '@jsforce/jsforce-node'

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Account)
    private accountRepository: Repository<Account>,
    private configService: ConfigService
  ) {}

  @UseGuards(JwtAuthGuard)
  async connectToSF(
    user_id: string,
    sfConnectionToken: string,
    sfConnectionRefresh: string,
    sfInstanceUrl: string
  ): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id: user_id } });
    if (!user) {
      throw new Error('User not found');
    }
    user.SFConnectionToken = sfConnectionToken;
    user.SFConnectionRefresh = sfConnectionRefresh;
    user.SFInstanceUrl = sfInstanceUrl
    return this.usersRepository.save(user);
  }

  @UseGuards(JwtAuthGuard)
  async disconnectSF(user_id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id: user_id } });
    if (!user) {
      throw new Error('User not found');
    }
    user.SFConnectionToken = '';
    user.SFInstanceUrl = '';
    user.SFConnectionRefresh = '';
    return this.usersRepository.save(user);
  }

  @UseGuards(JwtAuthGuard)
  async testSFConnection() {
    const SF_LOGIN_URL = this.configService.get<string>('SF_LOGIN_URL'); 
    const SF_CLIENT_ID = this.configService.get<string>('SF_CLIENT_ID'); 
    const SF_CLIENT_SECRET = this.configService.get<string>('SF_CLIENT_SECRET');

    try {
      const response = await axios.post(
        `${SF_LOGIN_URL}/services/oauth2/token`,
        {
          grant_type: 'client_credentials',
          client_id: SF_CLIENT_ID,
          client_secret: SF_CLIENT_SECRET,
        },
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
      );

      const { access_token, instance_url } = response.data;

      return { access_token, instance_url };
    } catch (error) {
      console.error(error);
    }
  }

  @UseGuards(JwtAuthGuard)
  async getUserInfo(user_id: string): Promise<User> {
    const user = await this.usersRepository.findOne({
      where: { id: user_id },
      relations: ['organization'],
    });
    if (!user) {
      throw new Error('User not found');
    }
    return user;
  }
}
