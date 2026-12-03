import { useCallback, useEffect, useState } from 'react';
import { listContracts } from '../api';
import type { ContractListQuery, ContractSummary } from '../type';

interface Result {
  key: string;
  contracts?: ContractSummary[];
  error?: string;
}

export interface ContractsState {
  contracts: ContractSummary[] | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useContracts(query: ContractListQuery): ContractsState {
  const key = JSON.stringify(query);
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listContracts(JSON.parse(key) as ContractListQuery).then(
      (contracts) => {
        if (active) setResult({ key, contracts });
      },
      (err: unknown) => {
        if (active) setResult({ key, error: err instanceof Error ? err.message : 'Could not load contracts.' });
      },
    );
    return () => {
      active = false;
    };
  }, [key, attempt]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  const current = result?.key === key ? result : null;
  return {
    contracts: current?.contracts ?? null,
    loading: current === null,
    error: current?.error ?? null,
    refresh,
  };
}
