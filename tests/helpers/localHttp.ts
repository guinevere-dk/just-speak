import { Server } from 'http';
import { AddressInfo } from 'net';

/** Avoid Fetch's reserved-port list when Windows allocates a low ephemeral port. */
export async function listenLocalHttp(server: Server): Promise<string> {
  for (let attempt = 0; attempt < 50; attempt++) {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    if (port >= 1024 && ![1719,1720,1723,2049,3659,4045,4190,5060,5061,6000,6566,6665,6666,6667,6668,6669,6679,6697,10080].includes(port)) return `http://127.0.0.1:${port}`;
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
  throw new Error('Could not allocate a local HTTP test port');
}
