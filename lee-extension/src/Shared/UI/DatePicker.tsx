import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Icons } from './Icons';

interface DatePickerProps {
  value: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
  className?: string;
}

export const DatePicker: React.FC<DatePickerProps> = ({ 
  value, 
  onChange, 
  label, 
  placeholder = "Select date...", 
  className = "" 
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Parse current value or use today
  const selectedDate = useMemo(() => {
    if (!value) return null;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }, [value]);

  // View state (which month we are looking at)
  const [viewDate, setViewDate] = useState(selectedDate || new Date());

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const daysInMonth = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
  const firstDayOfMonth = (year: number, month: number) => new Date(year, month, 1).getDay();

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
  };

  const handleDateSelect = (day: number) => {
    const newDate = new Date(viewDate.getFullYear(), viewDate.getMonth(), day);
    const formatted = newDate.toISOString().split('T')[0];
    onChange(formatted);
    setIsOpen(false);
  };

  const formatDateLabel = (date: Date | null) => {
    if (!date) return "";
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const monthName = viewDate.toLocaleDateString('default', { month: 'long' });
  const year = viewDate.getFullYear();
  
  const calendarDays = useMemo(() => {
    const days: (number | null)[] = [];
    const totalDays = daysInMonth(year, viewDate.getMonth());
    const startDay = firstDayOfMonth(year, viewDate.getMonth());
    
    // Padding for start of month
    for (let i = 0; i < startDay; i++) {
      days.push(null);
    }
    
    // Days of month
    for (let i = 1; i <= totalDays; i++) {
      days.push(i);
    }
    
    return days;
  }, [viewDate]);

  const isToday = (day: number) => {
    const today = new Date();
    return today.getDate() === day && 
           today.getMonth() === viewDate.getMonth() && 
           today.getFullYear() === viewDate.getFullYear();
  };

  const isSelected = (day: number) => {
    if (!selectedDate) return false;
    return selectedDate.getDate() === day && 
           selectedDate.getMonth() === viewDate.getMonth() && 
           selectedDate.getFullYear() === viewDate.getFullYear();
  };

  return (
    <div ref={containerRef} className={`w-full flex flex-col space-y-1.5 ${className}`}>
      {label && (
        <label className="text-micro font-bold uppercase tracking-wider text-brand-gray ml-4">
          {label}
        </label>
      )}
      
      <div className="relative group">
        <button
          type="button"
          onClick={() => {
            if (!isOpen) setViewDate(selectedDate || new Date());
            setIsOpen(!isOpen);
          }}
          className={`
            w-full flex items-center gap-3 px-6 py-3 
            bg-brand-gray-light rounded-full border border-gray-100 
            text-xs font-medium transition-all duration-300
            hover:bg-white focus:outline-none focus:ring-4 focus:ring-brand-indigo/10
            ${isOpen ? 'bg-white ring-4 ring-brand-indigo/10 border-brand-indigo/20' : ''}
            ${!selectedDate ? 'text-brand-gray/60' : 'text-slate-900'}
          `}
        >
          <Icons.Bell className={`w-4 h-4 transition-colors ${isOpen ? 'text-brand-indigo' : 'text-brand-gray'}`} />
          <span className="truncate flex-1 text-left">
            {selectedDate ? formatDateLabel(selectedDate) : placeholder}
          </span>
          <Icons.ChevronDown className={`w-3 h-3 transition-transform duration-300 ${isOpen ? 'rotate-180 text-brand-indigo' : 'text-brand-gray/40'}`} />
        </button>

        {isOpen && (
          <div className="absolute top-[calc(100%+8px)] left-0 right-0 z-[110] p-4 bg-white/95 backdrop-blur-md border border-gray-100 shadow-2xl rounded-3xl animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-300 origin-top">
            {/* Calendar Header */}
            <div className="flex items-center justify-between mb-4 px-1">
              <button type="button" onClick={handlePrevMonth} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors text-brand-gray">
                <Icons.ChevronLeft className="w-4 h-4" />
              </button>
              <h4 className="text-xs font-bold text-gray-900">
                {monthName} {year}
              </h4>
              <button type="button" onClick={handleNextMonth} className="p-1.5 hover:bg-gray-100 rounded-full transition-colors text-brand-gray">
                <Icons.ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Week Days */}
            <div className="grid grid-cols-7 mb-1">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
                <div key={d} className="text-center text-[10px] font-bold text-brand-gray/50 uppercase py-1">
                  {d}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, idx) => (
                <div key={idx} className="aspect-square flex items-center justify-center p-0.5">
                  {day ? (
                    <button
                      type="button"
                      onClick={() => handleDateSelect(day)}
                      className={`
                        w-full h-full flex items-center justify-center rounded-full text-[11px] font-bold transition-all
                        ${isSelected(day) 
                          ? 'bg-brand-indigo text-white shadow-lg shadow-brand-indigo/20 scale-110' 
                          : isToday(day)
                            ? 'bg-brand-indigo/10 text-brand-indigo border border-brand-indigo/20'
                            : 'text-slate-700 hover:bg-gray-100'}
                      `}
                    >
                      {day}
                    </button>
                  ) : <div className="w-full h-full" />}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
