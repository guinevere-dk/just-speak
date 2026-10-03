/** Dedicated commerce DB only; never an app/beta schema migration. */
export const COMMERCE_APPLICATION_ID = 0x56435259;
export const COMMERCE_SCHEMA_VERSION = 1;
const integer = (column: string, minimum = 0) => `CHECK(typeof(${column})='integer' AND ${column} BETWEEN ${minimum} AND 9007199254740991)`;
export const COMMERCE_TABLE_SQL: Record<string, string> = {
  commerce_accounts: `CREATE TABLE commerce_accounts (
    account_id TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL DEFAULT 0 ${integer('revision')})`,
  commerce_purchases: `CREATE TABLE commerce_purchases (
    purchase_ref TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES commerce_accounts(account_id),
    package_name TEXT NOT NULL, product_id TEXT NOT NULL, state TEXT NOT NULL
      CHECK(state IN('pending','active','canceled','grace','hold','paused','expired','revoked','unknown')),
    expires_at INTEGER NOT NULL ${integer('expires_at')}, verified_at INTEGER NOT NULL ${integer('verified_at')},
    revision INTEGER NOT NULL ${integer('revision')}, verified INTEGER NOT NULL CHECK(verified IN(0,1)),
    bound INTEGER NOT NULL CHECK(bound IN(0,1)),
    UNIQUE(purchase_ref,account_id))`,
  commerce_allocations: `CREATE TABLE commerce_allocations (
    allocation_id TEXT PRIMARY KEY NOT NULL, account_id TEXT NOT NULL REFERENCES commerce_accounts(account_id),
    purchase_ref TEXT NOT NULL, period_id TEXT NOT NULL, source_grant TEXT NOT NULL UNIQUE,
    total INTEGER NOT NULL ${integer('total',1)}, available INTEGER NOT NULL ${integer('available')},
    starts_at INTEGER NOT NULL ${integer('starts_at')}, expires_at INTEGER NOT NULL ${integer('expires_at')},
    CHECK(available<=total AND expires_at>starts_at), UNIQUE(account_id,period_id), UNIQUE(allocation_id,account_id),
    FOREIGN KEY(purchase_ref,account_id) REFERENCES commerce_purchases(purchase_ref,account_id))`,
  commerce_jobs: `CREATE TABLE commerce_jobs (
    account_id TEXT NOT NULL, job_id TEXT NOT NULL, allocation_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    credits INTEGER NOT NULL ${integer('credits',1)}, status TEXT NOT NULL CHECK(status IN('reserved','committed','released','refunded')),
    PRIMARY KEY(account_id,job_id), FOREIGN KEY(allocation_id,account_id) REFERENCES commerce_allocations(allocation_id,account_id))`,
  commerce_credit_events: `CREATE TABLE commerce_credit_events (
    account_id TEXT NOT NULL, job_id TEXT NOT NULL, transition TEXT NOT NULL CHECK(transition IN('reserved','committed','released','refunded')),
    occurred_at INTEGER NOT NULL ${integer('occurred_at')}, PRIMARY KEY(account_id,job_id,transition),
    FOREIGN KEY(account_id,job_id) REFERENCES commerce_jobs(account_id,job_id))`,
};
