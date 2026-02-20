import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ResponseState } from 'src/types/agent.types';
import { Repository } from 'typeorm';
import { AiAgentService } from '../ai-agent/ai-agent.service';
import { OpportunityService } from '../opportunities/opportunity.service';
import { Conversation, Message, UserOpportunity } from '../../entities';
import { postProcessingPrompt, postProcessingSchema } from './post-processing.prompt';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly agentService: AiAgentService,
    private readonly opportunityService: OpportunityService,
    @InjectRepository(Conversation)
    private conversationRepository: Repository<Conversation>,
    @InjectRepository(UserOpportunity)
    private userOpportunityRepository: Repository<UserOpportunity>
  ) {}

  async getMessages(opportunityId: string, userId: string): Promise<Message[]> {
    // TODO: ToVerify that the opportunity belongs to the connected user (to be implemented later)

    const opportunity = await this.opportunityService.getOpportunityById(opportunityId);
    if (!opportunity) {
      this.logger.error(`Opportunity '${opportunityId}' not found`);
      throw new NotFoundException('Opportunity not found');
    }

    const userOpportunity = opportunity.users.find((uop) => uop.userId === userId);
    if (!userOpportunity) {
      throw new NotFoundException('The current opportunity is not assigned to the current user.');
    }
    if (!userOpportunity.conversation) {
      return [];
    }
    const conversation = await this.conversationRepository.findOne({
      where: { id: userOpportunity.conversation.id },
      relations: ['messages'],
    });

    if (!conversation) {
      this.logger.error(`No conversation found for opportunity '${opportunityId}'`);
      throw new NotFoundException('No conversation found for this opportunity');
    }

    // const messages = await this.openAIService.getThreadMessages(opportunity.conversationThread.threadId);
    const messages = conversation.messages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

    return messages;
  }

  onSendMessage(
    opportunityId: string,
    userId: string,
    textMessage: string,
    onEvent: (e: ResponseState) => void
  ): () => void {
    let userOpportunity: UserOpportunity | undefined;

    // Creating the user message
    const userMessage = new Message();
    userMessage.content = textMessage;
    userMessage.role = 'user';
    userMessage.createdAt = new Date();

    const onComplete = ({ lastResponseId, content }) => {
      if (!userOpportunity) {
        this.logger.log(`User '${userId}' does not have opportunity '${opportunityId}'`);
        return;
      }
      this.logger.log(`status = complete`);
      this.logger.log(`last_response = ${lastResponseId}`);
      this.logger.log(`content = ${content}`);
      if (!userOpportunity.conversation) {
        this.logger.log(`User '${userId}' does not have a conversation for opportunity '${opportunityId}'`);
        return;
      }
      userOpportunity.conversation.lastResponseId = lastResponseId;
      userOpportunity.conversation.lastMessageTimestamp = new Date();

      const assistantMessage = new Message();
      assistantMessage.content = content;
      assistantMessage.role = 'assistant';
      assistantMessage.createdAt = new Date();

      this.getMessages(opportunityId, userId).then((messages) => {
        const updatedMessages = [...messages, userMessage, assistantMessage];
        userOpportunity!.conversation!.messages = updatedMessages;
        this.userOpportunityRepository.save(userOpportunity!);

        // Trigger post-processing in the background
        const conversationHistory = updatedMessages.map((m) => ({
          role: m.role,
          content: m.content,
        }));

        this.agentService
          .generateStructuredOutput(conversationHistory, postProcessingPrompt, postProcessingSchema)
          .then((structuredData) => {
            if (structuredData) {
              this.logger.log(
                `Post-processing structured data generated for opportunity '${opportunityId}': ${JSON.stringify(structuredData)}`
              );
              // For this ticket, we are generating and logging this data. Future tickets will implement the logic to save it.
            }
          })
          .catch((err) => {
            this.logger.error(`Error in post-processing for opportunity '${opportunityId}': ${err.message || err}`);
          });
      });
    };
    this.opportunityService.getOpportunityPrompt(opportunityId, 'Sav').then((opportunityPrompt) => {
      if (!opportunityPrompt) {
        this.logger.error('UNUSUAL ERROR: Did not find opportunity while sending message');
        onEvent({ type: 'error', message: 'Unable to get opportunity' });
        return;
      }

      // Extracting the user opportunity
      userOpportunity = opportunityPrompt.opportunity.users.find((op) => op.userId === userId);

      if (!userOpportunity) {
        onEvent({ type: 'error', message: 'User is not assigned the current opportunity' });
        return;
      }
      if (!userOpportunity.conversation) {
        userOpportunity.conversation = new Conversation();
        userOpportunity.conversation.conversationStartDate = new Date();
        userOpportunity.conversation.model = 'o4-mini';
        userOpportunity.conversation.messages = [];
      }
      try {
        this.agentService.processMessage(textMessage, {
          instructions: opportunityPrompt.prompt,
          model: userOpportunity.conversation.model,
          lastResponseId: userOpportunity.conversation.lastResponseId,
        });
      } catch (e) {
        console.debug('Unable to complete message processing', e);
      }
    });

    this.agentService.on('state', onEvent);
    this.agentService.on('complete', onComplete);
    return () => {
      this.agentService.off('state', onEvent);
      this.agentService.off('complete', onComplete);
    };
  }
}
