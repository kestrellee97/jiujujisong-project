// V2 重构 M2 Round B 修：DB_PATH 与 storage 元数据集中
// 来源：原 repositories/state-store.js 内部 DB_PATH + getStateStoreMeta export
// 改动原因：routes 层不可直接 import repositories（ESLint 跨层规则），
//          health 路由需要 dbPath 元数据，将这部分非 IO 元信息抽至 utils 层。

import { join } from "node:path";

const DB_PATH = process.env.MALL_DB_PATH || join(process.cwd(), "data", "mall.db");

export function getDbPath() {
  return DB_PATH;
}

export function getStateStoreMeta() {
  return { dbPath: DB_PATH };
}
