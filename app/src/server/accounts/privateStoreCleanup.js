"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkpointPrivateStore = checkpointPrivateStore;
/** Consolidates committed SQLite pages and truncates the old WAL. A reader
 * is never cancelled: busy storage remains pending and is retried later. This
 * cannot erase prior hosted backups, filesystem snapshots or external exports. */
function checkpointPrivateStore(db, code = 'ACCOUNT_DELETION_STORAGE_PENDING') {
    if (db.inTransaction)
        throw Error(code);
    const result = db.pragma('wal_checkpoint(TRUNCATE)');
    if (result.length !== 1 || result[0].busy !== 0)
        throw Error(code);
}
