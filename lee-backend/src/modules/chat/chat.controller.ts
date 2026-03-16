import { Controller, Get, MessageEvent, Param, Post, Query, Request, Res, Sse, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatService } from './chat.service';
import { TranscriptionService } from './transcription.service';
import { Observable } from 'rxjs';
import { responseStateToMessageEvent } from '../ai-agent/ai-agent.service';
import { Response } from 'express';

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
  async sendAudioMessageStream(
    @Param('opportunityId') opportunityId: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: any,
    @Res() res: Response,
  ) {
    const userId = req.user.userId;
    const transcript = await this.transcriptionService.transcribe(file.buffer, file.mimetype);
    const audioBase64 = file.buffer.toString('base64');
    const audioData = { base64: audioBase64, mimeType: file.mimetype };

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const cleanup = this.chatService.onSendMessage(opportunityId, userId, transcript, e => {
      const event = responseStateToMessageEvent(e);
      let chunk = '';
      if (event.type) chunk += `event: ${event.type}\n`;
      chunk += `data: ${event.data}\n\n`;
      res.write(chunk);

      if (e.type === 'completed') {
        setTimeout(() => {
          cleanup();
          res.end();
        }, 100);
      }
      if (e.type === 'error') {
        cleanup();
        res.end();
      }
    }, audioData);

    res.on('close', cleanup);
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
