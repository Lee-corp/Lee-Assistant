import React, { useRef } from 'react';

import { ATTACHMENT_ACCEPT } from '~Shared/Attachments/config';

import { AttachmentButton } from './AttachmentButton';

interface AttachmentPickerProps {
  disabled?: boolean;
  onFilesSelected: (files: FileList) => void;
}

/**
 * Wires the existing AttachmentButton to a hidden file input.
 * Rendered only when the attachments feature flag is enabled
 * (see ~Shared/Attachments/config.ts).
 */
export const AttachmentPicker = ({ disabled, onFilesSelected }: AttachmentPickerProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => {
    inputRef.current?.click();
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files && event.target.files.length > 0) {
      onFilesSelected(event.target.files);
    }
    // Reset so picking the same file again re-triggers onChange
    event.target.value = '';
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        className="hidden"
        onChange={handleChange}
      />
      <AttachmentButton disabled={disabled} onClick={handleClick} />
    </>
  );
};
