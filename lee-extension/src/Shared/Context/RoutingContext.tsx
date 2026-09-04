import { type Context, createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { type To, useNavigate } from "react-router-dom";
import { LAST_ROUTE_KEY } from '~Shared/Config';
import { isBigScreen } from '~Shared/utils/screens';
import type { Opportunity } from "~Shared/Types";
import { TOKEN_KEY } from '~Shared/Constants';

export type WidgetType = 'opportunity-chat' | 'opportunity-create'

export interface ActiveWidget {
  type: WidgetType
  opportunity?: Opportunity
}

export interface WidgetManagerNav {
  isDrawerOpen: boolean
  setIsDrawerOpen: (open: boolean) => void
  toggleDrawer: () => void
  isSidebarHovered: boolean
  setIsSidebarHovered: (hovered: boolean) => void
  activeWidget: ActiveWidget | null
  setActiveWidget: (widget: ActiveWidget | null) => void
}

export const useRoutingState = <State = unknown>(
  activeWidget: ActiveWidget | null,
  setActiveWidget: (widget: ActiveWidget | null) => void,
  setIsDrawerOpen: (open: boolean) => void
) => {
  const navigate = useNavigate()
  const [state, setState] = useState<State | undefined>(undefined)

  useEffect(() => {
    chrome.storage.sync.get([LAST_ROUTE_KEY, 'state']).then(obj => {
      if (obj[LAST_ROUTE_KEY]) {
        navigate(JSON.parse(obj[LAST_ROUTE_KEY]))
      }
      if (obj['state']) {
        const parsedState = JSON.parse(obj['state'])
        if (parsedState !== null) {
          setState(parsedState)
        }
      }
    })

    const handleStorageChange = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string
    ) => {
      if (areaName !== 'sync') return

      if (changes[TOKEN_KEY] && !changes[TOKEN_KEY].newValue) {
        setActiveWidget(null);
        setIsDrawerOpen(false);
      }

      if (changes[LAST_ROUTE_KEY]) {
        const change = changes[LAST_ROUTE_KEY]
        if (change.newValue) {
          navigate(JSON.parse(change.newValue))
        }
      }

      if (changes['state']) {
        const change = changes['state']
        if (change.newValue) {
          const parsedState = JSON.parse(change.newValue)
          if (parsedState !== null) {
            setState(parsedState)
          }
        }
      }
    }

    chrome.storage.onChanged.addListener(handleStorageChange)
    return () => chrome.storage.onChanged.removeListener(handleStorageChange)
  }, [])

  const goBack = async () => {
    if (activeWidget) {
      setActiveWidget(null);
      return;
    }

    const { historyStack = [] } = await chrome.storage.sync.get(['historyStack']);
    if (historyStack.length > 1) {
      const newStack = [...historyStack];
      newStack.pop();
      const lastRoute = newStack.pop();

      const updatedStack = [...newStack, lastRoute];
      chrome.storage.sync.set({
        [LAST_ROUTE_KEY]: JSON.stringify(lastRoute),
        historyStack: updatedStack
      });
    } else {
      chrome.storage.sync.set({ [LAST_ROUTE_KEY]: JSON.stringify('/') });
    }
  }

  const navigateOverride = async (to: To, options: { state: State | undefined } = { state: undefined }) => {
    let finalTo = to;
    if (isBigScreen()) {
      if (to === '/create-opportunity') {
        setActiveWidget({ type: 'opportunity-create' });
        finalTo = '/opportunities';
      } else if (to === '/chat') {
        setActiveWidget({ type: 'opportunity-chat', opportunity: (options.state as any)?.opportunity });
        finalTo = '/opportunities';
      }
    }

    setState(options.state);
    navigate(finalTo, { state: options.state });

    const { historyStack = [] } = await chrome.storage.sync.get(['historyStack']);
    const newStack = [...historyStack, finalTo];

    if (newStack.length > 10) newStack.shift();

    chrome.storage.sync.set({
      [LAST_ROUTE_KEY]: JSON.stringify(finalTo),
      state: JSON.stringify(options.state || null),
      historyStack: newStack
    });
  }

  return {
    navigate: navigateOverride,
    goBack,
    state,
  }
}

interface RoutingContextProps<State = unknown> {
  navigate: (to: To, options?: { state: State | undefined }) => void,
  goBack: () => void,
  state: State | undefined,
  dashboardNav: WidgetManagerNav
}

const RoutingContext = createContext<RoutingContextProps | undefined>(undefined)

export const useRouting = <State = unknown>(): RoutingContextProps<State> => {
  const context = useContext(RoutingContext as Context<RoutingContextProps<State>>)
  if (!context) {
    throw new Error("useRouting must be used within a RoutingProvider")
  }
  return context
}

export const RoutingProvider = ({ children }: { children: ReactNode }) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [activeWidget, setActiveWidget] = useState<ActiveWidget | null>(null)
  const [isSidebarHovered, setIsSidebarHovered] = useState(false)

  const dashboardNav: WidgetManagerNav = {
    isDrawerOpen,
    setIsDrawerOpen,
    toggleDrawer: () => setIsDrawerOpen(prev => !prev),
    isSidebarHovered,
    setIsSidebarHovered,
    activeWidget,
    setActiveWidget
  }

  const routingState = useRoutingState(activeWidget, setActiveWidget, setIsDrawerOpen);

  return (
    <RoutingContext.Provider value={{ ...routingState, dashboardNav }}>
      {children}
    </RoutingContext.Provider>
  )
}

