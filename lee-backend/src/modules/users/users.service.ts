import { Injectable, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../entities';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>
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
