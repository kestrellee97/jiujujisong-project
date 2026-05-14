// V2 重构 M1 Round 3：WebSocket 服务抽离
// 来源：原 server.js 1173-1252（safeWsSend / wsClients / attachRealtimeServer）
// 设计：
//   - wsClients / safeWsSend 私有，外部只通过 broadcastToOrderSubscribers 路由消息
//   - 不依赖业务模块（toOrderResponse 等留 server.js 由调用方包装好后传 message）

import { WebSocketServer } from "ws";

const wsClients = new Set();

function safeWsSend(socket, payload) {
  if (socket.readyState !== 1) {
    return;
  }
  socket.send(JSON.stringify(payload));
}

export function attachRealtimeServer(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (socket) => {
    const client = {
      socket,
      orderIds: new Set()
    };
    wsClients.add(client);
    safeWsSend(socket, { type: "connected", ts: Date.now() });

    socket.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw || ""));
        if (msg?.action === "subscribe_order" && msg.orderId) {
          client.orderIds.add(String(msg.orderId));
          safeWsSend(socket, {
            type: "subscribed",
            orderId: String(msg.orderId),
            ts: Date.now()
          });
          return;
        }
        if (msg?.action === "unsubscribe_order" && msg.orderId) {
          client.orderIds.delete(String(msg.orderId));
          safeWsSend(socket, {
            type: "unsubscribed",
            orderId: String(msg.orderId),
            ts: Date.now()
          });
          return;
        }
        if (msg?.action === "subscribe_all") {
          client.orderIds.clear();
          safeWsSend(socket, { type: "subscribed_all", ts: Date.now() });
          return;
        }
        if (msg?.action === "ping") {
          safeWsSend(socket, { type: "pong", ts: Date.now() });
        }
      } catch (_err) {
        safeWsSend(socket, { type: "error", message: "invalid_message" });
      }
    });

    socket.on("close", () => {
      wsClients.delete(client);
    });
    socket.on("error", () => {
      wsClients.delete(client);
    });
  });
}

// 按 orderId 路由消息：订阅了此 orderId 的客户端、以及订阅 all（orderIds 为空）的客户端都会收到
export function broadcastToOrderSubscribers(orderId, message) {
  if (!orderId) {
    return;
  }
  for (const client of wsClients) {
    if (client.orderIds.size > 0 && !client.orderIds.has(orderId)) {
      continue;
    }
    safeWsSend(client.socket, message);
  }
}
