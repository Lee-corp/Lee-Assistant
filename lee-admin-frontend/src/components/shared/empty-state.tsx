import { Inbox } from 'lucide-react';

export function EmptyState({ message = 'No items found' }: { message?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
      <Inbox className="h-8 w-8" />
      <span className="text-sm">{message}</span>
    </div>
  );
}
