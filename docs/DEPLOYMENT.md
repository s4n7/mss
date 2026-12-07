# Deployment (local XAMPP)

M-Screen R is built for **local XAMPP hosting** — no cloud deployment. The
production build is a folder of static files served by Apache from the XAMPP
`htdocs` directory.

## Build

```bash
npm ci
npm run build
```

The default Vite `base` is `./` (relative), so the `dist/` folder can be dropped
into **any** subfolder of `htdocs` without reconfiguration. The app uses
HashRouter, so no server-side rewrite rules are required for routing.

## Deploy to XAMPP

1. Install XAMPP (Apache is sufficient; PHP ships with the default stack but is
   not used by the app).
2. Build the app: `npm run build`.
3. Copy the entire `dist/` folder into your XAMPP htdocs directory, e.g.:
   ```
   C:\xampp\htdocs\m-screen-r\
   ```
   The build includes `.htaccess` (MIME types, cache headers, fallback to
   `index.html`, security headers). Apache's `mod_rewrite` and `mod_headers`
   must be enabled (they are enabled in a default XAMPP install).
4. Start Apache via the XAMPP control panel.
5. Open `http://localhost/m-screen-r/` in your browser.

## Verifying the deployment

```bash
test -f dist/index.html
test -f dist/sw.js
test -f dist/.htaccess
test -d dist/assets
```

In the browser:
- The lock screen appears on first load (set a master password).
- The service worker registers (DevTools → Application → Service Workers).
- Offline mode works after the first visit (Application → Cache Storage).

## Absolute subpath (optional)

If you prefer an absolute path instead of the relative default, build with:

```bash
VITE_BASE_PATH=/m-screen-r/ npm run build
```

Then deploy `dist/` to `C:\xampp\htdocs\m-screen-r\` and open
`http://localhost/m-screen-r/`.

## Domain root (optional)

To serve from the web root (`http://localhost/`):

```bash
VITE_BASE_PATH=/ npm run build
```

Deploy `dist/` contents to `C:\xampp\htdocs\`.

## HTTPS / TLS (recommended)

Browser features such as a persistent PWA install and robust IndexedDB
quotas are best over HTTPS. For a local-only deployment, a self-signed
certificate is acceptable:

1. XAMPP ships a default self-signed cert in
   `C:\xampp\apache\conf\ssl.crt\`.
2. Enable the Apache `ssl` module and the `httpd-ssl.conf` vhost.
3. Open `https://localhost/m-screen-r/` and accept the self-signed warning.

For an intranet deployment, use a proper certificate from your organization's
CA.

## Backups

Backups are produced inside the application (Settings → Backup / restore) as
encrypted `.msrb` files. Store them on a separate, access-controlled location —
not in the web-served folder.

## What is NOT used

- No PHP backend. The app is purely static; Apache only serves files.
- No MySQL. All data lives in the browser's IndexedDB.
- No cloud services, no telemetry, no external APIs.
- No GitHub Pages deployment (removed in favour of local XAMPP hosting).
