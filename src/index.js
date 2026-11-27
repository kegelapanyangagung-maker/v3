function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

async function parseBody(request) {
  const type = request.headers.get("content-type") || "";
  if (type.includes("application/json")) return await request.json();
  const text = await request.text();
  try { return JSON.parse(text); } catch { return { raw: text }; }
}

function authOk(request, env) {
  if (!env.WEBHOOK_SECRET) return true; // set secret in production
  const supplied =
    request.headers.get("x-webhook-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return supplied === env.WEBHOOK_SECRET;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: env.APP_NAME || "WannerPay", time: new Date().toISOString() });
    }

    if (url.pathname === "/webhook" && request.method === "POST") {
      if (!authOk(request, env)) return json({ success: false, message: "Unauthorized" }, 401);

      const body = await parseBody(request);
      const orderId = String(body.order_id || body.orderId || body.invoice_id || "");
      const amount = Number(body.amount || body.total || 0);
      const status = String(body.status || body.payment_status || "PAID").toUpperCase();
      const method = String(body.payment_method || body.method || "");

      if (!orderId) return json({ success: false, message: "order_id is required" }, 400);

      await env.DB.prepare(`
        INSERT INTO transactions(order_id, amount, status, payment_method, payload)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(order_id) DO UPDATE SET
          amount=excluded.amount,
          status=excluded.status,
          payment_method=excluded.payment_method,
          payload=excluded.payload,
          updated_at=CURRENT_TIMESTAMP
      `).bind(orderId, amount, status, method, JSON.stringify(body)).run();

      return json({ success: true, received: true, order_id: orderId, status });
    }

    if (url.pathname === "/api/payment" && request.method === "POST") {
      if (!authOk(request, env)) return json({ success: false, message: "Unauthorized" }, 401);

      const body = await parseBody(request);
      const orderId = String(body.order_id || `WP-${Date.now()}`);
      const amount = Number(body.amount || 0);
      if (!amount || amount < 1) return json({ success: false, message: "amount must be greater than 0" }, 400);

      await env.DB.prepare(`
        INSERT INTO transactions(order_id, amount, status, payment_method, payload)
        VALUES (?, ?, 'PENDING', ?, ?)
      `).bind(orderId, amount, String(body.payment_method || ""), JSON.stringify(body)).run();

      return json({ success: true, order_id: orderId, amount, status: "PENDING" }, 201);
    }

    const statusMatch = url.pathname.match(/^\/api\/status\/([^/]+)$/);
    if (statusMatch && request.method === "GET") {
      const orderId = decodeURIComponent(statusMatch[1]);
      const row = await env.DB.prepare(
        "SELECT * FROM transactions WHERE order_id = ?"
      ).bind(orderId).first();

      if (!row) return json({ success: false, message: "Transaction not found" }, 404);
      return json({ success: true, transaction: row });
    }

    if (url.pathname === "/api/transactions" && request.method === "GET") {
      const limit = Math.min(Number(url.searchParams.get("limit") || 50), 100);
      const { results } = await env.DB.prepare(
        "SELECT * FROM transactions ORDER BY id DESC LIMIT ?"
      ).bind(limit).all();
      return json({ success: true, transactions: results });
    }

    if (url.pathname === "/" && request.method === "GET") {
      return env.ASSETS.fetch(request);
    }

    return json({ success: false, message: "Not found" }, 404);
  }
};
