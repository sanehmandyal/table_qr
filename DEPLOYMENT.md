# TableTap — Setup, Environment Variables & Go-Live Checklist

## 1. Environment Variables (`.env.local` & Vercel)

Copy `.env.example` to `.env.local` and fill in:

- `NEXT_PUBLIC_APP_NAME`: Your brand name (e.g. `TableTap`)
- `NEXT_PUBLIC_APP_URL`: Your production URL (e.g. `https://app.yourdomain.com`)
- `NEXT_PUBLIC_SUPABASE_URL`: From Supabase Project Settings → API
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: From Supabase Project Settings → API
- `SUPABASE_SERVICE_ROLE_KEY`: Server-only secret from Supabase Project Settings → API (**never** expose to browser)
- `APP_ENCRYPTION_KEY`: 64-character hex string used to encrypt each hotel's Razorpay secrets. Generate with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- `NEXT_PUBLIC_RAZORPAY_PLATFORM_KEY_ID` & `RAZORPAY_PLATFORM_KEY_SECRET`: Your platform's Razorpay keys (used **only** for Hotel → Platform subscription payments).
- `RAZORPAY_PLATFORM_WEBHOOK_SECRET`: Webhook secret configured in your platform Razorpay dashboard.

---

## 2. Supabase Setup

1. Create a new Supabase project.
2. In **SQL Editor**, run the two migration files in order:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
3. In **Storage**, create a public bucket named `menu-images` (for dish photos).
4. In **Authentication → Providers**, enable Email/Password and **MFA (TOTP)** (required for Super Admin 2FA).
5. Create your first **Super Admin** user in Supabase Auth, then insert their row into `hotel_staff`:
   ```sql
   INSERT INTO hotel_staff (user_id, hotel_id, role, full_name, email)
   VALUES ('<YOUR_AUTH_USER_UUID>', NULL, 'super_admin', 'Platform Owner', 'you@yourdomain.com');
   ```
6. Enable **Daily Backups** in Supabase Project Settings → Database → Backups.

---

## 3. Razorpay Webhooks

- **Platform Subscriptions Webhook URL:** `https://yourdomain.com/api/webhooks/razorpay/platform` (event: `payment.captured`)
- **Per-Hotel Food Payments Webhook URL:** `https://yourdomain.com/api/webhooks/razorpay/hotel/<HOTEL_ID>` (event: `payment.captured`)

---

## 4. Simple Go-Live Checklist

- [ ] `APP_ENCRYPTION_KEY` generated and stored securely in Vercel Environment Variables (never committed to git).
- [ ] Both Supabase SQL migrations (`0001` & `0002`) applied and RLS verified on all 18 tables.
- [ ] Super Admin user created and 2FA TOTP verified at `/admin/mfa`.
- [ ] Supabase daily database backups enabled.
- [ ] Razorpay live keys & webhook secrets configured for platform subscriptions.
- [ ] Legal pages (`/privacy`, `/terms`, `/refund-policy`) reviewed by your legal advisor.
- [ ] Run `npm test` and `npm run build` with zero errors.
