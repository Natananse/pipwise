import { createContext, useContext, useSyncExternalStore } from 'react';
import { navigationMenu } from './tradeChrome';

export const NavigationPinned = createContext(false);
export function useCollapsedNavigation() {
  const pinned = useContext(NavigationPinned);
  const open = useSyncExternalStore(navigationMenu.subscribe, navigationMenu.getSnapshot, navigationMenu.getServerSnapshot);
  return !pinned && !open;
}
