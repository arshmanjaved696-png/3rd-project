# Hassan Group website

The existing animated landing page stays at the top of the site. The service catalogue, custom pricing, inquiry form, gallery, service detail pages and administrator dashboard are served beneath it.

## Run locally

Requires Node.js 22.13 or newer. The app uses Node's built-in SQLite support and has no package dependencies. This workspace is configured; double-click `Start Website.cmd`, or run `npm.cmd start` in a terminal and leave it open while using the site.

For a fresh setup, copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell), set a unique administrator username and password (the app requires at least six characters; use 14 or more for security), and generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`.

Visit `http://localhost:3000` for the public site and `http://localhost:3000/admin` for the dashboard.

The database is created at `data/hassan-group.sqlite`. Uploaded JPG, PNG and WebP images are stored under `uploads/` and are limited to 4 MB. Do not commit `.env`, the database, or customer inquiries.

## Admin and deployment setup

The dashboard requires server credentials; it is not protected by hiding its URL. Admin API access uses a server-side session, an HttpOnly/SameSite cookie, CSRF tokens, login rate limits and server-side authorization. The password is checked with scrypt. Inquiry and service changes are validated on the server and stored in SQLite.

Before deployment, configure `ADMIN_USERNAME`, `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`), `SESSION_SECRET`, `PUBLIC_URL`, `HOST=0.0.0.0`, and `NODE_ENV=production` as hosting environment secrets. Put the app behind HTTPS, set up persistent storage and backups for `data/` and `uploads/`, and configure the host's trusted proxy headers. Production cookies are marked Secure when the request uses HTTPS. The hosting provider must enforce HTTPS and protect the server and backups. `robots.txt` and `sitemap.xml` use `PUBLIC_URL`; set it to the final canonical HTTPS domain.

Service prices initially show "Contact for Price" and can be set separately in the dashboard. Add the company phone, WhatsApp number, email and service area under Website contact. Seeded service photographs load from Unsplash; uploaded photos can replace them in the dashboard. Service categories can be created from the category field when adding or editing a service.

## Wedding packages and payments

The Wedding packages section is below the existing services catalogue. Silver, Gold and Platinum start without prices. Edit the package names, descriptions, inclusions, images, prices, discounts and visibility in Admin â†’ Wedding packages. Add extras there too. Package inquiries and selected extras are saved in the existing inquiry list, and their initial estimate is recalculated by the server from database prices.

For an inquiry, use â€œApprove + request advanceâ€, confirm the actual booking price, then choose a fixed deposit or percentage. The dashboard creates a private payment link for the customer. A customer may submit a bank transfer reference only when Hassan has added bank details and enabled that method. It remains pending until an administrator checks the bank statement and verifies it. Successful manual verifications produce a downloadable PDF receipt. Payment totals and administrative actions are recorded in SQLite, and the CSV report is available under Admin â†’ Payments.

JazzCash, Easypaisa, card payments and automated email/WhatsApp notifications are not connected or enabled. To activate a gateway, Hassan must first obtain a merchant account and the provider's production credentials, integration instructions and server verification/webhook requirements, then have the matching provider adapter implemented and configured. Keep provider secrets in deployment environment secrets, never in the browser or website settings. The current bank transfer option is a manual reference-and-verification workflow, not an automatic payment gateway. Payment links are shared manually from the admin approval prompt.

The current local admin password is stored in the ignored `.env` file; change it there before sharing access. A longer password is strongly recommended before exposing the dashboard on a network or deploying it.

## Start a Project

The multipage project request flow is available from the Start a Project buttons or at `/start-project`. It saves the customer's in-progress text fields in that browser, submits the finished request into the existing inquiry records, and assigns a `PRJ-` request ID. Project details and status are in Admin → Inquiries. Inspiration photos are stored privately under `data/` and served only to authenticated administrators. Configure the company WhatsApp number in Website contact to show the post-submit WhatsApp shortcut.

## Security and operational limits

This small single-instance app uses in-memory sessions and per-process rate limits. Restarting the server signs out admins and resets rate-limit counters. For multiple server instances, use a shared session store and rate limiter. Enable and test HTTPS, backups, monitoring, and database file permissions in the hosting environment. Do not treat this configuration as a claim that the site is unhackable.

