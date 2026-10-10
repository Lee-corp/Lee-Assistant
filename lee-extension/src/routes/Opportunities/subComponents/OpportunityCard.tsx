import type { Opportunity } from "~Shared/Types"
import { Icons, Avatar, Tag } from "~Shared/UI"
import { logoResolver } from "~Shared/utils"
import { useIntegrations } from "~Shared/Hooks"


interface Props {
  opportunity: Opportunity
  onNavigate: (opportunity: Opportunity) => void
}

export const OpportunityCard = ({ opportunity, onNavigate }: Props) => {

  const { isIntegrationActive } = useIntegrations();
  const hasModjoSynced = !!opportunity.modjo_deal_id && isIntegrationActive('modjo');

  return (
    <div
      onClick={() => onNavigate(opportunity)}
      className="group relative flex flex-1 min-w-[300px] flex-col justify-between overflow-hidden rounded-2xl border border-gray-100 bg-white/70 backdrop-blur-sm p-6 shadow-sm transition-all duration-300 hover:shadow-md hover:border-brand-indigo/30 cursor-pointer">
      <div className="flex flex-1 flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <Avatar
                name={opportunity.clientName || opportunity.name}
                src={logoResolver(opportunity.clientName || opportunity.name)}
              />
              <h3 className="text-base font-bold text-slate-900 tracking-tight transition-colors duration-200 group-hover:text-brand-indigo">
                {opportunity.name}
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <div
                className={`inline-flex items-center justify-center p-1 rounded-full bg-brand-gray-light border border-gray-100/50 flex-shrink-0`}
                title={opportunity.salesforceOpportunityId ? "Salesforce Sync" : "Manual Entry"}>
                {opportunity.salesforceOpportunityId ? (
                  <Icons.Salesforce />
                ) : (
                  <Icons.Lee className="w-4 h-4 shadow-none" grayscale />
                )}
              </div>
              {hasModjoSynced && (
                <div
                  className={`inline-flex items-center justify-center p-1 rounded-full bg-brand-gray-light border border-gray-100/50 flex-shrink-0`}
                  title={opportunity.has_modjo_calls ? "Modjo Calls available" : "Modjo connected"}>
                  <Icons.Modjo className="w-4 h-4" />
                </div>
              )}
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Tag variant="primary-outlined">{opportunity.stage}</Tag>
              {opportunity.type && (
                <Tag variant="secondary">{opportunity.type}</Tag>
              )}
            </div>
            <div className="space-y-1.5">
              {opportunity.clientName && (
                <p className="flex items-center gap-2">
                  <span className="text-micro font-bold uppercase tracking-wider text-brand-gray">Client:</span>{" "}
                  <span className="text-sm font-semibold text-slate-700">
                    {opportunity.clientName}
                  </span>
                </p>
              )}
              {opportunity.amount && (
                <div className="flex items-center gap-2">
                  <span className="text-micro font-bold uppercase tracking-wider text-brand-gray">Value:</span>{" "}
                  <Tag variant="secondary" size="md" className="bg-gray-50/50">
                    {new Intl.NumberFormat("de-DE", {
                      style: "currency",
                      currency: "EUR"
                    }).format(opportunity.amount)}
                  </Tag>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {opportunity.messageCount !== undefined && opportunity.messageCount > 0 && (
        <div className="absolute bottom-4 right-4 flex items-center gap-1.5 bg-purple-subtle text-purple-600 rounded-full px-2 py-1 border border-purple-100/50">
          <Icons.Message />
          <span className="text-micro font-bold leading-none">
            {opportunity.messageCount}
          </span>
        </div>
      )}
    </div>
  )
}
