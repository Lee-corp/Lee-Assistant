import React from 'react';

interface EventMessageProps {
  reminderTitle: string;
  reminderDescription?: string | null;
  dismissedAt?: string | null;
  createdAt: string;
}

function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export const EventMessage = ({
  reminderTitle,
  reminderDescription,
  dismissedAt,
  createdAt,
}: EventMessageProps) => {
  const isCompleted = !!dismissedAt;

  return (
    <div className="flex mb-3">
      <div className={`w-8 h-8 rounded-full flex items-center justify-center mr-3 shadow-sm border shrink-0 ${isCompleted ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
        {isCompleted ? (
          <svg className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ) : (
          <svg className="w-4 h-4 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
        )}
      </div>
      <div className="max-w-[85%] min-w-0">
        <div className={`border rounded-xl p-3 shadow-sm animate-reveal-top ${isCompleted ? 'bg-emerald-50/70 border-emerald-100' : 'bg-amber-50/70 border-amber-100'}`}>
          <div className="flex items-center gap-2 mb-0.5">
            <span className={`text-xs font-semibold uppercase tracking-wider ${isCompleted ? 'text-emerald-600' : 'text-amber-600'}`}>
              {isCompleted ? 'Completed' : 'Reminder'}
            </span>
            <span className="text-xs text-gray-400">&middot;</span>
            <span className="text-xs text-gray-500">{formatRelativeTime(isCompleted ? dismissedAt! : createdAt)}</span>
          </div>
          <p className="text-sm font-medium text-gray-800">{reminderTitle}</p>
          {reminderDescription && (
            <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{reminderDescription}</p>
          )}
        </div>
      </div>
    </div>
  );
};
