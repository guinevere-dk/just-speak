import * as SQLite from 'expo-sqlite';
import { IDatabase } from './databaseInterface';
import { migrateDatabase } from './migrations';
export { seedDatabase } from './seedData';

export class ExpoDatabaseAdapter implements IDatabase {
  // Expo opens a separate native connection for each exclusive transaction.
  // Queue work on this database port: post-save reads and journal completion
  // must not race each other for its write lock. A rejection releases the queue.
  private transactionTail: Promise<void> = Promise.resolve();
  constructor(public db: SQLite.SQLiteDatabase) {}

  async execAsync(sql: string): Promise<void> {
    await this.db.execAsync(sql);
  }

  async runAsync(sql: string, params: any[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
    const res = await this.db.runAsync(sql, ...params);
    return { lastInsertRowId: res.lastInsertRowId, changes: res.changes };
  }

  async getFirstAsync<T>(sql: string, params: any[] = []): Promise<T | null> {
    return await this.db.getFirstAsync<T>(sql, ...params);
  }

  async getAllAsync<T>(sql: string, params: any[] = []): Promise<T[]> {
    return await this.db.getAllAsync<T>(sql, ...params);
  }

  withExclusiveTransactionAsync<T>(action: (txn: IDatabase) => Promise<T>): Promise<T> {
    const work = this.transactionTail.then(async () => {
      let result: T;
      await this.db.withExclusiveTransactionAsync(async (nativeTxn) => {
        const adapter = new ExpoDatabaseAdapter(nativeTxn as any);
        result = await action(adapter);
      });
      return result!;
    });
    this.transactionTail = work.then(() => undefined, () => undefined);
    return work;
  }
}

let dbInstance: IDatabase | null = null;

export async function getDatabase(): Promise<IDatabase> {
  if (dbInstance) return dbInstance;
  const nativeDb = await SQLite.openDatabaseAsync('just_speak_v1.db');
  await nativeDb.execAsync('PRAGMA foreign_keys = ON;');
  const adapter = new ExpoDatabaseAdapter(nativeDb);
  await initDatabase(adapter);
  dbInstance = adapter;
  return dbInstance;
}

export async function initDatabase(db: IDatabase): Promise<void> {
  await migrateDatabase(db);
}
