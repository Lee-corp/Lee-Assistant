import { type Opportunity } from '~Shared/Types';
import { AsyncActionButton, Button, Icons, Tag } from '~Shared/UI';
import { useEmailContext } from '~Shared/Hooks';

interface EmailContextSectionProps {
  opportunity: Opportunity;
}

const formatSyncedAt = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const EmailContextSection = ({
  opportunity,
}: EmailContextSectionProps) => {
  const {
    canUseEmailContext,
    state,
    isLoading,
    sync,
    isPending,
    isSuccess,
    isError,
    isOnCooldown,
  } = useEmailContext(opportunity);

  if (!canUseEmailContext) return null;

  const status = state?.status ?? 'never_synced';
  const hasEmails = status === 'ok' && (state?.count ?? 0) > 0;
  const sourceLabel =
    state?.source === 'gmail'
      ? `Gmail${state.gmail_account ? ` (${state.gmail_account})` : ''}`
      : state?.source === 'salesforce'
        ? 'Salesforce'
        : null;
  const syncedLabel = formatSyncedAt(state?.synced_at ?? null);
  const refreshLabel = state?.gmail_available
    ? 'Refresh from Gmail / Salesforce'
    : 'Refresh Email Context';

  return (
    <div className="space-y-3 mb-6 animate-in fade-in slide-in-from-top-1 duration-400 delay-100">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-gray-900/5 flex items-center justify-center border border-gray-900/10">
            <Icons.Email className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-[10px] font-bold uppercase tracking-widest text-brand-gray">
            Email Context
          </h3>
          {hasEmails && (
            <p className="flex items-center justify-center text-[9px] font-bold text-brand-emerald min-w-[1rem]">
              <Icons.Check className="w-3 h-3" />
            </p>
          )}
        </div>
        {sourceLabel && (
          <Tag variant="secondary">{sourceLabel}</Tag>
        )}
      </div>

      <div className="bg-white/60 backdrop-blur-md rounded-2xl border border-white/40 shadow-sm border-gray-200/40 relative overflow-hidden transition-all duration-300">
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-8 px-6">
            <Icons.Spinner className="w-7 h-7 animate-spin text-brand-gray mb-2" />
            <p className="text-sm text-brand-gray animate-pulse font-medium">
              Checking email context...
            </p>
          </div>
        )}

        {!isLoading && !hasEmails && (
          <div className="flex flex-col items-center justify-center py-7 px-6 text-center">
            <div className="w-11 h-11 bg-gray-50 rounded-full flex items-center justify-center mb-3">
              <Icons.Email className="w-5 h-5 text-gray-400" />
            </div>
            <p className="text-sm text-gray-500 font-medium mb-4">
              {status === 'no_contact' &&
                'No contact with an email address was found on this Salesforce opportunity.'}
              {status === 'no_emails' &&
                `No recent emails found for ${state?.contact_emails.join(', ') || 'this contact'}.`}
              {status === 'reauth_required' &&
                'Gmail authorization expired — reconnect Gmail in Settings.'}
              {status === 'error' &&
                'Could not load email context. Please try refreshing.'}
              {(status === 'never_synced' || status === 'unavailable' || status === 'ok') &&
                'Load recent emails with the opportunity contact to enrich conversations with Lee.'}
            </p>
            <Button
              variant="outlined-secondary"
              size="sm"
              onClick={sync}
              disabled={isPending || isOnCooldown}
            >
              {isPending
                ? 'Refreshing…'
                : isOnCooldown
                  ? 'Just refreshed'
                  : refreshLabel}
            </Button>
          </div>
        )}

        {!isLoading && hasEmails && (
          <div className="p-5 flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                {state?.count} recent {state?.count === 1 ? 'email' : 'emails'} loaded for Lee
              </p>
              {state?.contact_emails && state.contact_emails.length > 0 && (
                <p className="text-xs text-brand-gray font-medium truncate">
                  Contact: {state.contact_emails.join(', ')}
                </p>
              )}
              {syncedLabel && (
                <p className="text-[11px] text-brand-gray/70 font-medium">
                  Last refreshed {syncedLabel}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <AsyncActionButton
                icon={<Icons.Refresh className="w-3 h-3 text-brand-gray/70" />}
                onTrigger={sync}
                isPending={isPending}
                isSuccess={isSuccess}
                isError={isError}
                disabled={isOnCooldown}
                disableOnSuccess={true}
                title={
                  isPending
                    ? 'Refreshing email context…'
                    : isOnCooldown
                      ? 'Just refreshed'
                      : refreshLabel
                }
              />
              <span className="text-[9px] font-bold uppercase tracking-[0.1em] text-brand-gray/60">
                Refresh
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

