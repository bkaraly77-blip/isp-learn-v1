import { createContext, useContext } from 'react';

export interface UserGuideContextValue {
  isGuideOpen: boolean;
  openGuide: () => void;
  closeGuide: () => void;
}

export const UserGuideContext = createContext<UserGuideContextValue>({
  isGuideOpen: false,
  openGuide: () => {},
  closeGuide: () => {},
});

export function useUserGuide(): UserGuideContextValue {
  return useContext(UserGuideContext);
}
