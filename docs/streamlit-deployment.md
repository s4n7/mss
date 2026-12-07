# Streamlit portal deployment (privacy-preserving arrangement)

## Architecture

The Streamlit Community Cloud app is a **portal**, not the patient-data runtime. It embeds the existing React/Vite application in an iframe. The React application remains a static GitHub Pages site and continues to perform browser-side IndexedDB, Web Crypto and WASM work.

The portal intentionally has no patient widgets, no Streamlit component-value callback, no patient-data API, and no code that receives patient records. Do not add `st.session_state` patient fields, `st.file_uploader` for patient files, component values containing clinical information, server-side database writes, or patient data in URLs/query strings.

This arrangement avoids intentionally sending patient data to Streamlit. It does **not** make all network activity disappear: the browser requests the Streamlit page and the GitHub Pages static assets, and those hosts can observe ordinary connection metadata. Never put patient information in URLs, filenames, request headers, telemetry, or error reports.

## 1. Push the project to GitHub

1. Extract the project archive and open the `m-screen-r` folder.
2. Create a GitHub repository (for example, `m-screen-r`).
3. Commit and push the complete project, including `streamlit_app.py`, `requirements.txt`, `.streamlit/config.toml`, the React source, and `.github/workflows/deploy.yml`.
4. In GitHub repository **Settings → Pages**, select **GitHub Actions** as the deployment source.
5. Check the Actions tab. The existing workflow must finish successfully and publish the Vite `dist/` folder.
6. Open the resulting GitHub Pages URL directly first, for example `https://YOUR-USERNAME.github.io/m-screen-r/`. Check that the app loads and that its local storage works in that direct tab.

The workflow compiles Rust/WASM. If it fails, follow the error in Actions before proceeding; do not substitute the uncompiled development fallback for a validated production build.

## 2. Deploy the Streamlit portal

1. Visit <https://share.streamlit.io/> and sign in with GitHub.
2. Select **Create app** and choose the same repository and branch.
3. Set **Main file path** to `streamlit_app.py`.
4. Deploy. Streamlit installs `requirements.txt` automatically.
5. Open the deployed app's **Settings / Secrets** area and add this value, replacing the example with the exact GitHub Pages URL:

```toml
MSCREENR_APP_URL = "https://YOUR-USERNAME.github.io/m-screen-r/"
```

6. Reboot/redeploy the Streamlit app. The React application should appear inside the portal. The **Open M-Screen R directly** link should open the same app outside the iframe.

## 3. Verify privacy before real use

Use synthetic/test records only during verification.

1. Open browser Developer Tools → **Network**. Enable Preserve log.
2. Clear the test browser profile's site data first, then open the Streamlit portal.
3. Enter a clearly fake patient identifier and fake lab values in the embedded React app.
4. Inspect every request to the Streamlit origin and GitHub Pages origin. Confirm no patient identifier, clinical value, sample ID, or record payload appears in URLs, query strings, request bodies, headers, or error messages.
5. Check the browser's Application/Storage panel. Confirm IndexedDB records belong to the React app's GitHub Pages origin, not a server database.
6. Reload the portal and check whether the embedded app's local records persist. Some browsers partition or block third-party iframe storage. If persistence fails, use the direct-open link; do not use the embedded frame for real records.
7. Repeat with the app opened directly. Test create, edit, reload, lock/unlock, export/import, and offline behavior using synthetic records.
8. Inspect the built React bundle and browser requests for unexpected analytics, external APIs, fonts, telemetry, or remote error reporting.

A browser Network-panel check is necessary but not a complete security audit. Review source, dependencies, hosting configuration, browser extensions, endpoint security, backups and institutional requirements before any clinical deployment.

## Important limitations

- The Streamlit URL is a portal. The actual React application is delivered by GitHub Pages; this is deliberate to preserve the existing React/WASM architecture and keep patient processing in the browser.
- Embedded cross-origin storage behavior differs across browsers and privacy settings. Direct-open mode is the reliable fallback for first-party IndexedDB storage.
- GitHub Pages and Streamlit Community Cloud are public hosting services. Do not put secrets, patient files, credentials, reference datasets under license, or identifiable data in the repository or deployment configuration.
- Clinical risk calculations remain disabled. An unadjusted marker/median ratio is an intermediate value, not a clinically validated MoM or risk estimate.
