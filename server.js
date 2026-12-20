// Multilevel Speaking — relay on Render.
// Some providers in Uzbekistan cut browser connections to *.workers.dev, so the Mini App is opened from
// onrender.com and every request is passed through, unchanged, to the Cloudflare Worker.
// No dependencies: Node 18+ (global fetch). Env: WORKER_URL (default below), PORT (Render sets it).
import http from "node:http";
import { Readable, pipeline } from "node:stream";
import { createGzip } from "node:zlib";

const WORKER = (process.env.WORKER_URL || "https://multilevel.multilevel-bot.workers.dev").replace(/\/$/, "");
const PORT = process.env.PORT || 10000;
const HOP = new Set(["connection", "keep-alive", "transfer-encoding", "upgrade", "host", "content-length", "accept-encoding"]);

http.createServer(async (req, res) => {
  if (req.url === "/healthz") { res.writeHead(200, { "Content-Type": "text/plain" }); return res.end("ok"); }
  if (req.url === "/" || req.url === "") { res.writeHead(302, { Location: "/app/" }); return res.end(); }
  try {
    const headers = {};
    for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) headers[k] = v;
    headers["x-forwarded-for"] = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "";
    const hasBody = !["GET", "HEAD"].includes(req.method);
    const r = await fetch(WORKER + req.url, {
      method: req.method, headers, redirect: "manual",
      body: hasBody ? Readable.toWeb(req) : undefined, duplex: hasBody ? "half" : undefined,
      signal: AbortSignal.timeout(90000),
    });
    const out = {};
    r.headers.forEach((v, k) => { if (!HOP.has(k) && k !== "content-encoding") out[k] = v; });
    if (out.location) out.location = out.location.replace(WORKER, "");
    // fetch already unpacked the worker answer, so without this phones download ~3 MB of app code uncompressed
    const zip = r.status === 200 && r.body && req.method === "GET" && /\bgzip\b/.test(req.headers["accept-encoding"] || "")
      && /^(text\/|application\/(javascript|json)|image\/svg)/.test(out["content-type"] || "");
    if (zip) { out["content-encoding"] = "gzip"; out.vary = "Accept-Encoding"; delete out.etag; }
    // files with a content hash in the name never change: the phone keeps them between visits
    if (r.status === 200 && /^\/m\/(_expo\/static|assets)\//.test(req.url) && !/html/.test(out["content-type"] || "")) out["cache-control"] = "public, max-age=31536000, immutable";
    res.writeHead(r.status, out);
    if (!r.body || req.method === "HEAD") return res.end();
    const body = Readable.fromWeb(r.body);
    const done = (e) => e && console.error(req.method, req.url, e.message);
    if (zip) pipeline(body, createGzip(), res, done); else pipeline(body, res, done);
  } catch (e) {
    console.error(req.method, req.url, e?.message);
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "relay", detail: String(e?.message || e).slice(0, 200) }));
  }
}).listen(PORT, () => console.log("relay on", PORT, "→", WORKER));
