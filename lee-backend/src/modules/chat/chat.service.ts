import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ResponseState } from 'src/types/agent.types';
import { Repository } from 'typeorm';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { OpportunityService } from '../opportunities/opportunity.service';
import { Conversation } from './conversation.entity';
import { Message } from './message.entity';

@Injectable()
export class ChatService {
  constructor(
    private readonly agentService: AiAgentService,
    private readonly opportunityService: OpportunityService,
    @InjectRepository(Conversation)
    private conversationRepository: Repository<Conversation>,
  ) {}

  async getMessages(opportunityId: string): Promise<Message[]> {
    // TODO: ToVerify that the opportunity belongs to the connected user (to be implemented later)

    const opportunity = await this.opportunityService.getOpportunityById(opportunityId)
    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }

    if (!opportunity.conversation) {
      throw new NotFoundException('No conversation found for this opportunity');
    }

    // const messages = await this.openAIService.getThreadMessages(opportunity.conversationThread.threadId);
    const messages = opportunity.conversation.messages;

    return messages;
  }

  onSendMessage(opportunityId: string, textMessage: string, onEvent: (e: ResponseState) => void): () => void {
    let conversation: Conversation | null = null

    // Creating the user message
    const userMessage = new Message()
    userMessage.content = textMessage
    userMessage.role = 'user'
    userMessage.createdAt = new Date()


    const onComplete = ({ lastResponseId, content }) => {
      if (!conversation) {
        console.log('conversation was not found!')
        return
      }
      console.log('complete', lastResponseId, content)
      conversation.lastResponseId = lastResponseId;
      conversation.lastMessageTimestamp = new Date();

      const assistantMessage = new Message()
      assistantMessage.content = content;
      assistantMessage.role = 'assistant'
      assistantMessage.createdAt = new Date()

      if (Array.isArray(conversation.messages)) {
        conversation.messages.push(userMessage, assistantMessage)
      } else {
        conversation.messages = [userMessage, assistantMessage]
      }

      this.conversationRepository.save(conversation)
    }
    this.opportunityService.getOpportunityPrompt(opportunityId, 'Thibault').then(opportunityPrompt => {
      if (!opportunityPrompt) {
        onEvent({type: 'error', message: "Unable to get opportunity"})
        return;
      }

      // Extracting the conversation of the opportunity
      conversation = opportunityPrompt.opportunity.conversation

      if (!conversation.conversationStartDate) {
        conversation.conversationStartDate = new Date()
      }
      this.agentService.processMessage(textMessage, {
        instructions: opportunityPrompt.prompt,
        model: conversation.model,
        lastResponseId: conversation.lastResponseId,
      })
    })

    this.agentService.on('state', onEvent)
    this.agentService.on('complete', onComplete)
    return () => {
      this.agentService.off('state', onEvent)
      this.agentService.off('complete', onComplete)
    }
  }
}
