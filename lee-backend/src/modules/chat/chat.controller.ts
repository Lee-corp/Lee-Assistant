import { Body, Controller, Get, MessageEvent, Param, Post, Query, Sse, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ChatService } from './chat.service';
import { Observable } from 'rxjs';
import { responseStateToMessageEvent } from '../ai-agent/ai-agent.service';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @UseGuards(JwtAuthGuard)
  @Get('messages/:opportunityId')
  async getMessages(@Param('opportunityId') opportunityId: string): Promise<any> {
    return await this.chatService.getMessages(opportunityId);
  }

  @Sse(':opportunityId/message/stream')
  async sendMessageStream(@Param('opportunityId') opportunityId: string, @Query('input') textMessage: string): Promise<Observable<MessageEvent>> {
    return new Observable(subscriber => {
      return this.chatService.onSendMessage(opportunityId, textMessage, e => {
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
