import { Controller, Get, MessageEvent, Param, Post, Query, Request, Sse, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatService } from './chat.service';
import { TranscriptionService } from './transcription.service';
import { Observable } from 'rxjs';
import { responseStateToMessageEvent } from '../ai-agent/ai-agent.service';

@Controller('chat')
export class ChatController {
  constructor(
    private readonly chatService: ChatService,
    private readonly transcriptionService: TranscriptionService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get('messages/:opportunityId')
  async getMessages(@Param('opportunityId') opportunityId: string, @Request() req: any): Promise<any> {
    const userId = req.user.userId;
    return await this.chatService.getMessages(opportunityId, userId);
  }

  @UseGuards(JwtAuthGuard)
  @Sse(':opportunityId/message/stream')
  async sendMessageStream(@Param('opportunityId') opportunityId: string, @Query('input') textMessage: string, @Request() req: any): Promise<Observable<MessageEvent>> {
    const userId = req.user.userId;
    return new Observable(subscriber => {
      return this.chatService.onSendMessage(opportunityId, userId, textMessage, e => {
        subscriber.next(responseStateToMessageEvent(e))

        if (e.type === 'completed') {
          setTimeout(() => {
            subscriber.complete()
          }, 100)
        }
        if (e.type === 'error') {
          subscriber.error(e.message)
        }
      })
    })
  }

  @UseGuards(JwtAuthGuard)
  @Post(':opportunityId/message/audio-stream')
  @UseInterceptors(FileInterceptor('audio'))
  @Sse()
  async sendAudioMessageStream(
    @Param('opportunityId') opportunityId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: any,
  ): Promise<Observable<MessageEvent>> {
    const userId = req.user.userId;
    const transcript = await this.transcriptionService.transcribe(file.buffer, file.mimetype);
    const audioBase64 = file.buffer.toString('base64');
    const audioData = { base64: audioBase64, mimeType: file.mimetype };

    return new Observable(subscriber => {
      return this.chatService.onSendMessage(opportunityId, userId, transcript, e => {
        subscriber.next(responseStateToMessageEvent(e))

        if (e.type === 'completed') {
          setTimeout(() => {
            subscriber.complete()
          }, 100)
        }
        if (e.type === 'error') {
          subscriber.error(e.message)
        }
      }, audioData)
    })
  }

  @UseGuards(JwtAuthGuard)
  @Post('transcribe')
  @UseInterceptors(FileInterceptor('audio'))
  async transcribeAudio(@UploadedFile() file: Express.Multer.File): Promise<{ transcript: string; audioBase64: string; audioMimeType: string }> {
    const transcript = await this.transcriptionService.transcribe(file.buffer, file.mimetype);
    const audioBase64 = file.buffer.toString('base64');

    return {
      transcript,
      audioBase64,
      audioMimeType: file.mimetype,
    };
  }

}
