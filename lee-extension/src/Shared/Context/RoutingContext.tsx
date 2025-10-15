import { type Context, createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { type To, useNavigate } from "react-router-dom";
import { LAST_ROUTE_KEY } from '~Shared/Config';


export const useRoutingState = <State = unknown>() => {
  const navigate = useNavigate()
  const [previousRoute, setPreviousRoute] = useState<To>('/')
  const [state, setState] = useState<State|undefined>(undefined)

  // We stop using the navigate function from 'react-router-dom'
  // Instead we watch the lastRoute change and we navigate
  //  to the correct route afterwards
  //
  // This guarantees that all instances of the extension (tab and popup) have matching routes at all time.
  useEffect(() => {

    // Load initial values on mount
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

      if (changes[LAST_ROUTE_KEY]) {
        const change = changes[LAST_ROUTE_KEY]
        console.log("Route change detected:", change)

        if (change.oldValue) {
          setPreviousRoute(JSON.parse(change.oldValue))
        }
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

    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange)
    }
  }, [])

  const goBack = () => {
    chrome.storage.sync.set({ [LAST_ROUTE_KEY]: JSON.stringify(previousRoute) });
  }

  // TODO: add other params that can be passed to navigate
  const navigateOverride = (to: To, options: {state: State|undefined} = {state: undefined}) => {
    // We just set the last route to the new one
    // The watch above will handle changing the route
    chrome.storage.sync.set({ [LAST_ROUTE_KEY]: JSON.stringify(to), state: JSON.stringify(options.state || null) });
  }

  return {
    navigate: navigateOverride,
    goBack,
    state,
  }
}

interface RoutingContextProps<State = unknown> {
  navigate: (to: To, options?: {state: State|undefined}) => void,
  goBack: () => void,
  state: State|undefined,
}
const RoutingContext = createContext<RoutingContextProps>({
  navigate: () => {},
  goBack: () => {},
  state: undefined,
})
export const useRouting = <State = unknown>(): RoutingContextProps<State> => {
  const context = useContext(RoutingContext as Context<RoutingContextProps<State>>)

  if (!context) {
    throw "useRouting can only be used within the 'RoutingProvider'."
  }

  return context
}

export const RoutingProvider = ({ children }: { children: ReactNode }) => {
  const state = useRoutingState();

  return (
    <RoutingContext.Provider value={state}>
      {children}
    </RoutingContext.Provider>
  )
}
