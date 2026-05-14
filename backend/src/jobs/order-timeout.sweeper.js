// V2 重构 M1 Round 3：订单支付超时扫档
// 来源：原 server.js 3353-3357
// 行为：每 15s（默认）触发一次 runOrderTimeoutSweep；同步、无错误处理
// runFn 由调用方注入（M3 重构 order 域时再把 runOrderTimeoutSweep 迁到 services/order/）

export function startOrderTimeoutSweeper({ runFn, intervalMs = 15 * 1000 }) {
  return setInterval(runFn, intervalMs);
}
