import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI, { AzureOpenAI, toFile } from 'openai';

@Injectable()
export class TranscriptionService {
  private client: OpenAI | AzureOpenAI;

  constructor(private configService: ConfigService) {
    if (this.configService.get('LLM_PROVIDER') === 'openai') {
      this.client = new OpenAI({
        apiKey: this.configService.get('LLM_API_KEY'),
      });
    } else if (this.configService.get('LLM_PROVIDER') === 'azure') {
      this.client = new AzureOpenAI({
        apiKey: this.configService.get('LLM_API_KEY'),
        apiVersion: this.configService.get('LLM_API_VERSION'),
        baseURL: this.configService.get('LLM_ENDPOINT'),
      });
    } else {
      throw new Error(`Unsupported LLM provider: ${this.configService.get('LLM_PROVIDER')}`);
    }
  }

  async transcribe(audioBuffer: Buffer, mimeType: string): Promise<string> {
    const extension = mimeType.split('/')[1] || 'webm';
    const file = await toFile(audioBuffer, `audio.${extension}`, { type: mimeType });

    const transcription = await this.client.audio.transcriptions.create({
      model: 'whisper-1',
      file,
    });

    return transcription.text;
  }
}
