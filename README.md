# VITverse

An independent student community for VIT Bhopal. This starter uses a static website, Supabase Auth and Postgres, and Vercel hosting.

## What you need to create accounts

### GitHub

- Your existing personal GitHub account.
- A private repository named `vitverse` (recommended while building).
- A verified email and access to any sign-in verification GitHub requests.

### Supabase

- An account using an email you can access and its verification code/link.
- A Supabase organization (the default personal organization is fine).
- A project name, such as `VITverse`.
- A strong database password. Save it in your password manager; do not put it in this website or GitHub.
- A project region. Choose the closest available region to the students, preferably India if listed.
- After creation, the project URL and **publishable/anon public key** from the project API settings. These two values are intended for a browser app. Never copy the `service_role` or secret key into this project.

### Vercel

- An account using your email or GitHub. Email sign-in uses a one-time code; Vercel may request phone verification.
- Permission to connect your `vitverse` repository.
- No payment information should be needed for the initial Hobby deployment, subject to Vercel's current plan rules.

## Setup sequence

1. Create the Supabase project and keep its database password private.
2. In Supabase, open **SQL Editor**, paste all of `supabase-schema.sql`, and run it once.
3. In Supabase **Authentication → URL Configuration**, set the Site URL to your eventual Vercel production URL. Add the local test URL and any Vercel preview URL you use to the redirect allowlist. Keep email confirmation enabled.
4. Copy the Supabase project URL and publishable/anon public key into `config.js`.
5. Create a private GitHub repository called `vitverse`, then upload the contents of this folder to the repository root.
6. In Vercel, import that GitHub repository. Select **Other** / static site if asked; set the output directory to `.` and leave the build command empty. Deploy.
7. Copy the Vercel production URL back into Supabase's Site URL and redirect allowlist, save settings, and redeploy if needed.
8. Test signup using a real `@vitbhopal.ac.in` mailbox, confirm the email, sign in, create a test post, comment, vote, and report. Delete test content before inviting more students.

## Important launch notes

- The allowlist proves control of a mailbox ending in `@vitbhopal.ac.in`; it does not independently prove current student enrollment.
- This is an independent, unofficial project. Do not use VIT branding or imply university endorsement without permission.
- The first version includes post reporting but not a full moderator dashboard. Review reports in Supabase and do not invite a broad audience until moderation coverage and a privacy/community-rules page are in place.
- The Supabase publishable/anon key is visible to visitors by design. Row-level security is what limits access. Never put a Supabase secret or service-role key in `config.js`.
