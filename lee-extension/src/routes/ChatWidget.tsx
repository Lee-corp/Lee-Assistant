import React, { useState } from 'react';
import { ChatScreen } from './ChatScreen';
import OpportunityDetails from './OpportunityDetails';
import CreateOpportunity from './CreateOpportunity';
import type { ActiveWidget } from '~Shared/Context/DashboardContext';
import { Resizer } from '~Shared/UI';

interface ChatWidgetProps {
  activeWidget: ActiveWidget;
  onClose: () => void;
}

export const ChatWidget: React.FC<ChatWidgetProps> = ({ activeWidget, onClose }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [detailsWidth, setDetailsWidth] = useState(500);
  const [isResizingDetails, setIsResizingDetails] = useState(false);

  return (
    <div className="w-full h-full bg-white border-l border-gray-200 z-20 flex flex-row pt-safe overflow-hidden">
      <div className="flex-1 min-w-[300px] flex flex-col h-full bg-white relative z-10">
        {activeWidget.type === 'opportunity-create' ? (
          <CreateOpportunity isWidget={true} onCloseWidget={onClose} />
        ) : activeWidget.opportunity ? (
          <ChatScreen
            isWidget={true}
            widgetOpportunity={activeWidget.opportunity}
            onCloseWidget={onClose}
            onToggleDetails={() => setShowDetails(prev => !prev)}
          />
        ) : null}
      </div>

      {showDetails && activeWidget.type !== 'opportunity-create' && activeWidget.opportunity && (
        <>
          <Resizer
            className="hidden lg:flex"
            onResizeStart={() => setIsResizingDetails(true)}
            onResize={(delta) => setDetailsWidth(prev => Math.max(350, Math.min(800, prev - delta)))}
            onResizeEnd={() => setIsResizingDetails(false)}
          />
          <div
            style={{ width: `${detailsWidth}px` }}
            className={`flex-none flex flex-col h-full bg-white border-l border-gray-200 shadow-xl z-20 animate-in slide-in-from-right-8 ${!isResizingDetails ? 'duration-300' : ''}`}
          >
            <OpportunityDetails
              isWidget={true}
              widgetOpportunity={activeWidget.opportunity}
              onCloseWidget={() => setShowDetails(false)}
            />
          </div>
        </>
      )}
    </div>
  );
};
