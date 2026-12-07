# Switching on accounts, saved designs and the gallery

The app works without this: designs save in the visitor's browser. Once these
steps are done, people can sign in (emailed link or Google), save designs to
their account, and send designs to the community gallery, which an admin
approves on `/admin`.

## 1. Create the Supabase project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and create a
   new project (e.g. "house-designer"). Pick a region near Guyana, such as
   East US.
2. Open **SQL Editor → New query**, paste all of
   [`supabase/setup.sql`](../supabase/setup.sql), and press **Run**. It creates
   the tables, row level security and permissions. It is safe to run again.

## 2. Set the sign-in addresses

**Authentication → URL Configuration**:

- **Site URL**: `https://design.guyanaframe.com`
- **Redirect URLs**: add
  - `https://design.guyanaframe.com/**`
  - `http://localhost:5173/**` (for local development)

Without these, the emailed links and Google sign-in won't return to the app.

## 3. Email sign-in links

Email sign-in is on by default. Supabase's built-in email sender only allows a
few emails an hour, which is fine for testing. Before launch, connect a real
sender under **Authentication → Emails → SMTP Settings** (e.g. Resend,
Postmark or Amazon SES).

## 4. Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/), create a
   project, then go to **APIs & Services → OAuth consent screen**. Set it to
   External, with app name "House Designer" and your support email.
2. Go to **Credentials → Create credentials → OAuth client ID → Web
   application**.
   - **Authorized JavaScript origins**: `https://design.guyanaframe.com`
   - **Authorized redirect URIs**: the callback URL shown in Supabase under
     **Authentication → Sign In / Providers → Google**. It looks like
     `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`.
3. Copy the Client ID and Client Secret into Supabase (**Authentication → Sign
   In / Providers → Google**), turn Google on, and save.

## 5. Connect the app (Vercel)

In Supabase, find two values under **Project Settings → API Keys** (and the
project URL under **Data API**):

- **Project URL**: `https://YOUR-PROJECT-REF.supabase.co`
- **Publishable key**: `sb_publishable_...`, or the legacy `anon` key.
  **Never** use the secret or `service_role` key, because this value is sent
  to every visitor's browser.

In Vercel, open **guyana-design-tool → Settings → Environment Variables** and
add:

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | the project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | the publishable key |

Then **Deployments → ⋯ → Redeploy**. Vite builds these values into the app,
so a redeploy is needed. A **Sign in** button now appears in the top bar.

For local development, copy `.env.example` to `.env.local` and fill in the
same two values.

## 6. Make yourself an admin

Sign in to the app once. Then in **SQL Editor**, run this with your own email:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'you@example.com'
on conflict do nothing;
```

Reload the app. The account menu now shows **Admin**, and `/admin` shows the
**Gallery review** queue, where you approve or reject submissions. A rejection
reason is shown to the person who sent the design.

## How access is protected

The browser talks to Supabase directly, so the database enforces the rules
with row level security. This was tested against Postgres:

- **Saved designs (`designs`)**: only the owner can see, change or delete them.
  Visitors who aren't signed in get no access.
- **Gallery (`gallery_items`)**:
  - Anyone can see approved designs.
  - Signed-in users can submit, but only as *pending*, with at most 5 waiting
    at once.
  - Owners can see and delete their own submissions.
  - Only admins can approve, reject or see others' pending submissions. Even
    an admin can change only the status and the review note.
- **Admins (`admins`)**: can't be changed from the app. Add admins only in the
  SQL Editor.
- Email addresses are never stored in the gallery. The name shown is whatever
  the person typed.
