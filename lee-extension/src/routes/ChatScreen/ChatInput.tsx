import React, { useState, useRef, forwardRef, useImperativeHandle, useCallback } from 'react';
import { useAudioRecorder } from '~Shared/Hooks';
import { transcribeAudio } from '~Shared/Api';
import { useToast } from '~Shared/Context/ToastContext';
import { Resizer } from '~Shared/UI/Resizer';
import { useChatAttachments } from '~Shared/Attachments/useChatAttachments';
import type { PendingAttachment } from '~Shared/Attachments/types';

import {
  AttachmentPicker,
  AttachmentChips,
  SendButton,
  VoiceRecordButton,
  RecordingControls
} from './ChatInputComponents';
import { ModeButton } from './ChatInputComponents/ModeButton';

type Mode = 'discuss' | 'todo';

export interface ChatInputHandle {
  addFiles: (files: FileList | File[]) => void;
}

interface ChatInputProps {
  onSendMessage: (message: string, attachments?: PendingAttachment[]) => Promise<void>;
  onSwitchMode?: () => void;
  disabled: boolean;
  allowAttachments?: boolean;
  allowModeSwitch?: boolean;
  mode?: Mode;
}

export const ChatInput = forwardRef<ChatInputHandle, ChatInputProps>(({
  onSendMessage,
  onSwitchMode,
  mode = 'discuss',
  disabled,
  allowAttachments = false,
  allowModeSwitch = false,
}, ref) => {
  const [input, setInput] = useState('');
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [inputHeight, setInputHeight] = useState(120);
  const { isRecording, duration, startRecording, stopRecording, cancelRecording } = useAudioRecorder();
  const { attachments, addFiles, removeAttachment, clearAttachments } = useChatAttachments();
  const { toast } = useToast();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleStopAndTranscribe = async () => {
    const blob = await stopRecording();
    if (blob.size === 0) return;

    setIsTranscribing(true);
    try {
      const { transcript } = await transcribeAudio(blob);
      setInput((prev) => prev ? prev + ' ' + transcript : transcript);
      if (textareaRef.current) {
        textareaRef.current.focus();
      }
    } catch (err) {
      console.error('Transcription failed', err);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(event.target.value);
  };

  const handleFilesSelected = useCallback((files: FileList | File[]) => {
    const { rejected } = addFiles(files);
    if (rejected.length > 0) {
      toast({
        message: rejected.map((r) => `${r.name}: ${r.reason}`).join(' • '),
        type: 'error',
      });
    }
  }, [addFiles, toast]);

  useImperativeHandle(ref, () => ({
    addFiles: handleFilesSelected,
  }), [handleFilesSelected]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleFormSubmit(event as any);
    }
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const hasText = input.trim().length > 0;
    const hasPendingAttachments = allowAttachments && attachments.length > 0;
    if ((hasText || hasPendingAttachments) && !disabled) {
      const messageToSend = input.trim();
      const attachmentsToSend = hasPendingAttachments ? attachments : [];
      setInput('');
      clearAttachments();
      await onSendMessage(messageToSend, attachmentsToSend);
    }
  };

  const handleResize = (delta: number) => {
    setInputHeight((prev) => Math.max(56, Math.min(400, prev - delta)));
  };

  return (
    <div className="bg-white/80 backdrop-blur-sm border-t border-gray-200/50 flex flex-col relative z-20">
      <Resizer orientation="vertical" onResize={handleResize} className="-mt-1 absolute top-0 left-0 hover:bg-brand-indigo/10" />
      <div className="p-3 max-w-3xl mx-auto w-full">
        {allowAttachments && (
          <AttachmentChips attachments={attachments} onRemove={removeAttachment} />
        )}
        <form onSubmit={handleFormSubmit} className="flex items-end space-x-3 max-w-3xl mx-auto w-full">
          <div className="flex flex-col gap-2">
            {allowModeSwitch && <ModeButton disabled={disabled} onClick={onSwitchMode || (() => {})} mode={mode} />}
            {allowAttachments && (
              <AttachmentPicker
                disabled={disabled || isTranscribing || isRecording}
                onFilesSelected={handleFilesSelected}
              />
            )}
          </div>

          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={
                isTranscribing ? "" : isRecording ? "Recording voice..." :
                mode === 'todo' ? "Ask me about todos or reminders..." : "Ask me anything about this opportunity..."
              }
              disabled={disabled || isTranscribing || isRecording}
              className={`w-full px-4 py-2.5 rounded-xl border focus:outline-none transition-all duration-300 placeholder-gray-400 text-gray-800 pr-14 text-sm resize-none block font-sans whitespace-pre-wrap break-words ${
                mode === 'todo'
                  ? 'bg-orange-50 border-orange-300 focus:bg-white focus:ring-2 focus:ring-orange-400/50 focus:border-orange-400'
                  : 'bg-gray-50 border-gray-200 focus:bg-white focus:ring-2 focus:ring-brand-indigo/50 focus:border-brand-indigo'
              } ${isTranscribing || isRecording ? 'opacity-50' : ''}`}
              style={{ height: `${inputHeight}px`, minHeight: '56px' }}
            />

            {isTranscribing && (
              <div className="absolute inset-0 flex items-center justify-center animate-in fade-in duration-300">
                <div className="flex flex-col items-center gap-2">
                  <div className="w-5 h-5 border-2 border-brand-indigo border-t-transparent rounded-full animate-spin" />
                  <span className="text-[10px] font-bold text-brand-indigo uppercase tracking-[0.2em] animate-pulse">Transcribing</span>
                </div>
              </div>
            )}

            <div className="absolute right-1.5 bottom-1.5 flex items-center space-x-1.5 transition-all duration-300">
              {isRecording && (
                <RecordingControls
                  duration={duration}
                  onCancel={cancelRecording}
                />
              )}

              <VoiceRecordButton
                disabled={disabled || isTranscribing}
                isActive={isRecording}
                onClick={isRecording ? handleStopAndTranscribe : startRecording}
              />

              <div className={`flex items-center transition-all duration-300 ease-out overflow-hidden ${input.trim() || (allowAttachments && attachments.length > 0) ? 'w-9 opacity-100 ml-1.5' : 'w-0 opacity-0 ml-0'}`}>
                <SendButton
                  disabled={disabled || isTranscribing || isRecording}
                  isLoading={disabled && !isRecording}
                />
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
});

ChatInput.displayName = 'ChatInput';
