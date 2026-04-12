import React, { useEffect, useRef, useState } from 'react';

interface ResizerProps {
  onResize: (delta: number) => void;
  onResizeStart?: () => void;
  onResizeEnd?: () => void;
  className?: string;
  orientation?: 'horizontal' | 'vertical';
}

export const Resizer: React.FC<ResizerProps> = ({ 
  onResize, 
  onResizeStart, 
  onResizeEnd, 
  className = '',
  orientation = 'horizontal' 
}) => {
  const [isResizing, setIsResizing] = useState(false);
  const startPosRef = useRef<number | null>(null);

  const isVertical = orientation === 'vertical';

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (startPosRef.current !== null) {
        const delta = isVertical 
          ? e.clientY - startPosRef.current 
          : e.clientX - startPosRef.current;
        onResize(delta);
        startPosRef.current = isVertical ? e.clientY : e.clientX;
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      startPosRef.current = null;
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
  }, [isResizing, onResize, onResizeEnd, isVertical]);

  return (
    <div
      role="separator"
      tabIndex={0}
      className={`${isVertical ? 'h-1 w-full cursor-row-resize' : 'w-1 h-full cursor-col-resize'} hover:bg-brand-indigo/50 active:bg-brand-indigo transition-colors duration-200 shrink-0 z-50 flex items-center justify-center group ${className}`}
      onMouseDown={(e) => {
        e.preventDefault();
        setIsResizing(true);
        startPosRef.current = isVertical ? e.clientY : e.clientX;
        document.body.style.cursor = isVertical ? 'row-resize' : 'col-resize';
        document.body.style.userSelect = 'none';
        if (onResizeStart) onResizeStart();
      }}
    >
      <div className={`${isVertical ? 'w-8 h-[2px]' : 'h-8 w-[2px]'} bg-gray-300 rounded-full group-hover:bg-brand-indigo transition-colors duration-200`} />
    </div>
  );
};
