import { DurableObject } from "cloudflare:workers";

// What the line carries: Dev's Online/Offline switch, as one small JSON message.
const message = (online: boolean) => JSON.stringify({ online });

/**
 * The live line E-Laag holds open while Home or the Report screen is on show. One of these
 * (named "dev") keeps every open line, tells each one the switch's state as soon as it opens,
 * and passes on each flip the owner makes. Lines use WebSocket hibernation, so a quiet line
 * costs nothing, and the phones' 30-second "ping" is answered "pong" without waking it up.
 */
export class PresenceLine extends DurableObject {
  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  // Opens one line. The Worker passes the current state along, read from the database.
  async fetch(req: Request): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.send(message(req.headers.get("X-Dev-Online") === "1"));
    return new Response(null, { status: 101, webSocket: client });
  }

  // Tells every open line about a flip. A line that's already gone is simply skipped.
  async broadcast(online: boolean): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(message(online));
      } catch {
        // Closed while we were sending; nothing to do.
      }
    }
  }

  // Phones only ever send "ping", which the auto-response answers without waking us. Anything
  // else isn't E-Laag, so the line is closed rather than letting it keep waking the object.
  async webSocketMessage(ws: WebSocket): Promise<void> {
    try {
      ws.close(1008, "unexpected message");
    } catch {
      // Already closed.
    }
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code);
    } catch {
      // Already closed.
    }
  }
}
