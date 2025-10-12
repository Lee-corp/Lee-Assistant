import { ResponseFormatTextConfig } from "openai/resources/responses/responses";
import { FunctionToolAction } from "src/modules/ai-agent/ai-agent.service";

// Types and Interfaces
interface OpenAISettings {
  provider: 'openai';
  apiKey: string;
}
interface AzureOpenAISettings {
  provider: 'azure';
  apiKey: string;
  apiVersion: string;
  endpoint: string;
}
interface LocalLLMSettings {
  provider: 'local';
}
type LLMSettings = OpenAISettings | AzureOpenAISettings | LocalLLMSettings

export interface Settings {
  llm: LLMSettings;
}

export type ToolAction = (...args: any[]) => Promise<any> | any;

// Response state classes
export interface Error {
  type: 'error';
  message: string
}

export interface Started {
  type: 'started';
}

export interface Completed {
  type: 'completed';
}

export interface Loading {
  type: 'loading';
  message: string;
}

export interface TextOutputStart {
  type: 'text-output-begin';
  text_part: string;
}

export interface TextOutputPart {
  type: 'text-output-part';
  text_part: string;
}

export interface TextOutputDone {
  type: 'text-output-done';
  text: string;
}

export interface TextRefusalStart {
  type: 'text-refusal-begin';
  text_part: string;
}

export interface TextRefusalPart {
  type: 'text-refusal-part';
  text_part: string;
}

export interface TextRefusalDone {
  type: 'text-refusal-done';
  text: string;
}

// Union type for all possible states
export type ResponseState = 
  | Error 
  | Started 
  | Completed 
  | Loading 
  | TextOutputStart 
  | TextOutputPart 
  | TextOutputDone 
  | TextRefusalStart 
  | TextRefusalPart 
  | TextRefusalDone;


// Process Options
export interface ProcessOptions {
  instructions: string,
  model: string,
  outputFormat: ResponseFormatTextConfig,
  maxRetries: number,
  lastResponseId?: string,
  functionTools?: Record<string, FunctionToolAction>,
}
