# MODVEX

MODVEX is CreativeCR's desktop application for deterministic textile pattern engineering. FEAT-001 establishes the Tauri 2, React/TypeScript, and Rust workspace, with the authoritative version-one domain slice in `crates/modvex-core`.

## Commands

Prerequisites: Node, npm, Rust, and WebView2. A Visual Studio developer shell is required only for a debug bundle.

```powershell
npm ci
npm test
npm run build
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
```

The launch command is `npm run tauri dev` from `d:\WEB CREATIVECR\respaldo\MODVEX`. Tauri starts Vite on port 1420 itself, and `npm run dev` must not be started beside it.

`npm run tauri build -- --debug` needs the Visual Studio developer shell.
