import type Database from 'better-sqlite3';
/** Consolidates committed SQLite pages and truncates the old WAL. A reader
 * is never cancelled: busy storage remains pending and is retried later. This
 * cannot erase prior hosted backups, filesystem snapshots or external exports. */
export function checkpointPrivateStore(db:Database.Database,code='ACCOUNT_DELETION_STORAGE_PENDING'){
 if(db.inTransaction)throw Error(code);
 const result=db.pragma('wal_checkpoint(TRUNCATE)') as {busy:number}[];
 if(result.length!==1||result[0].busy!==0)throw Error(code);
}
