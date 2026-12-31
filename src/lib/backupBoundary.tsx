import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Label } from '../components/design';
import { restoreDemo, syncProgress } from './backupStorage';
import type { Backup, ProgressSnapshot } from './progressSync';

type Request = ({ type: 'demo'; data: ProgressSnapshot } | { type: 'sync'; remote: Backup | null }) & { am: boolean };
type Actions = {
  start: (action: Request) => void;
  deleteCopy: (remote: Backup) => Promise<void>;
  notice: string;
  clear: () => void;
};
const Context = createContext<Actions | null>(null);

export function useBackupActions() {
  const actions = useContext(Context);
  if (!actions) throw new Error('Backup boundary missing.');
  return actions;
}

// Detach scoped writers before merging. Remount every consumer (including
// the quote clock and lesson registry) from one checked copy after saving.
export function BackupBoundary({ owner, children }: { owner?: string; children: React.ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const [notice, setNotice] = useState('');
  const pending = useRef<Promise<string> | null>(null);
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  useEffect(() => {
    if (!request) return;
    let attached = true;
    pending.current ??= request.type === 'demo'
      ? owner ? Promise.reject(new Error('REAUTH')) : restoreDemo(request.data, () => live.current)
      : syncProgress(owner ?? '', request.remote, false, () => live.current);
    const done = (message: string) => {
      if (!attached) return;
      pending.current = null;
      setNotice(message);
      setRequest(null);
    };
    pending.current.then(done, error => done(error instanceof Error ? error.message : 'UNAVAILABLE'));
    return () => { attached = false; };
  }, [owner, request]);
  if (request) return <View style={{ flex: 1, padding: 32, gap: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F6F2' }}>
    <ActivityIndicator color="#415C81" size="large" />
    <Label bold color="#0E1E36">{request.am ? 'እባክዎ ይጠብቁ…' : 'Updating your backup…'}</Label>
  </View>;
  // Cloud deletion leaves the learner mounted, including any unsaved edits.
  const deleteCopy = async (remote: Backup) => {
    const result = await syncProgress(owner ?? '', remote, true, () => live.current);
    if (live.current) setNotice(result);
  };
  return <Context.Provider value={{ notice, clear: () => setNotice(''), start: action => setRequest(current => current ?? action), deleteCopy }}>
    {children}
  </Context.Provider>;
}
