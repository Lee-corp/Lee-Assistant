import { Badge } from '@/components/ui/badge';

const statusColors: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-emerald-100 text-emerald-800',
  success: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-indigo-100 text-indigo-800',
  in_progress: 'bg-purple-100 text-purple-800',
  syncing: 'bg-purple-100 text-purple-800',
  failed: 'bg-red-100 text-red-800',
  error: 'bg-red-100 text-red-800',
};

export function StatusBadge({ status }: { status: string }) {
  const colorClass = statusColors[status.toLowerCase()] ?? 'bg-gray-100 text-gray-800';
  return (
    <Badge variant="outline" className={`rounded-full border-0 ${colorClass}`}>
      {status}
    </Badge>
  );
}
