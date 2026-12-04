import React, { createContext, useContext } from 'react';
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from '../utils/siteAppearance';

export const IconPackContext = createContext<SiteSettings>(DEFAULT_SITE_SETTINGS);

export function useIconPackSettings(): SiteSettings {
  return useContext(IconPackContext);
}
