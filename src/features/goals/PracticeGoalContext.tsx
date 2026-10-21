import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { IDatabase } from '../../data/databaseInterface';
import { getPracticeGoal, setPracticeClass } from '../../data/practiceGoals';
import type { PracticeClassId, PracticeGoal } from '../../domain/practiceGoal';
import { isVaultDatabaseActive } from '../../accounts/learningAccess';

type GoalContext = { goal: PracticeGoal | null; ready: boolean; error: boolean; available: boolean; save(id: PracticeClassId): Promise<void>; reload(): void };
const Context = createContext<GoalContext>({ goal: null, ready: true, error: false, available: false, save: async () => {}, reload: () => {} });
export const usePracticeGoal = () => useContext(Context);
export function PracticeGoalProvider({ db, userId, children }: React.PropsWithChildren<{ db: IDatabase; userId: string }>) {
  const [goal, setGoal] = useState<PracticeGoal | null>(null), [ready, setReady] = useState(false), [error, setError] = useState(false), [retry, setRetry] = useState(0);
  const epoch = useRef(0), saving = useRef(false);
  useEffect(() => {
    const ticket = ++epoch.current; setReady(false); setError(false); setGoal(null);
    void getPracticeGoal(db, userId).then(value => { if (epoch.current === ticket && isVaultDatabaseActive(db)) { setGoal(value); setReady(true); } })
      .catch(() => { if (epoch.current === ticket) setError(true); });
    return () => { epoch.current++; };
  }, [db, userId, retry]);
  const save = async (id: PracticeClassId) => {
    if (!ready || saving.current || !isVaultDatabaseActive(db)) throw Error('PRACTICE_GOAL_UNAVAILABLE');
    const ticket = epoch.current; saving.current = true;
    try { const value = await setPracticeClass(db, userId, id); if (ticket !== epoch.current || !isVaultDatabaseActive(db)) throw Error('VAULT_SESSION_STALE'); setGoal(value); }
    finally { saving.current = false; }
  };
  return <Context.Provider value={{ goal, ready, error, available: true, save, reload: () => setRetry(value => value + 1) }}>{children}</Context.Provider>;
}
