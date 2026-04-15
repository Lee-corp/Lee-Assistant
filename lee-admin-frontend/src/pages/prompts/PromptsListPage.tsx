import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import {
  listPromptsPromptsGetOptions,
  listPromptNamesPromptsNamesGetOptions,
} from '@/config/api/@tanstack/react-query.gen';
import { usePagination } from '@/hooks/use-pagination';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

function formatDate(date: Date | string | null | undefined): string {
  if (!date) return '—';
  return new Date(date).toLocaleDateString();
}

function truncate(text: string | null | undefined, max: number): string {
  if (!text) return '—';
  return text.length > max ? text.slice(0, max) + '...' : text;
}

export default function PromptsListPage() {
  const navigate = useNavigate();
  const { offset, limit, setOffset, reset } = usePagination();

  const [nameFilter, setNameFilter] = useState('all');
  const [activeOnly, setActiveOnly] = useState(false);

  const namesQuery = useQuery({
    ...listPromptNamesPromptsNamesGetOptions(),
  });

  const { data, isLoading, error, refetch } = useQuery({
    ...listPromptsPromptsGetOptions({
      query: {
        limit,
        offset,
        name: nameFilter === 'all' ? undefined : nameFilter,
        is_active: activeOnly ? true : undefined,
      },
    }),
  });

  const handleNameChange = (value: string) => {
    setNameFilter(value);
    reset();
  };

  const handleActiveToggle = (checked: boolean) => {
    setActiveOnly(checked);
    reset();
  };

  const promptNames: string[] = (namesQuery.data ?? []).map(
    (item) => item.name ?? Object.values(item)[0] ?? ''
  ).filter(Boolean);

  return (
    <div className="space-y-6">
      <PageHeader title="System Prompts">
        <Button onClick={() => navigate('/system/prompts/new')}>
          <Plus className="h-4 w-4 mr-1" />
          New Prompt
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={nameFilter} onValueChange={handleNameChange}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter by name" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Names</SelectItem>
            {promptNames.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <Switch
            id="active-filter"
            checked={activeOnly}
            onCheckedChange={handleActiveToggle}
          />
          <Label htmlFor="active-filter" className="text-sm cursor-pointer">
            Active only
          </Label>
        </div>
      </div>

      {isLoading && <LoadingState message="Loading prompts..." />}

      {error && (
        <ErrorState title="prompts" error={error} onRetry={() => refetch()} />
      )}

      {data && data.data.length === 0 && (
        <EmptyState message="No prompts found" />
      )}

      {data && data.data.length > 0 && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Version</TableHead>
                <TableHead>Active</TableHead>
                <TableHead>Author</TableHead>
                <TableHead>Change Notes</TableHead>
                <TableHead>Created At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((prompt) => (
                <TableRow
                  key={prompt.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/system/prompts/${prompt.id}`)}
                >
                  <TableCell className="font-medium">{prompt.name}</TableCell>
                  <TableCell>{prompt.version}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        prompt.is_active
                          ? 'bg-emerald-100 text-emerald-800 border-0 rounded-full'
                          : 'bg-gray-100 text-gray-800 border-0 rounded-full'
                      }
                    >
                      {prompt.is_active ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {prompt.author
                      ? `${prompt.author.first_name ?? ''} ${prompt.author.last_name ?? ''}`.trim() || '—'
                      : '—'}
                  </TableCell>
                  <TableCell>{truncate(prompt.change_notes, 50)}</TableCell>
                  <TableCell>{formatDate(prompt.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <Pagination
            offset={offset}
            limit={limit}
            total={data.total}
            onOffsetChange={setOffset}
          />
        </>
      )}
    </div>
  );
}
