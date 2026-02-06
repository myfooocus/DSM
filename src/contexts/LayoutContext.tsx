import { createContext, useContext, useState, ReactNode } from 'react';

interface LayoutContextType {
  layoutWidth: number;
  setLayoutWidth: (width: number) => void;
}

const LayoutContext = createContext<LayoutContextType | undefined>(undefined);

export function LayoutProvider({ children }: { children: ReactNode }) {
  const [layoutWidth, setLayoutWidth] = useState(100);
  return (
    <LayoutContext.Provider value={{ layoutWidth, setLayoutWidth }}>
      {children}
    </LayoutContext.Provider>
  );
}

export function useLayout() {
  const context = useContext(LayoutContext);
  if (!context) throw new Error('useLayout must be used within LayoutProvider');
  return context;
}
