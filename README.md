# Island Ledger — Hawaii trip expense tracker

A responsive, dependency-free expense tracker designed for GitHub Pages and Supabase. Works locally before setup; cloud mode supports a single owner and read-only friend links. All totals are stored as integer USD cents. No actual expenses belong in the repository.

## 1. Publish on GitHub Pages

1. Sign in to GitHub, create a **public** repository named `Hawaii-trip-` under your account (`davydoung`).
2. Upload the contents of this folder (not the parent ZIP): `index.html`, `styles.css`, `app.js`, `config.js`, `schema.sql`, `README.md` and `.nojekyll`. Commit to `main`. No build step is required.
3. Open the repository's **Settings → Pages**. Choose **Deploy from a branch**, select `main`, then `/(root)`, and save.
4. GitHub will announce the site URL after deployment. Expected URL: `https://davydoung.github.io/Hawaii-trip-/`.

GitHub Pages documentation: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## 2. Enable live sharing

1. Sign in to https://supabase.com/dashboard and create a new project (Free plan is sufficient for a small trip; check the provider's current limits).
2. Open the SQL Editor in that project, start a new query, paste the complete contents of `schema.sql` and run it. This creates an isolated private table and three capability-protected RPC functions. Do not run this in an unrelated production project.
3. In your project's Connect/API settings find the project URL (`https://PROJECT.supabase.co`) and **publishable API key** (or legacy `anon` key). Never use the secret or `service_role` key.
4. Open the published GitHub Pages site. Click **Share trip**, enter the URL and the public key, then **Enable live sharing**. Existing local expenses are copied into the new cloud trip. The UI generates two separate private links.
5. Copy the *Friends' live link* and send it to friends. They can view updated totals and transactions without signing in. The page checks for updates every 5 seconds while visible; this is near-real-time polling, not a push subscription.
6. Save your *private owner link* in a secure location; open it on any device to add/edit/delete. Never send that link to friends. The browser remembers owner access on that device. Keep a copy in case browser data is cleared.

Optional: put the URL and public key in `config.js` before publishing to prefill the sharing form. The public key is not privileged. No owner or viewer token should ever be committed to GitHub. The generated friend link includes the public connection details and the read capability in its URL fragment.

## Usage

- Set the trip name, date range, and budget in Trip details.
- Record costs in dollars with a category, description, date, payer and optional notes.
- Filter/search/sort expenses; export the full ledger as CSV.
- Daily average uses the number of dates on which expenses were recorded, not calendar days since arrival.
- Before cloud setup, data persists only in the browser's local storage. Cloud mode requires internet for confirmed writes. Unconfirmed writes are not silently queued; retry when connected. Verify the ledger before retrying an interrupted add.
- Read-only sharing is **link-based**, not email authentication. Anyone who obtains the friend link can read the trip; anyone who obtains the owner link can edit it. Do not forward owner links. The database provider can access trip data; this is not end-to-end encrypted. Rotate/delete affected trips through the project administrator if a capability is compromised.
- The site source is public; the private table is not accessible directly to the public roles. The RPC functions verify separate 256-bit random capability keys and store only their SHA-256 hashes. Revision checks prevent blind overwrites. The free project should be monitored for quota/abuse; do not use this as a high-security financial storage service.

## Development and testing

Open locally using `python -m http.server 8000` and visit `http://localhost:8000`. No npm installation required. A real Supabase project is necessary to test the live service end-to-end, including permission enforcement and two-device synchronization.
