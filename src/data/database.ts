import * as SQLite from 'expo-sqlite';
import { IDatabase } from './databaseInterface';
import { migrateDatabase } from './migrations';
export { seedDatabase } from './seedData';

export class ExpoDatabaseAdapter implements IDatabase {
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

  async withExclusiveTransactionAsync<T>(action: (txn: IDatabase) => Promise<T>): Promise<T> {
    let result: T;
    await this.db.withExclusiveTransactionAsync(async (nativeTxn) => {
      const adapter = new ExpoDatabaseAdapter(nativeTxn as any);
      result = await action(adapter);
    });
    return result!;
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
