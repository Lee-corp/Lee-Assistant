import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ResponseState } from 'src/types/agent.types';
import { Repository } from 'typeorm';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { OpportunityService } from '../opportunities/opportunity.service';
import { ReminderService } from '../reminders/reminder.service';
import { Conversation, Message, UserOpportunity } from '../../entities';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name)

  constructor(
    private readonly agentService: AiAgentService,
    private readonly opportunityService: OpportunityService,
    private readonly reminderService: ReminderService,
    @InjectRepository(Conversation)
    private conversationRepository: Repository<Conversation>,
    @InjectRepository(UserOpportunity)
    private userOpportunityRepository: Repository<UserOpportunity>,
  ) {}

  async getMessages(opportunityId: string, userId: string): Promise<Message[]> {
    // TODO: ToVerify that the opportunity belongs to the connected user (to be implemented later)

    const opportunity = await this.opportunityService.getOpportunityById(opportunityId)
    if (!opportunity) {
      this.logger.error(`Opportunity '${opportunityId}' not found`)
      throw new NotFoundException('Opportunity not found');
    }

    const userOpportunity = opportunity.users.find(uop => uop.userId === userId)
    if (!userOpportunity) {
      throw new NotFoundException('The current opportunity is not assigned to the current user.');
    }
    if (!userOpportunity.conversation) {
      return []
    }
    const conversation = await this.conversationRepository.findOne({
      where: { id: userOpportunity.conversation.id },
      relations: ['messages'],
    })

    if (!conversation) {
      this.logger.error(`No conversation found for opportunity '${opportunityId}'`)
      throw new NotFoundException('No conversation found for this opportunity');
    }

    const messages = conversation.messages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    return messages;
  }

  onSendMessage(opportunityId: string, userId: string, textMessage: string, onEvent: (e: ResponseState) => void): () => void {
    let userOpportunity: UserOpportunity | undefined

    // Creating the user message
    const userMessage = new Message()
    userMessage.content = textMessage
    userMessage.role = 'user'
    userMessage.createdAt = new Date()


    const onComplete = ({ lastResponseId, content }: { lastResponseId: string; content: string }) => {
      if (!userOpportunity) {
        this.logger.log(`User '${userId}' does not have opportunity '${opportunityId}'`)
        return
      }
      this.logger.log(`status = complete`)
      this.logger.log(`last_response = ${lastResponseId}`)

      if (!userOpportunity.conversation) {
        this.logger.log(`User '${userId}' does not have a conversation for opportunity '${opportunityId}'`)
        return
      }
      userOpportunity.conversation.lastResponseId = lastResponseId;
      userOpportunity.conversation.lastMessageTimestamp = new Date();

      const assistantMessage = new Message()
      assistantMessage.content = content;
      assistantMessage.role = 'assistant'
      assistantMessage.createdAt = new Date()

      this.getMessages(opportunityId, userId).then(messages => {
        userOpportunity!.conversation!.messages = [...messages, userMessage, assistantMessage]
        this.userOpportunityRepository.save(userOpportunity!)
      })

      // ─── Parse reminder from AI response and upsert if found ───
      this.reminderService
        .parseAndUpsertReminderFromMessage(content, userId, opportunityId)
        .then((reminder) => {
          if (reminder) {
            this.logger.log(`[Chat] Upserted reminder '${reminder.id}' for opportunity '${opportunityId}': "${reminder.title}" on ${reminder.reminderDate}`);
          }
        })
        .catch((err: unknown) => {
          this.logger.error(`[Chat] Failed to upsert reminder for opportunity '${opportunityId}':`, err);
        });
    }

    this.opportunityService.getOpportunityPrompt(opportunityId, userId, 'Sav').then(opportunityPrompt => {
      if (!opportunityPrompt) {
        this.logger.error('UNUSUAL ERROR: Did not find opportunity while sending message')
        onEvent({type: 'error', message: "Unable to get opportunity"})
        return;
      }

      // Extracting the user opportunity
      userOpportunity = opportunityPrompt.opportunity.users.find(op => op.userId === userId)

      if (!userOpportunity) {
        onEvent({type: 'error', message: "User is not assigned the current opportunity"})
        return
      }
      if (!userOpportunity.conversation) {
        userOpportunity.conversation = new Conversation()
        userOpportunity.conversation.conversationStartDate = new Date()
        userOpportunity.conversation.model = 'o4-mini'
        userOpportunity.conversation.messages = []
      }
      try {
        this.agentService.processMessage(textMessage, {
          instructions: opportunityPrompt.prompt,
          model: userOpportunity.conversation.model,
          lastResponseId: userOpportunity.conversation.lastResponseId,
        })
      } catch (e) {
        console.debug("Unable to complete message processing", e)
      }
    })

    this.agentService.on('state', onEvent)
    this.agentService.on('complete', onComplete)
    return () => {
      this.agentService.off('state', onEvent)
      this.agentService.off('complete', onComplete)
    }
  }
}
