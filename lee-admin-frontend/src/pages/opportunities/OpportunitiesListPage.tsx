import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { listOpportunitiesOpportunitiesGetOptions } from '@/config/api/@tanstack/react-query.gen';
import { usePagination } from '@/hooks/use-pagination';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { PageHeader } from '@/components/shared/page-header';
import { SearchInput } from '@/components/shared/search-input';
import { Pagination } from '@/components/shared/pagination';
import { LoadingState } from '@/components/shared/loading-state';
import { ErrorState } from '@/components/shared/error-state';
import { EmptyState } from '@/components/shared/empty-state';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

function formatCurrency(amount: string | null | undefined): string {
  if (!amount) return '—';
  const num = parseFloat(amount);
  if (isNaN(num)) return amount;
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(num);
}

export default function OpportunitiesListPage() {
  const navigate = useNavigate();
  const { offset, limit, setOffset, reset } = usePagination();

  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('');
  const [source, setSource] = useState('all');

  const debouncedSearch = useDebouncedValue(search);
  const debouncedStage = useDebouncedValue(stage);

  const { data, isLoading, error, refetch } = useQuery({
    ...listOpportunitiesOpportunitiesGetOptions({
      query: {
        limit,
        offset,
        search: debouncedSearch || undefined,
        stage: debouncedStage || undefined,
        source: source === 'all' ? undefined : source,
      },
    }),
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    reset();
  };

  const handleStageChange = (value: string) => {
    setStage(value);
    reset();
  };

  const handleSourceChange = (value: string) => {
    setSource(value);
    reset();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Opportunities">
        <Button onClick={() => navigate('/data/opportunities/new')}>
          <Plus className="h-4 w-4 mr-1" />
          New Opportunity
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={handleSearchChange}
          placeholder="Search opportunities..."
        />
        <Input
          value={stage}
          onChange={(e) => handleStageChange(e.target.value)}
          placeholder="Filter by stage..."
          className="w-48"
        />
        <Select value={source} onValueChange={handleSourceChange}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Source" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="salesforce">Salesforce</SelectItem>
            <SelectItem value="standalone">Standalone</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading && <LoadingState message="Loading opportunities..." />}

      {error && (
        <ErrorState title="opportunities" error={error} onRetry={() => refetch()} />
      )}

      {data && data.data.length === 0 && (
        <EmptyState message="No opportunities found" />
      )}

      {data && data.data.length > 0 && (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Client Name</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Probability</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Close Date</TableHead>
                <TableHead>Created At</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.data.map((opp) => (
                <TableRow
                  key={opp.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/data/opportunities/${opp.id}`)}
                >
                  <TableCell className="font-medium">{opp.name}</TableCell>
                  <TableCell>{opp.client_name ?? '—'}</TableCell>
                  <TableCell>
                    {opp.stage ? <StatusBadge status={opp.stage} /> : '—'}
                  </TableCell>
                  <TableCell>{formatCurrency(opp.amount)}</TableCell>
                  <TableCell>
                    {opp.probability != null ? `${opp.probability}%` : '—'}
                  </TableCell>
                  <TableCell>
                    <Badge variant={opp.source_id ? 'default' : 'secondary'}>
                      {opp.source_id ? 'SF' : 'Standalone'}
                    </Badge>
                  </TableCell>
                  <TableCell>{formatDate(opp.close_date)}</TableCell>
                  <TableCell>{formatDate(opp.created_at)}</TableCell>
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
