import Database from 'better-sqlite3';
import { IDatabase } from './databaseInterface';
import { SCHEMA_SQL } from './schema';
import { seedDatabase } from './seedData';
import { migrateDatabase } from './migrations';

export class NodeDatabaseAdapter implements IDatabase {
  private mutex: Promise<void> = Promise.resolve();

  constructor(public db: Database.Database) {}

  async execAsync(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async runAsync(sql: string, params: any[] = []): Promise<{ lastInsertRowId: number; changes: number }> {
    const stmt = this.db.prepare(sql);
    const info = stmt.run(...params);
    return {
      lastInsertRowId: Number(info.lastInsertRowid),
      changes: info.changes,
    };
  }

  async getFirstAsync<T>(sql: string, params: any[] = []): Promise<T | null> {
    const stmt = this.db.prepare(sql);
    const row = stmt.get(...params);
    return (row as T) ?? null;
  }

  async getAllAsync<T>(sql: string, params: any[] = []): Promise<T[]> {
    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...params);
    return rows as T[];
  }

  async withExclusiveTransactionAsync<T>(action: (txn: IDatabase) => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.mutex = this.mutex.then(async () => {
        this.db.exec('BEGIN EXCLUSIVE');
        try {
          const result = await action(this);
          this.db.exec('COMMIT');
          resolve(result);
        } catch (err) {
          try {
            this.db.exec('ROLLBACK');
          } catch {
            // ignore if already rolled back
          }
          reject(err);
        }
      }).catch((err) => {
        reject(err);
      });
    });
  }
}

export async function createNodeTestDatabase(inMemory = true, dbPath?: string): Promise<IDatabase> {
  const db = new Database(inMemory ? ':memory:' : (dbPath || ':memory:'));
  db.pragma('foreign_keys = ON');
  const adapter = new NodeDatabaseAdapter(db);
  await migrateDatabase(adapter);
  return adapter;
}