// V2 重构 M1 Round 2：启动初始化编排
// 顺序：state-store 建立 db 连接（副作用）→ applySchema → applySeeds
// 注：state-store 在 module load 时就 new DatabaseSync，所以这里直接 import 触发；
//     applySchema 与 applySeeds 显式调用，时间点可控。

import { getStateDb } from "../repositories/state-store.js";
import { applySchema } from "./schema.js";
import { applySeeds } from "./seeds.js";

const db = getStateDb();
applySchema(db);
applySeeds(db);
