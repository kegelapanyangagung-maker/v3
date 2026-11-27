# WannerPay Cloudflare Worker

Webhook/API backend tanpa VPS menggunakan Cloudflare Workers + D1.

## Endpoint
- `GET /health`
- `POST /webhook`
- `POST /api/payment`
- `GET /api/status/:order_id`
- `GET /api/transactions`
- `GET /` dashboard

## Deploy
1. Install Node.js dan Wrangler.
2. Login:
   `npx wrangler login`
3. Buat database D1:
   `npx wrangler d1 create wannerpay-db`
4. Salin `database_id` hasil perintah tersebut ke `wrangler.toml`.
5. Jalankan migrasi:
   `npx wrangler d1 migrations apply wannerpay-db --remote`
6. Atur secret:
   `npx wrangler secret put WEBHOOK_SECRET`
7. Deploy:
   `npx wrangler deploy`

Untuk GitHub Actions, tambahkan repository secrets `CLOUDFLARE_API_TOKEN` dan `CLOUDFLARE_ACCOUNT_ID`.
