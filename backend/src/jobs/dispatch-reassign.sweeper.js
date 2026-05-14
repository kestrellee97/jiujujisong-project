// V2 重构 M1 Round 3：调度超时自动改派扫档
// 来源：原 server.js 3359-3368
// 行为：按 DISPATCH_AUTO_REASSIGN_INTERVAL_SECONDS（默认 60s）触发；同步、无错误处理

export function startDispatchReassignSweeper({ runFn, intervalMs }) {
  return setInterval(runFn, intervalMs);
}
