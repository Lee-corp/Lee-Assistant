import { ConflictException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { ArrayContains, Raw, Repository } from 'typeorm';
import { LoginDto, RegisterDto } from '../../dto';
import { Organization, User, Account } from '../../entities';
import { ConfigService } from '@nestjs/config';
import * as jsforce from '@jsforce/jsforce-node'
import { createHash } from 'node:crypto';
import { SFOAuthConfig } from 'src/config/salesforce-oauth.config';
import { jwtConstants } from 'src/config/constants';

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    @InjectRepository(Account)
    private accountRepository: Repository<Account>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    @InjectRepository(Organization)
    private organizationRepository: Repository<Organization>,
  ) {}

  async login({username, password}: LoginDto) {
    const account = await this.accountRepository.findOne({ where: [{ username }, { email: username }], relations: ['user'] });
    if (!account) {
      throw new UnauthorizedException('Invalid username or password');
    }
    if (!(await bcrypt.compare(password, account.hashedPassword))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    const payload = { username: account.username, sub: account.user.id};
    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      expiresIn: jwtConstants.refreshTokenExpiry,
    });

    // Store refresh token in database
    account.user.refreshToken = refreshToken;
    await this.userRepository.save(account.user);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  async register({username, email, password, firstName, lastName, organizationWebsite}: RegisterDto) {
    // Check if username already exists
    const existingAccount = await this.accountRepository.findOne({ where: { username }});
    if(existingAccount) {
      throw new ConflictException('Username already exists');
    }

    if (email) {
      const existingEmail = await this.accountRepository.findOne({ where: { email }});
      if (existingEmail) {
        throw new ConflictException('Email already in use');
      }
    }

    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      const user: User = this.userRepository.create({
        firstName,
        lastName,
        organizationWebsite,
      });

      // Auto-assign organization by email suffix
      if (email) {
        const domain = email.split('@')[1];
        if (domain) {
          console.log(email, domain)
          const org: Organization | null = await this.organizationRepository.createQueryBuilder('organization')
            .where('organization.emailSuffixes @> :withAt', { withAt: [`@${domain}`] })
            .orWhere('organization.emailSuffixes @> :withoutAt', { withoutAt: [domain] })
            .getOne();
          console.log(org)
          if (org) {
            user.organization = org;
          }
        }
      }

      await this.userRepository.save(user);
      let account: Account = this.accountRepository.create({ username, email: email, hashedPassword, user });
      account = await this.accountRepository.save(account);

      const payload = { username: account.username, sub: account.user.id}
      const accessToken = this.jwtService.sign(payload);
      const refreshToken = this.jwtService.sign(payload, {
        expiresIn: jwtConstants.refreshTokenExpiry,
      });

      // Store refresh token in database
      user.refreshToken = refreshToken;
      await this.userRepository.save(user);

      return {
        access_token: accessToken,
        refresh_token: refreshToken,
      };
    } catch (error) {
      // Handle database constraint violation for unique username
      if (error.code === '23505' || error.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Username already exists');
      }
      throw error;
    }
  }

  async validateSession(token: string): Promise<any> {
    try {
      // Verify the JWT token (pass) and decode payload
      const payload = this.jwtService.verify(token);
      // Optionally, you can check if the username matches the payload
      const username = payload.username
      if (!username) {
        throw new Error('Invalid token for the given username');
      }
      // Optionally, fetch the user from the database to return user info
      const account = await this.accountRepository.findOne({ where: { username }, relations: ['user'] });
      if (!account) {
        throw new Error('Account does not exist');
      }
      return { username: account.username, userId: account.user.id };
    } catch (err) {
      // Token is invalid or expired
      console.log(err)
      throw new Error('Invalid or expired token');
    }
  }

  async refreshAccessToken(refreshToken: string) {
    try {
      // Verify the refresh token
      const payload = this.jwtService.verify(refreshToken);
      
      // Find user and verify refresh token matches
      const user = await this.userRepository.findOne({ 
        where: { id: payload.sub },
        relations: ['account']
      });

      if (!user) {
        console.log('[Auth] Refresh failed: User not found');
        throw new UnauthorizedException('User not found');
      }

      // Check if user has a refresh token stored and it matches
      if (!user.refreshToken) {
        console.log(`[Auth] Refresh failed: No refresh token stored for user ${user.account.username}`);
        throw new UnauthorizedException('No refresh token found. Please login again.');
      }

      if (user.refreshToken !== refreshToken) {
        console.log(`[Auth] Refresh failed: Invalid refresh token for user ${user.account.username}`);
        throw new UnauthorizedException('Invalid refresh token');
      }

      // Generate new access token
      const newPayload = { username: user.account.username, sub: user.id };
      const accessToken = this.jwtService.sign(newPayload);

      console.log(`[Auth] ✓ Access token refreshed successfully for user: ${user.account.username} (ID: ${user.id})`);

      return {
        access_token: accessToken,
      };
    } catch (err) {
      if (err instanceof UnauthorizedException) {
        throw err;
      }
      console.log('[Auth] Refresh failed with error:', err);
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async validateUser(username: string, pass: string): Promise<any> {
    const account = await this.accountRepository.findOne({ where: { username }, relations: ['user'] });
    
    if (account && account.hashedPassword === pass) {
      const { hashedPassword, ...result } = account;
      return result;
    }
    return Error('Invalid credentials');
  }

  async getAll() {
    return await this.accountRepository.find({ relations: ['user'] });
  }

  async createOAuth2(loginUrl?: string) {
    return new jsforce.OAuth2({
      clientId: this.configService.get('SF_CLIENT_ID'),
      clientSecret: this.configService.get('SF_CLIENT_ID'),
      redirectUri: this.configService.get("SF_REDIRECT_URI"),
      loginUrl: loginUrl || 'https://login.salesforce.com',
      useVerifier: true
    })
  }

  getSHA256CodeChallenge(verifier: string) {
    const hash = createHash('sha256').update(verifier).digest('base64');
    return hash;
  }

  async getAuthUrl(payload: {username: string, sub: string}) {
    const oauth2 = this.configService.get<SFOAuthConfig>('SFOAuth')!.getOAuth2()
    const token = this.jwtService.sign(payload)

    return oauth2.getAuthorizationUrl({
      scope: 'api refresh_token offline_access',
      // code_challenge: 'GdglWcDV4qNhsezoV-YCGcTTaULiQEsMCui2OkeyidY',
      state: token,
    })
  }

  async authorizeWithCode(code: string) {
    const oauth2 = this.configService.get<SFOAuthConfig>('SFOAuth')!.getOAuth2()
    const conn = new jsforce.Connection({ oauth2 })

    const userInfo = await conn.authorize(code)

    if (!conn.accessToken || !conn.refreshToken) {
      throw new HttpException("access_token or refresh_token not available.", HttpStatus.NOT_FOUND)
    }
    return {
      accessToken: conn.accessToken,
      refreshToken: conn.refreshToken,
      instanceUrl: conn.instanceUrl,
      userInfo,
    }
  }

  createConnection({
    accessToken,
    refreshToken,
    instanceUrl,
  }: {
    accessToken: string
    refreshToken?: string
    instanceUrl: string
  }) {
    const oauth2 = this.configService.get<SFOAuthConfig>('SFOAuth')!.getOAuth2()

    return new jsforce.Connection({
      oauth2,
      instanceUrl,
      accessToken,
      refreshToken,
    })
  }
}
