import { useCallback, useEffect, useRef, useState } from 'react';
import { DefectListQuery, DefectListResult, listDefects } from '../../api/defects';

export const BLANK_QUERY: DefectListQuery = {
  q: '',
  status: '',
  componentId: '',
  ownerId: '',
  severity: '',
};

export type DefectListPhase = 'loading' | 'error' | 'ready';

export function useDefectList() {
  const [query, setQuery] = useState<DefectListQuery>(BLANK_QUERY);
  const [data, setData] = useState<DefectListResult | null>(null);
  const [phase, setPhase] = useState<DefectListPhase>('loading');
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const request = ++latest.current;
    listDefects(query).then(
      (result) => {
        if (request !== latest.current) return;
        setData(result);
        setPhase('ready');
      },
      () => {
        if (request !== latest.current) return;
        setPhase('error');
      },
    );
  }, [query, attempt]);

  const retry = useCallback(() => {
    setPhase('loading');
    setAttempt((n) => n + 1);
  }, []);
  const change = useCallback(
    (patch: Partial<DefectListQuery>) => setQuery((q) => ({ ...q, ...patch })),
    [],
  );
  const clear = useCallback(() => setQuery(BLANK_QUERY), []);
  const applied = Object.values(query).some((v) => v.trim() !== '');

  return { query, data, phase, applied, change, clear, retry };
}
