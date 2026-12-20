# Direct dependency record

All direct dependencies are permissively licensed. Resolved lockfile versions are the authoritative build records. Sources below were reviewed for FEAT-001. Content was rephrased for compliance with licensing restrictions.

| Package | Resolved version | Manifest-declared license | Source | Purpose |
| --- | --- | --- | --- | --- |
| `tauri` | 2.12.5 | MIT OR Apache-2.0 | https://crates.io/crates/tauri | Native desktop shell and typed command boundary. |
| `tauri-build` | 2.7.4 | MIT OR Apache-2.0 | https://crates.io/crates/tauri-build | Tauri build integration. |
| `serde` | 1.0.229 | MIT OR Apache-2.0 | https://crates.io/crates/serde | Rust DTO serialization. |
| `serde_json` | 1.0.157 | MIT OR Apache-2.0 | https://crates.io/crates/serde_json | MODVEX JSON persistence. |
| `uuid` | 1.29.2 | MIT OR Apache-2.0 | https://crates.io/crates/uuid | Stable UUID v5 identities. |
| `@tauri-apps/api` | 2.9.0 | MIT OR Apache-2.0 | https://www.npmjs.com/package/@tauri-apps/api | Frontend-to-Tauri command client. |
| `@tauri-apps/cli` | 2.9.3 | MIT OR Apache-2.0 | https://www.npmjs.com/package/@tauri-apps/cli | Local Tauri CLI. |
| `react`, `react-dom` | 19.2.0 | MIT | https://www.npmjs.com/package/react | Presentation-only UI. |
| `@types/react`, `@types/react-dom` | 19.2.2 | MIT | https://www.npmjs.com/package/@types/react | React TypeScript declarations. |
| `@vitejs/plugin-react`, `vite` | 5.0.4, 7.1.12 | MIT | https://www.npmjs.com/package/vite | Development and production frontend bundle. |
| `typescript` | 5.9.3 | Apache-2.0 | https://www.npmjs.com/package/typescript | Frontend type checking. |
| `vitest` | 4.0.8 | MIT | https://www.npmjs.com/package/vitest | Pure TypeScript test runner. |

No third-party product source was incorporated. Dependency licenses require preservation of their notices in redistributed packages.

Transitive inventory: `python scripts/generate-sbom.py` produces a CycloneDX 1.5 SBOM (`dist/sbom.cdx.json`) covering every locked Cargo and npm component with version and SHA-256 checksum where the lockfile provides one. Advisory/yank/license policy lives in `deny.toml` (`cargo deny check`). The Rust toolchain is pinned by `rust-toolchain.toml`; `SOURCE_DATE_EPOCH` makes the SBOM timestamp reproducible.
