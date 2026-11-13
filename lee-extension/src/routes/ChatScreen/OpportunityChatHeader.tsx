import { useMemo } from 'react';
import { Button, BackButton, Icons, AsyncActionButton } from '~Shared/UI';
import type { Opportunity } from '~Shared/Types';
import { useIntegrations, useModjoSync, useEmailContext } from '~Shared/Hooks';

interface OpportunityChatHeaderProps {
  opportunity: Opportunity;
  isWidget?: boolean;
  onCloseWidget?: () => void;
  onNavigateBack: () => void;
  onOpenDetails: () => void;
  hasMessages?: boolean;
}

export const OpportunityChatHeader = ({
  opportunity,
  isWidget = false,
  onCloseWidget,
  onNavigateBack,
  onOpenDetails,
  hasMessages = false
}: OpportunityChatHeaderProps) => {

  const { isIntegrationActive } = useIntegrations();
  const hasModjoSynced = !!opportunity.modjo_deal_id;
  const showModjo = hasModjoSynced && isIntegrationActive('modjo');
  const { sync, isPending, isSuccess, isError, isOnCooldown } = useModjoSync(opportunity, hasMessages);
  const {
    canUseEmailContext,
    sync: syncEmail,
    isPending: isEmailPending,
    isSuccess: isEmailSuccess,
    isError: isEmailError,
    isOnCooldown: isEmailOnCooldown,
  } = useEmailContext(opportunity);

  const emailSyncButtonTitle = useMemo(() => {
    if (isEmailPending) return 'Refreshing email context…';
    if (isEmailSuccess) return 'Email context refreshed!';
    if (isEmailError) return 'Email refresh failed';
    if (isEmailOnCooldown) return 'Email context just refreshed';
    return 'Refresh email context';
  }, [isEmailPending, isEmailSuccess, isEmailError, isEmailOnCooldown]);

  const modjoSyncButtonTitle = useMemo(() => {
    if (isPending) return 'Syncing Modjo data…';
    if (isSuccess) return 'Synced!';
    if (isError) return 'Sync failed';
    if (isOnCooldown) return 'Already synced';
    return 'Refresh Modjo data';
  }, [isPending, isSuccess, isError, isOnCooldown]);

  return (
    <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-sm border-b border-gray-200/50 px-4 py-3 animate-in slide-in-from-top-2">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center space-x-3 flex-1 min-w-0">
          <BackButton
            onClick={isWidget ? (onCloseWidget || onNavigateBack) : onNavigateBack}
            close={isWidget}
          />

          <div className="min-w-0 max-w-full">
            <div className="flex flex-col">
              <h1 className="text-base font-bold text-gray-900 truncate font-sans" title={opportunity.name}>
                {opportunity.name}
              </h1>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="flex items-center gap-1.5 text-brand-gray">
                  <Icons.Company className="w-3.5 h-3.5" />
                  <span className="text-xs font-medium truncate max-w-[120px]">
                    {opportunity.clientName || 'No client specified'}
                  </span>
                </div>
                {opportunity.amount && (
                  <span className="text-xs text-brand-gray font-medium shrink-0 border-l border-gray-200 pl-2">
                    {new Intl.NumberFormat("de-DE", {
                      style: "currency",
                      currency: "EUR"
                    }).format(opportunity.amount)}
                  </span>
                )}
                {showModjo && (
                  <div className="flex items-center shrink-0 border-l border-gray-200 pl-2">
                    <AsyncActionButton
                      icon={<Icons.Modjo className="w-4 h-4" />}
                      onTrigger={sync}
                      isPending={isPending}
                      isSuccess={isSuccess}
                      isError={isError}
                      disabled={isOnCooldown}
                      title={modjoSyncButtonTitle}
                    />
                  </div>
                )}
                {canUseEmailContext && (
                  <div className="flex items-center shrink-0 border-l border-gray-200 pl-2">
                    <AsyncActionButton
                      icon={<Icons.Email className="w-4 h-4 text-brand-gray" />}
                      onTrigger={syncEmail}
                      isPending={isEmailPending}
                      isSuccess={isEmailSuccess}
                      isError={isEmailError}
                      disabled={isEmailOnCooldown}
                      title={emailSyncButtonTitle}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <Button
          variant="outlined-secondary"
          onClick={onOpenDetails}
          responsiveLabel={true}
          label="Details"
          icon={
            <svg className="w-4 h-4 text-brand-gray" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      </div>
    </div>
  );
};
