# Windows development and GitHub Pages deployment
Install Node.js LTS, Git, Rust stable (`rustup`), and wasm-pack (`cargo install wasm-pack`). In PowerShell: `cd m-screen-r`; `npm install`; `npm run wasm:build`; `npm run dev`. Run tests with `npm test` and type checks with `npm run typecheck`.

Push the repository to GitHub. In repository Settings → Pages, select GitHub Actions as the build source. The included workflow builds the Rust WASM package and Vite app, then deploys `dist/` to Pages. Set the workflow permissions to Pages write and OIDC as defined in the YAML. The build base path is derived from `GITHUB_REPOSITORY`.

For an offline test: build, serve the `dist` directory locally over localhost/HTTPS, install the PWA, load once, disconnect the network, then unlock and operate local records. Browser service workers require a secure context (localhost is accepted). GitHub Pages is static hosting; it is not a data backend.
