import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { CHANNELS, isChannelId, OPENAI_API_KEY, PORT } from "./config.ts";
import { ChannelPipeline } from "./channel.ts";
import { Hub } from "./hub.ts";

const PUBLIC_DIR = fileURLToPath(new URL("../public", import.meta.url));

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const ROUTES: Record<string, string> = {
  "/": "panel.html",
  "/panel": "panel.html",
  "/overlay": "overlay.html",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const file = ROUTES[url.pathname] ?? normalize(url.pathname).replace(/^([/\\]|\.\.)+/, "");
  try {
    const path = join(PUBLIC_DIR, file);
    const body = await readFile(path);
    res.writeHead(200, {
      "Content-Type": MIME[extname(path)] ?? "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
  }
});

const hub = new Hub();
const wss = new WebSocketServer({ noServer: true });
const pipelines = new Map<string, ChannelPipeline>();

server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname === "/ws/captions") {
    wss.handleUpgrade(req, socket, head, (ws) => hub.add(ws));
    return;
  }

  if (url.pathname === "/ws/audio") {
    const channel = url.searchParams.get("channel");
    if (!isChannelId(channel)) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      // One audio stream per channel — a new connection replaces the old one.
      pipelines.get(channel)?.close();
      const pipeline = new ChannelPipeline(CHANNELS[channel], hub, ws);
      pipelines.set(channel, pipeline);
      ws.on("close", () => {
        if (pipelines.get(channel) === pipeline) pipelines.delete(channel);
      });
    });
    return;
  }

  socket.destroy();
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`✖ Port ${PORT} is already in use — is live-translator already running?`);
  } else {
    console.error(`✖ Server error: ${err.message}`);
  }
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`live-translator on http://localhost:${PORT}`);
  console.log(`  control panel  http://localhost:${PORT}/`);
  console.log(`  OBS overlay    http://localhost:${PORT}/overlay`);
  console.log(`  overlay demo   http://localhost:${PORT}/overlay?demo=1`);
  if (!OPENAI_API_KEY) {
    console.warn("⚠ OPENAI_API_KEY is not set — transcription will fail. Copy .env.example to .env.");
  }
});
