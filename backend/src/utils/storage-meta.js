import { join } from "node:path";

const DB_PATH = process.env.MALL_DB_PATH || join(process.cwd(), "data", "mall.db");

export function getDbPath() {
  return DB_PATH;
}

export function getStateStoreMeta() {
  return { dbPath: DB_PATH };
}
