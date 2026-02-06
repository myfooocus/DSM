import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from './AuthContext';

export interface IconSizeSettings {
  mobile: number;
  tablet: number;
  desktop: number;
}

const DEFAULT_SIZES: IconSizeSettings = {
  mobile: 96,
  tablet: 64,
  desktop: 32,
};

const SIZE_OPTIONS = [48, 64, 80, 96, 112];

interface IconSizeContextType {
  sizes: IconSizeSettings;
  setSizes: (sizes: IconSizeSettings) => void;
  saveSizes: () => Promise<void>;
  SIZE_OPTIONS: number[];
  getResponsiveClasses: () => { button: string; icon: string };
}

const IconSizeContext = createContext<IconSizeContextType | null>(null);

export function IconSizeProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [sizes, setSizes] = useState<IconSizeSettings>(DEFAULT_SIZES);

  useEffect(() => {
    if (profile?.settings?.icon_sizes) {
      setSizes(profile.settings.icon_sizes as IconSizeSettings);
    }
  }, [profile]);

  // Apply CSS variables
  useEffect(() => {
    document.documentElement.style.setProperty('--icon-size-mobile', `${sizes.mobile}px`);
    document.documentElement.style.setProperty('--icon-size-tablet', `${sizes.tablet}px`);
    document.documentElement.style.setProperty('--icon-size-desktop', `${sizes.desktop}px`);
    document.documentElement.style.setProperty('--icon-inner-mobile', `${Math.round(sizes.mobile * 0.4)}px`);
    document.documentElement.style.setProperty('--icon-inner-tablet', `${Math.round(sizes.tablet * 0.4)}px`);
    document.documentElement.style.setProperty('--icon-inner-desktop', `${Math.round(sizes.desktop * 0.5)}px`);
  }, [sizes]);

  async function saveSizes() {
    if (!profile?.id) return;
    const newSettings = { ...(profile.settings || {}), icon_sizes: sizes };
    await supabase.from('profiles').update({ settings: newSettings }).eq('id', profile.id);
  }

  function getResponsiveClasses() {
    // Generate Tailwind-like classes based on sizes
    const mobileSize = sizes.mobile;
    const tabletSize = sizes.tablet;
    const desktopSize = sizes.desktop;
    
    return {
      button: `action-icon-btn`,
      icon: `action-icon-svg`,
    };
  }

  return (
    <IconSizeContext.Provider value={{ sizes, setSizes, saveSizes, SIZE_OPTIONS, getResponsiveClasses }}>
      {children}
    </IconSizeContext.Provider>
  );
}

export function useIconSize() {
  const context = useContext(IconSizeContext);
  if (!context) throw new Error('useIconSize must be used within IconSizeProvider');
  return context;
}
