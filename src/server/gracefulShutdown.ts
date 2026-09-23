import { Server } from 'http';

interface ClosableStore { close(): void }
type Exit = (code: number) => void;
type Schedule = (callback: () => void, milliseconds: number) => { unref?: () => unknown };

/** Stop admission, drain ordinary requests, close SQLite, and bound shutdown to five seconds. */
export function createGatewayShutdown(
  server: Pick<Server,'close'>,
  store?: ClosableStore,
  exit: Exit = code => process.exit(code),
  schedule: Schedule = (callback,milliseconds) => setTimeout(callback,milliseconds),
) {
  let started=false;
  return () => {
    if (started) return;
    started=true;
    server.close(() => { store?.close(); exit(0); });
    schedule(() => exit(1),5000).unref?.();
  };
}
