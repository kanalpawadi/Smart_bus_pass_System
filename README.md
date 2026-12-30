# Smart College Bus Pass System

Students apply for a bus pass, their department approves it, they pay online, and conductors check the pass by QR code.

| Role | Can do |
| --- | --- |
| Student | Apply, pay, show or download the pass, renew in its last 15 days |
| Faculty | Review applications and revoke passes for their own department, scan passes |
| Conductor | Scan a QR code or type the short code |
| Administrator | Everything above for all departments, plus users, routes, buses, fees, payments, reports, audit log |

## Try it on this computer

Needs Node 22.18 or later. No accounts, Docker or keys.

```
npm install
npm run demo
```

Open http://localhost:5173. The accounts are `student@demo.test`, `student2@demo.test`, `faculty@demo.test`,
`conductor@demo.test` and `admin@demo.test`; their password is in `apps/local-backend/src/demo-users.ts`.
Payments are simulated. Data is kept in `.local-db`; `npm run demo:reset` starts over.

The demo runs the real migrations in an in-process Postgres, behind a small stand-in for the Supabase API
(`apps/local-backend`). It is for development only.

## Go live

1. Create a Supabase project, then link it and create the tables:
   ```
   npx supabase login
   npx supabase link --project-ref YOUR_REF
   npx supabase db push --include-seed
   ```
   The seed adds sample departments, routes and fees. Leave out `--include-seed` to start empty.
2. Payments start as a **dummy checkout**: it looks like a payment window, issues the pass, and moves no money. To take
   real payments instead, see "Switch on Razorpay" below.
3. In Supabase under Authentication > URL Configuration, set the site URL and add `https://your-site/reset-password`
   as a redirect URL.
4. Copy `.env.example` to `.env`, fill it in, and run `npm run build`. Host `apps/web/dist` on any static host over
   https (phones only allow the camera there), with unknown paths served by `index.html`.
5. Register in the app, then make yourself the first administrator in the Supabase SQL editor:
   ```sql
   update public.profiles set role = 'super_admin' where email = 'you@college.edu';
   ```
   After that, assign staff roles and departments on the Users page.

Expiry and in-app reminders run daily through `pg_cron`. If your project does not have it, call the
`notifications-send-expiry` function once a day with the header `x-cron-secret`.

### Switch on Razorpay

1. Copy `supabase/functions/.env.example` to `supabase/functions/.env`, fill in your Razorpay keys, then:
   ```
   npx supabase secrets set --env-file supabase/functions/.env
   npx supabase functions deploy
   ```
2. In Razorpay, turn on automatic capture, and add a webhook to
   `https://YOUR_REF.supabase.co/functions/v1/payment-webhook` with the same webhook secret and the events
   `payment.captured`, `payment.failed` and `refund.processed`.
3. Close the free route, or students could still get a pass without paying. In the SQL editor:
   ```sql
   revoke execute on function public.pay_demo(uuid) from authenticated;
   ```
4. Set `VITE_PAYMENTS=razorpay` in `.env`, then build and publish the web app again.

## Development

| Command | Does |
| --- | --- |
| `npm run dev` | Web app against the Supabase project in `.env` |
| `npm test` | Unit tests, and database, security and payment tests |
| `npm run test:e2e` | The whole journey in a browser. Stop the demo first. Set `VITE_PAYMENTS=razorpay` to test that path |
| `npm run typecheck`, `npm run lint` | Static checks |

The rules live in the database (`supabase/migrations`): clients can read what their role allows, and every step of
the pass workflow is a function that checks the caller. Payment code shared by the edge functions and the tests is in
`supabase/functions/_shared`.
