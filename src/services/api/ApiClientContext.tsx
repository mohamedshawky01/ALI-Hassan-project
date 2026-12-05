import React, { createContext, useContext, useMemo } from 'react';
import { ApiClientFactory, type ApiClientBundle } from './ApiClientFactory';
import type { ErpApiService } from './ErpApiService';

const ApiClientContext = createContext<ApiClientBundle | null>(null);

export const ApiClientProvider: React.FC<{
  children: React.ReactNode;
  bundleOverride?: ApiClientBundle;
}> = ({ children, bundleOverride }) => {
  const bundle = useMemo(() => bundleOverride ?? ApiClientFactory.create(), [bundleOverride]);
  return <ApiClientContext.Provider value={bundle}>{children}</ApiClientContext.Provider>;
};

export function useErpApi(): ErpApiService {
  const ctx = useContext(ApiClientContext);
  if (!ctx) {
    throw new Error('useErpApi must be used within ApiClientProvider');
  }
  return ctx.client;
}

export function useApiClientBundle(): ApiClientBundle {
  const ctx = useContext(ApiClientContext);
  if (!ctx) {
    throw new Error('useApiClientBundle must be used within ApiClientProvider');
  }
  return ctx;
}
