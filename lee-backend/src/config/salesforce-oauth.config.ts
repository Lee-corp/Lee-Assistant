import * as jsforce from '@jsforce/jsforce-node'
import { registerAs } from '@nestjs/config';
import {EventEmitter} from 'events';

export class SFOAuthConfig extends EventEmitter<{connected: {userId: string}[]}> {
  private oauth2: jsforce.OAuth2

  constructor(clientId: string, clientSecret: string, redirectUrl: string) {
    super();
    this.oauth2 = new jsforce.OAuth2({
      clientId,
      clientSecret,
      redirectUri: redirectUrl,
      loginUrl: 'https://login.salesforce.com',
      useVerifier: true
    })
  }

  getOAuth2() {
    return this.oauth2
  }
}

export default registerAs('SFOAuth', () => new SFOAuthConfig(
  process.env.SF_CLIENT_ID || "",
  process.env.SF_CLIENT_SECRET || "",
  process.env.SF_REDIRECT_URI || "",
))
