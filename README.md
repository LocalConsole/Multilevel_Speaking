# Multilevel Speaking relay

Tiny Node relay for Render. Some internet providers cut browser connections to `*.workers.dev`,
so the Telegram Mini App opens from `onrender.com` and every request is passed, unchanged, to the
Cloudflare Worker that does the real work. No dependencies, no secrets.

Render: New → Blueprint (uses `render.yaml`) or Web Service with start command `node server.js`.
