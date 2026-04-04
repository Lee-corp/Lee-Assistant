import React, { useEffect, useRef, useState } from 'react';

interface ResizerProps {
  onResize: (deltaX: number) => void;
  onResizeStart?: () => void;
  onResizeEnd?: () => void;
  className?: string;
}

export const Resizer: React.FC<ResizerProps> = ({ onResize, onResizeStart, onResizeEnd, className = '' }) => {
  const [isResizing, setIsResizing] = useState(false);
  const startXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (startXRef.current !== null) {
        const delta = e.clientX - startXRef.current;
        onResize(delta);
        startXRef.current = e.clientX;
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      startXRef.current = null;
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
      if (onResizeEnd) onResizeEnd();
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, onResize, onResizeEnd]);

  return (
    <div
      role="separator"
      tabIndex={0}
      className={`w-1 cursor-col-resize hover:bg-brand-indigo/50 active:bg-brand-indigo transition-colors duration-200 shrink-0 z-50 flex items-center justify-center group ${className}`}
      onMouseDown={(e) => {
        e.preventDefault();
        setIsResizing(true);
        startXRef.current = e.clientX;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        if (onResizeStart) onResizeStart();
      }}
    >
      <div className="h-8 w-[2px] bg-gray-300 rounded-full group-hover:bg-white transition-colors duration-200"></div>
    </div>
  );
};
