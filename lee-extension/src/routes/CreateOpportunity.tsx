import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { useRouting } from '~Shared/Context/RoutingContext';
import { UserMessage, AssistantMessage, ErrorMessage } from '~Shared/UI/ChatMessages';
import { aiConversationalExtract, aiCompileConfirmation, aiProcessChanges, createOpportunity, updateOpportunity, transcribeAudio } from '~Shared/Api';
import type { CreateOpportunityPhase, OpportunityFields, CreateOpportunityDto, UpdateOpportunityDto } from '~Shared/Types';
import { useQueryClient } from '@tanstack/react-query';
import { useAudioRecorder } from '~Shared/Hooks';

interface ChatEntry {
  id: string;
  type: 'user' | 'assistant' | 'error' | 'confirm-actions';
  content: string;
  savedId?: string;
}

let entryCounter = 0;
const nextId = () => `entry-${++entryCounter}`;

export const CreateOpportunity = ({ isWidget = false, onCloseWidget }: { isWidget?: boolean; onCloseWidget?: () => void }) => {
  const { navigate } = useRouting();
  const queryClient = useQueryClient();

  const { register, setValue, watch, getValues } = useForm<{ input: string; fields: OpportunityFields }>({
    defaultValues: { input: '', fields: {} },
  });
  const input = watch('input');
  const fields = getValues('fields');

  const [phase, setPhase] = useState<CreateOpportunityPhase>('describe');
  const [entries, setEntries] = useState<ChatEntry[]>([
    { id: nextId(), type: 'assistant', content: 'Describe the opportunity you want to create. Include as many details as you can - name, client, stage, expected close date, deal value, etc.' },
  ]);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<Array<{ role: string; content: string }>>([]);
  const [savedOpportunityId, setSavedOpportunityId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { ref: registerRef, ...inputRegister } = register('input');
  const { isRecording, duration, startRecording, stopRecording, cancelRecording } = useAudioRecorder();

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleStopAndTranscribe = async () => {
    const blob = await stopRecording();
    if (blob.size === 0) return;

    setIsTranscribing(true);
    try {
      const { transcript } = await transcribeAudio(blob);
      setValue('input', transcript);
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + 'px';
        textareaRef.current.focus();
      }
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to transcribe voice message. Please try again.' });
    } finally {
      setIsTranscribing(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [entries, phase]);

  const isLoading = phase === 'extracting' || phase === 'compiling' || phase === 'saving' || phase === 'updating';

  const addEntry = (entry: Omit<ChatEntry, 'id'>) => {
    const newEntry = { ...entry, id: nextId() };
    setEntries(prev => [...prev, newEntry]);
    return newEntry;
  };

  const handleDescribe = async () => {
    const description = getValues('input').trim();
    if (!description) return;

    setValue('input', '');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    addEntry({ type: 'user', content: description });

    const updatedHistory = [...conversationHistory, { role: 'user', content: description }];
    setConversationHistory(updatedHistory);
    setPhase('extracting');

    try {
      const result = await aiConversationalExtract(updatedHistory);
      setValue('fields', result.extracted);

      if (result.status === 'needs_more_info' && result.followUp) {
        const historyWithFollowUp = [...updatedHistory, { role: 'assistant', content: result.followUp }];
        setConversationHistory(historyWithFollowUp);
        addEntry({ type: 'assistant', content: result.followUp });
        setPhase('describe');
      } else {
        setPhase('compiling');
        await compileAndShow(result.extracted);
      }
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to extract fields. Please try again.' });
      setPhase('describe');
    }
  };

  const compileAndShow = async (fieldsToCompile: OpportunityFields) => {
    try {
      const confirmation = await aiCompileConfirmation(fieldsToCompile);
      addEntry({ type: 'assistant', content: confirmation });
      addEntry({ type: 'confirm-actions', content: '' });
      setPhase('confirming');
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to compile confirmation. Please try again.' });
      setPhase('describe');
    }
  };

  const handleSave = async () => {
    const currentFields = getValues('fields');
    setPhase('saving');
    try {
      if (savedOpportunityId) {
        const dto: UpdateOpportunityDto = {
          name: currentFields.name,
          stage: currentFields.stage,
          closeDate: currentFields.closeDate,
          description: currentFields.description,
          clientName: currentFields.clientName,
          amount: currentFields.amount,
          type: currentFields.type,
          probability: currentFields.probability,
          leadSource: currentFields.leadSource,
        };
        await updateOpportunity(savedOpportunityId, dto);
        queryClient.invalidateQueries({ queryKey: ['opportunities'] });
        addEntry({ type: 'assistant', content: 'Opportunity updated successfully! You can request more changes or click Finish to go back to the list.' });
      } else {
        const dto: CreateOpportunityDto = {
          name: currentFields.name!,
          stage: currentFields.stage!,
          closeDate: currentFields.closeDate!,
          description: currentFields.description,
          clientName: currentFields.clientName,
          amount: currentFields.amount,
          type: currentFields.type,
          probability: currentFields.probability,
          leadSource: currentFields.leadSource,
        };
        const created = await createOpportunity(dto);
        setSavedOpportunityId(created.id);
        queryClient.invalidateQueries({ queryKey: ['opportunities'] });
        addEntry({ type: 'assistant', content: 'Opportunity saved successfully! You can now request changes or click Finish to go back to the list.' });
      }
      setPhase('saved');
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to save opportunity. Please try again.' });
      setPhase('confirming');
    }
  };

  const handleChangeRequest = async () => {
    const changeText = getValues('input').trim();
    if (!changeText) return;

    setValue('input', '');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    addEntry({ type: 'user', content: changeText });
    setPhase('updating');

    try {
      const currentFields = getValues('fields');
      const updatedFields = await aiProcessChanges(currentFields, changeText);
      setValue('fields', updatedFields);
      setPhase('compiling');
      await compileAndShow(updatedFields);
    } catch (err: any) {
      addEntry({ type: 'error', content: err?.message || 'Failed to process changes. Please try again.' });
      setPhase('saved');
    }
  };

  const handleFinish = () => {
    if (isWidget && onCloseWidget) {
      onCloseWidget();
    } else {
      navigate('/opportunities');
    }
  };

  const autoResize = useCallback((event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const textarea = event.target;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (phase === 'describe') handleDescribe();
      else if (phase === 'saved') handleChangeRequest();
    }
  };

  const handleFormSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (phase === 'describe') handleDescribe();
    else if (phase === 'saved') handleChangeRequest();
  };

  const showInput = phase === 'describe' || phase === 'saved';

  return (
    <div className="flex flex-col h-full bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-6 py-4">
        <div className="flex items-center space-x-4">
          <button
            onClick={handleFinish}
            className="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition-colors duration-200"
          >
            {isWidget ? (
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            )}
          </button>
          <div>
            <h1 className="text-lg font-bold text-gray-800">Create Opportunity</h1>
            <p className="text-sm text-gray-500">Describe your opportunity in natural language</p>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {entries.map((entry) => {
          if (entry.type === 'user') {
            return <UserMessage key={entry.id} content={entry.content} />;
          }
          if (entry.type === 'assistant') {
            return <AssistantMessage key={entry.id} content={entry.content} />;
          }
          if (entry.type === 'error') {
            return <ErrorMessage key={entry.id} message={entry.content} retryAction={() => setPhase('describe')} />;
          }
          if (entry.type === 'confirm-actions') {
            return (
              <div key={entry.id} className="flex mb-4">
                <div className="w-8 h-8 mr-3 flex-shrink-0" />
                <div className="flex gap-3">
                  {phase === 'confirming' && (
                    <button
                      onClick={handleSave}
                      className="px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold rounded-full hover:from-green-600 hover:to-emerald-700 focus:outline-none focus:ring-2 focus:ring-green-500 transition-all duration-200 hover:scale-105 shadow-lg text-sm"
                    >
                      Save Opportunity
                    </button>
                  )}
                  {phase === 'saving' && (
                    <button
                      disabled
                      className="px-6 py-3 bg-gray-400 text-white font-semibold rounded-full cursor-not-allowed shadow-lg text-sm flex items-center gap-2"
                    >
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Saving...
                    </button>
                  )}
                </div>
              </div>
            );
          }
          return null;
        })}

        {/* Loading indicator */}
        {(phase === 'extracting' || phase === 'compiling' || phase === 'updating') && (
          <div className="flex mb-4">
            <div className="w-8 h-8 rounded-full overflow-hidden mr-3 shadow-md">
              <img src={require('/assets/icon.png')} alt="Lee AI" className="w-full h-full object-cover" />
            </div>
            <div className="w-8 h-8 rounded-full overflow-hidden shadow-md">
              <div className="w-full h-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Bottom area */}
      {phase === 'saved' && (
        <div className="px-6 pb-2">
          <button
            onClick={handleFinish}
            className="w-full px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white font-semibold rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all duration-200 hover:scale-105 shadow-lg text-sm"
          >
            Finish
          </button>
        </div>
      )}

      {showInput && (
        <div className="bg-white/80 backdrop-blur-sm border-t border-gray-200/50 p-6">
          {isRecording ? (
            <div className="flex items-center space-x-4">
              <button
                onClick={cancelRecording}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center transition-colors"
                title="Cancel recording"
              >
                <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <div className="flex-1 flex items-center space-x-3 px-6 py-4 bg-red-50 rounded-2xl">
                <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                <span className="text-red-600 font-medium text-sm">Recording {formatDuration(duration)}</span>
              </div>
              <button
                onClick={handleStopAndTranscribe}
                className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 flex items-center justify-center transition-all shadow-lg"
                title="Stop and transcribe"
              >
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </button>
            </div>
          ) : isTranscribing ? (
            <div className="flex items-center justify-center px-6 py-4 bg-indigo-50 rounded-2xl">
              <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mr-3" />
              <span className="text-indigo-600 font-medium text-sm">Transcribing...</span>
            </div>
          ) : (
            <form onSubmit={handleFormSubmit} className="flex items-center space-x-4">
              <div className="flex-1 relative">
                <textarea
                  {...inputRegister}
                  ref={(e) => {
                    registerRef(e);
                    textareaRef.current = e;
                  }}
                  onChange={(e) => {
                    inputRegister.onChange(e);
                    autoResize(e);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={phase === 'saved' ? 'Describe what you want to change...' : 'Describe your opportunity...'}
                  disabled={isLoading}
                  rows={1}
                  className="w-full px-6 py-4 bg-gray-100 rounded-2xl border-0 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all duration-300 placeholder-gray-500 text-gray-800 pr-20 resize-none overflow-hidden min-h-[56px] max-h-[120px]"
                  style={{ height: 'auto' }}
                />
                {input.trim() ? (
                  <button
                    type="submit"
                    disabled={isLoading || !input.trim()}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 font-medium shadow-lg text-sm"
                  >
                    Send
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRecording}
                    disabled={isLoading}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 w-10 h-10 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-full hover:from-indigo-700 hover:to-purple-700 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:scale-105 shadow-lg flex items-center justify-center"
                    title="Record voice message"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default CreateOpportunity;
