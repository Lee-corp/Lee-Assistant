import { Inject, Injectable, Logger, MessageEvent, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'events';
import OpenAI, { AzureOpenAI } from 'openai';
import {
  FunctionTool,
  Response,
  ResponseContentPartAddedEvent,
  ResponseCreateParamsStreaming,
  ResponseFormatTextConfig,
  ResponseFunctionToolCall,
  ResponseFunctionToolCallOutputItem,
  ResponseInput,
  ResponseOutputItemAddedEvent,
  ResponseOutputItemDoneEvent,
  ResponseOutputRefusal,
  ResponseReasoningSummaryPartAddedEvent,
  ResponseStreamEvent,
} from 'openai/resources/responses/responses';
import { Stream } from 'openai/streaming';
import { Error, Loading, ProcessOptions, ResponseState, ToolAction } from 'src/types/agent.types';

// Utility functions
function ssrCustomEscapeNewLines(data: string): string {
  return data.replace(/\n/g, '[[NEWLINE]]');
}

export function responseStateToMessageEvent(state: ResponseState): MessageEvent {
  const event = state.type;

  switch (state.type) {
    case 'error':
    case 'loading':
      return {
        type: event,
        data: ssrCustomEscapeNewLines((state as Error | Loading).message),
      };

    case 'text-output-part':
    case 'text-output-begin':
    case 'text-refusal-begin':
    case 'text-refusal-part':
      return {
        type: event,
        data: ssrCustomEscapeNewLines((state as any).text_part),
      };

    case 'text-output-done':
    case 'text-refusal-done':
      return {
        type: event,
        data: ssrCustomEscapeNewLines((state as any).text),
      };

    default:
      return { type: event, data: '' };
  }
}

// Custom error classes
export class ResponseError extends globalThis.Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResponseError';
  }
}

export class ToolError extends globalThis.Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolError';
  }
}

export class FunctionToolAction implements Omit<FunctionTool, 'name' | 'type'> {
  constructor(
    public readonly description: string,
    public readonly parameters: FunctionTool['parameters'],
    public readonly action: ToolAction,
    public readonly strict: boolean
  ) {}
}

interface InnerState {
  hasFunctionCalls: boolean;
  hasMessage: boolean;
  newItems: ResponseFunctionToolCallOutputItem[];
  response: Response | null;
}

@Injectable()
export class AiAgentService extends EventEmitter<{
  state: [ResponseState];
  complete: [{ lastResponseId: string; content: string }];
}> {
  private readonly logger = new Logger(AiAgentService.name);
  private readonly client: OpenAI;

  private instructions: string = '';
  private model = 'o4-mini';
  private tools: FunctionTool[] = [];
  private toolActions: Record<string, ToolAction> = {};
  private outputFormat: ResponseFormatTextConfig = { type: 'text' };
  private maxRetries = 3;
  private lastId: string | undefined;
  private _innerState: InnerState;

  constructor(
    @Optional()
    @Inject('PROCESS_OPTIONS')
    private options: Partial<ProcessOptions> = {},
    private configService: ConfigService
  ) {
    super();

    // Initialize the OpenAI client based on the configured LLM provider
    if (this.configService.get('LLM_PROVIDER') === 'openai') {
      this.client = new OpenAI.OpenAI({
        apiKey: this.configService.get('LLM_API_KEY'),
      });
    } else if (this.configService.get('LLM_PROVIDER') === 'azure') {
      this.client = new AzureOpenAI({
        apiKey: this.configService.get('LLM_API_KEY'),
        apiVersion: this.configService.get('LLM_API_VERSION'),
        baseURL: this.configService.get('LLM_ENDPOINT'),
      });
    } else {
      throw new Error(`Cannot use provider ${this.configService.get('LLM_PROVIDER')} with agentLoop yet.`);
    }

    this._processOptions(options);

    // Prepare internal tracking state for streaming iterations
    this._resetInnerState();
  }

  private _processOptions(options: Partial<ProcessOptions>): void {
    const defaultOptions = {
      instructions: this.instructions,
      outputFormat: this.outputFormat,
      model: this.model,
      maxRetries: this.maxRetries,
      lastId: this.lastId,
    };
    const fullOptions: ProcessOptions = { ...defaultOptions, ...options };

    this.instructions = fullOptions.instructions;
    this.model = fullOptions.model;
    this.outputFormat = fullOptions.outputFormat;
    this.maxRetries = fullOptions.maxRetries;
    this.lastId = fullOptions.lastResponseId;

    if (fullOptions.functionTools) {
      this.tools = Object.entries(fullOptions.functionTools).map(([name, tool]) => ({
        type: 'function',
        name: name,
        description: tool.description,
        parameters: tool.parameters,
        strict: tool.strict,
      }));
      this.toolActions = Object.fromEntries(
        Object.entries(fullOptions.functionTools).map(([name, tool]) => [name, tool.action])
      );
    }
  }

  private _resetInnerState(): void {
    this._innerState = {
      hasFunctionCalls: false,
      hasMessage: false,
      newItems: [],
      response: null,
    };
  }

  public lastResponseId(): string | undefined {
    return this._innerState.response ? this._innerState.response.id : undefined;
  }

  public lastResponseContent(): string | null {
    return this._innerState.response ? this._innerState.response.output_text : null;
  }

  public hasCompleted(): boolean {
    return this._innerState.hasMessage && !this._innerState.hasFunctionCalls;
  }

  private async _createResponse(
    input: string | ResponseInput,
    outputFormat: ResponseFormatTextConfig = { type: 'text' },
    lastResponseId: string | null = null
  ): Promise<Stream<ResponseStreamEvent>> {
    try {
      const kwargs: ResponseCreateParamsStreaming = {
        model: this.model,
        instructions: this.instructions,
        input: input,
        reasoning: { effort: 'medium' },
        previous_response_id: lastResponseId,
        stream: true,
      };

      if (this.tools.length > 0) {
        kwargs.tools = this.tools;
        kwargs.tool_choice = 'auto';
      }

      if (outputFormat.type !== 'text') {
        kwargs.text = { format: outputFormat };
      }

      return await this.client.responses.create(kwargs);
    } catch (error: any) {
      if (error.type === 'rate_limit_error') {
        throw new ResponseError('Rate limit hit');
      } else if (error instanceof OpenAI.APIError) {
        throw new ResponseError('API error occurred');
      } else {
        throw new ResponseError('Unexpected error while getting API response');
      }
    }
  }

  private _formatToolResponse(responseItem: any): string {
    if (typeof responseItem === 'string') {
      return JSON.stringify(responseItem);
    } else if (Array.isArray(responseItem)) {
      return '[' + responseItem.map((item) => this._formatToolResponse(item)).join(', ') + ']';
    } else if (typeof responseItem === 'object' && responseItem !== null) {
      return JSON.stringify(responseItem);
    } else {
      return JSON.stringify(responseItem);
    }
  }

  private async _handleToolCall(toolCall: ResponseFunctionToolCall): Promise<string> {
    const name = toolCall.name;

    if (!(name in this.toolActions)) {
      throw new ToolError(`Unable to find tool with name '${name}'`);
    }

    try {
      const args = JSON.parse(toolCall.arguments);
      const action = this.toolActions[name];

      // Support both sync and async tool implementations
      const response = action.constructor.name === 'AsyncFunction' ? await action(args) : action(args);

      return this._formatToolResponse(response);
    } catch (error: any) {
      if (error instanceof SyntaxError) {
        throw new ToolError(`Unable to parse arguments: ${toolCall.arguments}`);
      } else if (error.name === 'MongoError' || error.name === 'PyMongoError') {
        throw new ToolError(`Unable to execute mongodb query: ${error.message}`);
      } else {
        throw new ToolError(`Error executing function: '${name}'`);
      }
    }
  }

  private async handleReasoningSummary(
    streamIterator: AsyncIterator<ResponseStreamEvent>,
    initialEvent: ResponseReasoningSummaryPartAddedEvent,
    initialItemId: string
  ): Promise<void> {
    if (initialEvent.type !== 'response.reasoning_summary_part.added') {
      throw new Error(`Wrong output item start state: ${initialEvent.type}`);
    }

    if (initialEvent.item_id !== initialItemId) {
      throw new Error('Item ID mismatch');
    }

    const summaryIndex = initialEvent.summary_index;
    const part = initialEvent.part;

    if (part.type !== 'summary_text') {
      throw new Error("Expected reasoning summary fragment to be 'summary_text'");
    }

    let hasFinished = false;
    while (!hasFinished) {
      const nextEvent = await streamIterator.next();

      if (nextEvent.done) break;
      const event = nextEvent.value;

      if ('item_id' in event && 'summary_index' in event)
        if (event.item_id !== initialItemId || event.summary_index !== summaryIndex) {
          throw new Error('Event ID or summary index mismatch');
        }

      switch (event.type) {
        case 'response.reasoning_summary_part.done':
          if (event.part.text !== part.text) {
            throw new Error('We did not receive the full text.');
          }
          hasFinished = true;
          break;

        case 'response.reasoning_summary_text.delta':
          part.text += event.delta;
          break;

        case 'response.reasoning_summary_text.done':
          if (event.text !== part.text) {
            throw new Error('Text mismatch');
          }
          break;

        default:
          this.logger.warn(`[handleReasoningSummary] Unknown event type: ${event.type}`);
      }
    }
  }

  private async handleContent(
    streamIterator: AsyncIterator<ResponseStreamEvent>,
    initialEvent: ResponseContentPartAddedEvent,
    initialItemId: string
  ): Promise<void> {
    if (initialEvent.type !== 'response.content_part.added') {
      throw new Error(`Wrong output item start state: ${initialEvent.type}`);
    }

    if (initialEvent.item_id !== initialItemId) {
      throw new Error('Item ID mismatch');
    }

    const contentIndex = initialEvent.content_index;
    const part = initialEvent.part;

    if (!['refusal', 'output_text'].includes(part.type)) {
      throw new Error(`Unexpected content part type: ${part.type}`);
    }

    // Emit an event to signal the beginning of either an output_text or refusal block
    if (part.type === 'output_text') {
      this.emit('state', { type: 'text-output-begin', text_part: part.text });
    } else {
      this.emit('state', { type: 'text-refusal-begin', text_part: (part as ResponseOutputRefusal).refusal });
    }

    let hasFinished = false;
    while (!hasFinished) {
      const nextEvent = await streamIterator.next();

      if (nextEvent.done) break;
      const event = nextEvent.value;

      if ('content_index' in event)
        if (event.content_index !== contentIndex || event.item_id !== initialItemId) {
          throw new Error('Event content index or item ID mismatch');
        }

      switch (event.type) {
        case 'response.content_part.done':
          if (event.part.type !== part.type) {
            throw new Error('Make sure the type does not change for the same content');
          }

          if (part.type === 'output_text') {
            if (!('text' in event.part) || event.part.text !== part.text) {
              throw new Error('Text mismatch');
            }
            this.emit('state', { type: 'text-output-done', text: part.text });
          } else if (part.type === 'refusal') {
            if (!('refusal' in event.part) || event.part.refusal !== part.refusal) {
              throw new Error('Refusal text mismatch');
            }
            this.emit('state', { type: 'text-refusal-done', text: part.refusal });
          }
          hasFinished = true;
          break;

        case 'response.output_text.delta':
          if (part.type !== 'output_text') {
            throw new Error('Expected output_text type');
          }
          part.text += event.delta;
          this.emit('state', { type: 'text-output-part', text_part: event.delta });
          break;

        case 'response.output_text.done':
          if (part.type !== 'output_text' || part.text !== event.text) {
            throw new Error('Text mismatch');
          }
          break;

        case 'response.refusal.delta':
          if (part.type !== 'refusal') {
            throw new Error('Expected refusal type');
          }
          part.refusal += event.delta;
          this.emit('state', { type: 'text-refusal-part', text_part: event.delta });
          break;

        case 'response.refusal.done':
          if (part.type !== 'refusal' || part.refusal !== event.refusal) {
            throw new Error('Refusal text mismatch');
          }
          break;

        default:
          this.logger.warn(`[handleContent] Unknown event type: ${event.type}`);
      }
    }
  }

  private async handleItem(event: ResponseOutputItemAddedEvent | ResponseOutputItemDoneEvent): Promise<void> {
    if (!['response.output_item.added', 'response.output_item.done'].includes(event.type)) {
      throw new Error(`Wrong event type: ${event.type}`);
    }

    const item = event.item;

    switch (item.type) {
      case 'message':
        if (event.type === 'response.output_item.done') {
          this._innerState.hasMessage = true;
        }
        break;

      case 'function_call':
        if (event.type === 'response.output_item.added') {
          this.emit('state', { type: 'loading', message: 'Fetching data...' });
        } else {
          this._innerState.hasFunctionCalls = true;

          try {
            const output = await this._handleToolCall(item);
            this._innerState.newItems.push({
              id: 'output-' + Date.now(),
              type: 'function_call_output',
              call_id: item.call_id,
              output: output,
            });
          } catch (error: any) {
            let result: string;
            if (error instanceof ToolError) {
              result = error.message;
              this.logger.warn(`[function_tool_call][error] ${result}`);
            } else {
              this.logger.warn(`[function_tool_call][error] ${error.stack}`);
              result = 'An unexpected error occurred while calling the function_tool.';
            }

            this._innerState.newItems.push({
              id: 'output-' + Date.now(),
              type: 'function_call_output',
              call_id: item.call_id,
              output: `Unable to run tool: ${result}`,
            });
          }

          this.emit('state', { type: 'loading', message: 'Done fetching data.' });
        }
        break;

      case 'reasoning':
        if (event.type === 'response.output_item.added') {
          this.emit('state', { type: 'loading', message: 'Thinking of a solution...' });
        } else {
          this.emit('state', { type: 'loading', message: 'Found a solution for the problem.' });
        }
        break;

      default:
        this.logger.warn(`[handleItem] Got a type that we did not handle: ${item.type}`);
    }
  }

  private async handleOutputItem(
    streamIterator: AsyncIterator<ResponseStreamEvent>,
    initialEvent: ResponseOutputItemAddedEvent
  ): Promise<void> {
    if (initialEvent.type !== 'response.output_item.added') {
      throw new Error(`Wrong output item start state: ${initialEvent.type}`);
    }

    const outputIndex = initialEvent.output_index;
    const item = initialEvent.item;

    await this.handleItem(initialEvent);

    let hasFinished = false;
    while (!hasFinished) {
      const nextEvent = await streamIterator.next();

      if (nextEvent.done) break;
      const event = nextEvent.value;

      if ('output_index' in event) {
        if (outputIndex !== event.output_index) {
          throw new Error('Output index mismatch');
        }
      }

      switch (event.type) {
        case 'response.output_item.done':
          await this.handleItem(event);
          hasFinished = true;
          break;

        case 'response.reasoning_summary_part.added':
          console.assert(item.type === 'reasoning', `Expected Reasoning item, found: '${item.type}'`);
          await this.handleReasoningSummary(streamIterator, event, item.id!);
          break;

        case 'response.content_part.added':
          console.assert(item.type === 'message', `Expected message item, found: '${item.type}'`);
          await this.handleContent(streamIterator, event, item.id!);
          break;

        case 'response.function_call_arguments.delta':
        case 'response.function_call_arguments.done':
          console.assert(item.type === 'function_call', `Expected function_call item, found: '${item.type}'`);
          // Handle function call arguments if needed
          break;

        default:
          this.logger.warn(`[handleOutputItem] TODO: handle unrecognized type: ${event.type}`);
      }
    }
  }

  private async handleResponseStream(stream: Stream<ResponseStreamEvent>): Promise<void> {
    let response: Response | null = null;
    let hasFinished = false;

    const streamIterator = stream[Symbol.asyncIterator]();
    while (!hasFinished) {
      const nextEvent = await streamIterator.next();

      if (nextEvent.done) break;
      const event = nextEvent.value;

      this.logger.debug(`[stream_event] ${event.type}`);

      switch (event.type) {
        case 'error':
          this.logger.error(`Found error ${event.code}: ${event.message} -- ${event.param}`);
          throw new ResponseError(`found error ${event.code}: ${event.message} -- ${event.param}`);

        case 'response.created':
          response = event.response;

          if (!this._innerState.response) {
            this.emit('state', { type: 'started' });
          }

          this._resetInnerState();
          break;

        case 'response.in_progress':
          // Handle in progress if needed
          break;

        case 'response.completed':
          hasFinished = true;
          this._innerState.response = event.response;

          if (this._innerState.hasMessage && !this._innerState.hasFunctionCalls) {
            const messageItem = event.response.output.find((output) => output.type === 'message');
            this.emit('state', { type: 'completed' });
            this.emit('complete', {
              lastResponseId: event.response.id,
              content: messageItem?.content.map((c) => (c.type === 'output_text' ? c.text : c.refusal)).join('') || '',
            });
          }

          const outputItems = event.response.output.map((item) => item.type);
          this.logger.debug(`[stream_event] output_items = ${JSON.stringify(outputItems)}`);
          break;

        case 'response.failed':
          hasFinished = true;
          this.logger.warn(
            `[stream_event] response_error = ${event.response.error} | response_incomplete_details = ${event.response.incomplete_details}`
          );
          this.emit('state', {
            type: 'error',
            message: event.response.error ? event.response.error.message : 'Unknown error occurred',
          });
          break;

        case 'response.incomplete':
          hasFinished = true;
          this.logger.warn(
            `[stream_event] response_error = ${event.response.error} | response_incomplete_details = ${event.response.incomplete_details}`
          );
          this.emit('state', { type: 'error', message: event.response.incomplete_details?.reason || 'Unknown reason' });
          break;

        case 'response.output_item.added':
          await this.handleOutputItem(streamIterator, event);
          break;

        default:
          this.logger.warn(`[handleResponseStream] Found new state: ${event.type}`);
      }
    }
  }

  private async processMessageIteration(
    inputChain: string | ResponseInput,
    outputFormat: ResponseFormatTextConfig = { type: 'text' },
    lastResponseId: string | null = null
  ): Promise<void> {
    const retryDelay = 1000; // 1 second in milliseconds

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const responseStream = await this._createResponse(
          this._innerState.newItems.length > 0 ? this._innerState.newItems : inputChain,
          outputFormat,
          lastResponseId
        );

        await this.handleResponseStream(responseStream);
        break;
      } catch (error: any) {
        if (attempt === this.maxRetries - 1) {
          this.emit('state', { type: 'error', message: error.message });
          throw error;
        }

        this.logger.log(error.stack);
        this.logger.log(`Error while getting response, retrying in ${retryDelay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
      }
    }
  }

  public async processMessage(userMessage: string, options: Partial<ProcessOptions> = {}): Promise<void> {
    this._processOptions(options);

    const firstMessage: ResponseInput = [{ role: 'user', content: userMessage }];
    this._resetInnerState();

    while (!this.hasCompleted()) {
      await this.processMessageIteration(firstMessage, this.outputFormat, this.lastId);
      this.lastId = this.lastResponseId();
    }
  }
  public async generateStructuredOutput(messages: any[], systemPrompt: string, responseFormat: any): Promise<any> {
    const apiMessages = [{ role: 'system', content: systemPrompt }, ...messages];

    try {
      if (this.configService.get('LLM_PROVIDER') === 'openai') {
        const response = await this.client.chat.completions.create({
          model: this.model,
          messages: apiMessages,
          response_format: responseFormat,
        });

        const content = response.choices[0]?.message?.content;
        if (!content) return null;
        return JSON.parse(content);
      } else if (this.configService.get('LLM_PROVIDER') === 'azure') {
        // Example for Azure if it supports standard chat completions API
        const response = await this.client.chat.completions.create({
          model: this.model, // usually deployed model name
          messages: apiMessages,
          response_format: responseFormat,
        });

        const content = response.choices[0]?.message?.content;
        if (!content) return null;
        return JSON.parse(content);
      } else {
        throw new Error(`Unsupported provider: ${this.configService.get('LLM_PROVIDER')}`);
      }
    } catch (error) {
      this.logger.error(`Error generating structured output: ${error}`);
      return null;
    }
  }
}
