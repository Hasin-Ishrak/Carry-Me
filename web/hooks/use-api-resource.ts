'use client';

import { useCallback, useEffect, useState } from 'react';

import type { Dispatch, SetStateAction } from 'react';

import { ApiError, errorMessage } from '@/lib/api';

export interface ApiResource<T> {
  data: T;
  loading: boolean;
  error: string | null;
  errorStatus: number | null;
  reload: () => Promise<void>;
  setData: Dispatch<SetStateAction<T>>;
}

/** Small fetch-on-mount resource with loading / error / manual refresh. */
export function useApiResource<T>(
  loader: () => Promise<T>,
  initial: T,
): ApiResource<T> {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorStatus(null);
    try {
      const next = await loader();
      setData(next);
    } catch (cause) {
      setError(errorMessage(cause));
      setErrorStatus(cause instanceof ApiError ? cause.status : null);
    } finally {
      setLoading(false);
    }
  }, [loader]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, loading, error, errorStatus, reload, setData };
}
