import type { ErpApiService } from './ErpApiService';
import { HttpOdooBffClient } from './http/HttpOdooBffClient';
import { MockErpApiClient } from './mock/MockErpApiClient';

export type ApiClientMode = 'mock' | 'http';

export interface ApiClientEnv {
  VITE_API_MODE?: string;
  PROD?: boolean;
}

export interface ApiClientBundle {
  client: ErpApiService;
  mode: ApiClientMode;
  mockControls?: MockErpApiClient;
}

declare global {
  interface Window {
    __ERP_MOCK__?: MockErpApiClient;
  }
}

export function resolveApiClientMode(
  env?: ApiClientEnv,
  modeOverride?: ApiClientMode,
): ApiClientMode {
  if (modeOverride) {
    return modeOverride;
  }

  const rawMode = env?.VITE_API_MODE?.trim();
  const isProd = Boolean(env?.PROD);

  if (rawMode === 'http' || rawMode === 'mock') {
    return rawMode;
  }

  if (isProd) {
    throw new Error(
      rawMode
        ? `Invalid VITE_API_MODE "${rawMode}" in production build. Expected "http" or "mock".`
        : 'Missing VITE_API_MODE in production build. Set VITE_API_MODE="http" (or "mock" explicitly).',
    );
  }

  return 'mock';
}

export class ApiClientFactory {
  static create(modeOverride?: ApiClientMode): ApiClientBundle {
    const metaEnv =
      typeof import.meta !== 'undefined'
        ? (import.meta as { env?: ApiClientEnv }).env
        : undefined;
    const mode = resolveApiClientMode(metaEnv, modeOverride);

    if (mode === 'http') {
      if (typeof window !== 'undefined') {
        delete window.__ERP_MOCK__;
      }
      return {
        client: new HttpOdooBffClient(),
        mode: 'http',
      };
    }

    const mockClient = new MockErpApiClient();
    if (typeof window !== 'undefined') {
      window.__ERP_MOCK__ = mockClient;
    }
    return {
      client: mockClient,
      mode: 'mock',
      mockControls: mockClient,
    };
  }
}
