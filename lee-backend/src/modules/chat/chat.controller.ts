import { Body, Controller, Get, MessageEvent, Param, Post, Query, Request, Sse, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatService } from './chat.service';
import { Observable } from 'rxjs';
import { responseStateToMessageEvent } from '../ai-agent/ai-agent.service';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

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

}
