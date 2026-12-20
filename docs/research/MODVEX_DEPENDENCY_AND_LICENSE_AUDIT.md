# MODVEX Dependency and License Audit

## Scope, limitations, and classification

**SOURCE FINDING** — This audit inventories only dependencies, license artifacts, and build evidence observed in `EVIDENCE_INVENTORY.md`, `source_dependency_inventory.json`, and Dossiers A–C. It is not a complete software bill of materials, a provenance verification, or legal advice.

**SOURCE FINDING** — Seamly2D, Ghidra, and REA are present only as extracted archive snapshots. No local Git worktree, remote, branch, tag, or HEAD commit was available for any of them. Therefore every repository commit hash in this audit is **unavailable (non-Git local snapshot)**.

**SOURCE FINDING** — Archive filenames such as `develop`, `master`, and `main` are not branch or provenance evidence. The archive hashes below identify local files only.

**SOURCE FINDING** — License titles or notices below are observations of the cited artifact. They are not SPDX assignments unless the artifact itself stated one, and they do not establish whether all source files or transitive dependencies use the same terms.

**SOURCE FINDING** — No license-file term was independently extracted in full in the supplied evidence. To avoid guessing, this audit does not paraphrase, interpret, or advise on obligations. For every component, obligations are recorded as **not verified from the complete applicable license text; legal review required** unless a future review captures exact terms and scope from the applicable file.

## Snapshot chain of custody

| Research resource | Local archive path | Archive SHA-256 | Extracted snapshot path | Local Git commit evidence |
|---|---|---|---|---|
| Seamly2D | `D:/WEB CREATIVECR/respaldo/MODVEX/Seamly2D-develop.zip` | `4572F3CA80B62FC48E1B2632A0793DD8679C09E43FB4E686B930ABA2E991F442` | `docs/research/_scratch/Seamly2D-develop/Seamly2D-develop` | **Unavailable (non-Git local snapshot)** |
| Ghidra | `D:/WEB CREATIVECR/respaldo/MODVEX/ghidra-master.zip` | `1A06C430F16313F03FF2E685270222CE1561D6506217A1C1081570C8519D0F8C` | `docs/research/_scratch/ghidra-master/ghidra-master` | **Unavailable (non-Git local snapshot)** |
| REA | `D:/WEB CREATIVECR/respaldo/MODVEX/rea-main.zip` | `44A5E2C55691E117476B04180E8A51EA29F0668F4A0FFF54753D04ADDE5D1B49` | `docs/research/_scratch/rea-main/rea-main` | **Unavailable (non-Git local snapshot)** |

**SOURCE FINDING** — Evidence: `EVIDENCE_INVENTORY.md:8-27`; `source_dependency_inventory.json: repositories[*]`. The inventory was generated on `2026-11-14T19:45:39-06:00`.

## Observed dependency inventory

### Seamly2D application and build surfaces

**SOURCE FINDING** — Seamly2D is a qmake/C++14 snapshot with two application projects, `seamly2d` and `seamlyme`. The application project evidence declares Qt Core, GUI, Widgets, XML, SVG, Print Support, Network, and Multimedia for Seamly2D; SeamlyMe declares the same set except Multimedia. Evidence: `Seamly2D.pro:8-16`; `common.pri:69`; `src/app/app.pro:3-10`; `src/app/seamly2d/seamly2d.pro:12-13`; `src/app/seamlyme/seamlyme.pro:9-10` @commit unavailable (local snapshot).

**SOURCE FINDING** — The following project-local or bundled library projects are listed by `src/libs/libs.pro:2-18` @commit unavailable (local snapshot). Their presence is dependency evidence, not a license classification.

| Observed component | Evidence path | License evidence in supplied inputs | Obligations status |
|---|---|---|---|
| qmuparser | `src/libs/qmuparser`; `src/libs/qmuparser/qmuparser.pro:7-24` | `src/libs/qmuparser/LICENSE_BSD.txt:1-25` is headed “Fast math parser Library”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| vpropertyexplorer | `src/libs/vpropertyexplorer` | `src/libs/vpropertyexplorer/LICENSE.txt:1-3` states “GNU Lesser General Public License, Version 3, 29 June 2007”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| ifc | `src/libs/ifc` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vobj | `src/libs/vobj` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vdxf | `src/libs/vdxf` | No separate top-level license classification observed in supplied inputs. | Not verified; legal review required. |
| libdxfrw (within vdxf) | `src/libs/vdxf/libdxfrw` | `src/libs/vdxf/libdxfrw/COPYING:1-3` states “GNU General Public License, Version 2, June 1991”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| vlayout | `src/libs/vlayout` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vgeometry | `src/libs/vgeometry` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vpatterndb | `src/libs/vpatterndb`; `src/libs/vpatterndb/vpatterndb.pro:7-30` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vmisc | `src/libs/vmisc` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vwidgets | `src/libs/vwidgets` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vtools | `src/libs/vtools` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| vformat | `src/libs/vformat`; `src/libs/vformat/vformat.pro:7-29` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| fervor | `src/libs/fervor` | `src/libs/fervor/LICENSE:1-9` contains permission and warranty terms but no license title or SPDX identifier in inspected lines. | Not verified from complete applicable text; legal review required. |
| vtest | `src/libs/vtest` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |
| tools | `src/libs/tools` | No separate license classification observed in supplied inputs. | Not verified; legal review required. |

**SOURCE FINDING** — Additional Seamly2D deployment/build dependencies observed in manifests are Qt modules, OpenSSL 3 DLL filenames (`libcrypto-3-x64.dll`, `libssl-3-x64.dll`), `xerces-c_3_3.dll`, and a Windows `pdftops.exe` install artifact. Exact versions, licenses, source provenance, transitive dependencies, and runtime use are not verified except as stated in the cited artifacts. Evidence: `common.pri:31-39`; `src/app/seamly2d/seamly2d.pro:8-98` @commit unavailable (local snapshot).

| Observed external/bundled component | Evidence path | License evidence in supplied inputs | Obligations status |
|---|---|---|---|
| Qt modules | `src/app/seamly2d/seamly2d.pro:12-13`; `src/app/seamlyme/seamlyme.pro:9-10` | No Qt license artifact was inventoried in the supplied evidence. | Not verified; legal review required. |
| OpenSSL 3 DLLs | `common.pri:31-39` | No OpenSSL license artifact was inventoried in the supplied evidence. | Not verified; legal review required. |
| Xerces-C | `common.pri:31-39`; `src/libs/xerces-c/LICENSE:1-3` | License artifact states “Apache License, Version 2.0, January 2004”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| pdftops.exe | `src/app/seamly2d/seamly2d.pro:8-98` | No license or version evidence was observed in supplied inputs. | Not verified; legal review required. |

### Seamly2D root-license evidence

| Component | Artifact path | Observed license text | Commit evidence | Obligations status |
|---|---|---|---|---|
| Seamly2D root | `LICENSE:1-3` | “GNU General Public License, Version 3, 29 June 2007”; no SPDX identifier observed. | Unavailable (local snapshot) | Not verified from complete applicable text; legal review required. |
| Seamly2D root duplicate/alternate artifact | `LICENSE.md:1-3` | “GNU General Public License, Version 3, 29 June 2007”; no SPDX identifier observed. | Unavailable (local snapshot) | Not verified from complete applicable text; legal review required. |

**SOURCE FINDING** — The input evidence identifies the listed Seamly2D license-named artifacts as the result of an exact filename inventory plus `qmuparser/LICENSE_BSD.txt`. It expressly does not establish an exhaustive review of source headers, generated files, resources, or transitive dependencies. Evidence: `dossiers/DOSSIER_C.md`, “License evidence and research-tool assessment.”

### Ghidra build/dependency and license evidence

**SOURCE FINDING** — Ghidra’s snapshot contains Gradle build files and module build files. Observed development/build evidence names Gradle 9.1 minimum, Java 25 minimum/compiler, Python 3.9 through 3.15, and platform C/C++ tooling. These are snapshot documentation/configuration observations, not a local build result. Evidence: `Ghidra/application.properties:1-8`; `build.gradle:14-15,46-56,105-114`; `README.md:42-75` @commit unavailable (local snapshot).

| Observed component or legal surface | Evidence path | Observed license/notice evidence | Obligations status |
|---|---|---|---|
| Ghidra root | `LICENSE:1-3` | “Apache License, Version 2.0, January 2004”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| Ghidra project notice | `NOTICE:1-39` | States project Apache 2.0 licensing, identifies module license files and the root `licenses` directory, and identifies standalone GPL-3 support programs under `GPL/`. | Not verified from complete applicable text and module terms; legal review required. |
| Ghidra module/third-party licensing surface | `licenses/` | Directory observed; its contents were not enumerated in the supplied inputs. | Not verified; legal review required. |
| Ghidra standalone support programs | `GPL/` | `NOTICE:1-39` identifies standalone GPL-3 support programs below this path. Individual program/license mapping was not enumerated. | Not verified; legal review required. |
| Gradle / Java / Python / platform C/C++ tooling | `Ghidra/application.properties:1-8`; `README.md:42-75` | No license artifacts for these tools were inventoried in supplied inputs. | Not verified; legal review required. |

### REA build/dependency and license evidence

**SOURCE FINDING** — REA’s root `package.json` identifies `rea-agents` version `6.8.0`, MIT license field, Node engine `^22.23.4 || ^24.22.1 || >=26.12.1`, and package manager `npm@11.16.0`. Its advertised repository URL is `https://github.com/morluto/rea.git`, but is not a local Git remote or commit proof. `package-lock.json` has lockfile version 3 and 967 package entries. Evidence: `package.json:2-8,35-36`; `package-lock.json`; `source_dependency_inventory.json` @commit unavailable (local snapshot).

| REA legal surface | Artifact path | Observed license text | Obligations status |
|---|---|---|---|
| REA root | `LICENSE:1-3` | “MIT License”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| REA notices | `THIRD_PARTY_NOTICES.md` | Third-party notices file observed. | Not verified from complete applicable text; legal review required. |
| evmole (third_party) | `third_party/evmole/LICENSE:1-3` | “MIT License”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| pwndbg (third_party) | `third_party/pwndbg/LICENSE.md:1-3` | “The MIT License (MIT)”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| GraphQL test fixture | `tests/fixtures/graphql/LICENSE:1-3` | “MIT License”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |
| OpenAPI Petstore test fixture | `tests/fixtures/openapi/LICENSE.petstore.txt:1-3` | “Apache License, Version 2.0, January 2004”; no SPDX identifier observed. | Not verified from complete applicable text; legal review required. |

**SOURCE FINDING** — The direct runtime dependencies below are the complete set recorded under `package.json#dependencies` in `source_dependency_inventory.json`. They are observations of the REA snapshot and are not MODVEX adoption candidates or license determinations.

| Direct REA runtime dependency | Observed version | License evidence in supplied inputs |
|---|---:|---|
| `@babel/parser` | 8.0.4 | Not individually inventoried; legal review required. |
| `@babel/types` | 8.0.4 | Not individually inventoried; legal review required. |
| `@bufbuild/protobuf` | 2.16.0 | Not individually inventoried; legal review required. |
| `@clack/prompts` | 1.7.0 | Not individually inventoried; legal review required. |
| `@jridgewell/trace-mapping` | 0.3.31 | Not individually inventoried; legal review required. |
| `@lydell/node-pty` | 1.1.0 | Not individually inventoried; legal review required. |
| `@modelcontextprotocol/client` | 2.3.1 | Not individually inventoried; legal review required. |
| `@modelcontextprotocol/server` | 2.3.1 | Not individually inventoried; legal review required. |
| `@msgpack/msgpack` | 3.1.3 | Not individually inventoried; legal review required. |
| `@xmldom/xmldom` | 0.9.12 | Not individually inventoried; legal review required. |
| `@xterm/addon-serialize` | 0.14.0 | Not individually inventoried; legal review required. |
| `@xterm/headless` | 6.0.0 | Not individually inventoried; legal review required. |
| `@zip.js/zip.js` | 2.15.0 | Not individually inventoried; legal review required. |
| `ajv` | 8.20.0 | Not individually inventoried; legal review required. |
| `ajv-formats` | 3.0.1 | Not individually inventoried; legal review required. |
| `canonicalize` | 3.0.0 | Not individually inventoried; legal review required. |
| `cborg` | 6.1.3 | Not individually inventoried; legal review required. |
| `cross-spawn` | 7.0.6 | Not individually inventoried; legal review required. |
| `diff` | 9.0.0 | Not individually inventoried; legal review required. |
| `evmole` | 0.9.3 | `third_party/evmole/LICENSE` is observed; exact package mapping still requires review. |
| `graphql` | 17.1.0 | Not individually inventoried; legal review required. |
| `har-schema` | 2.0.0 | Not individually inventoried; legal review required. |
| `ignore` | 7.0.6 | Not individually inventoried; legal review required. |
| `incur` | 0.6.1 | Not individually inventoried; legal review required. |
| `isomorphic-git` | 1.38.7 | Not individually inventoried; legal review required. |
| `jsonc-parser` | 3.3.1 | Not individually inventoried; legal review required. |
| `lossless-json` | 4.3.1 | Not individually inventoried; legal review required. |
| `openpgp` | 6.3.2 | Not individually inventoried; legal review required. |
| `parse5` | 8.0.1 | Not individually inventoried; legal review required. |
| `pino` | 10.4.0 | Not individually inventoried; legal review required. |
| `playwright-core` | 1.64.1 | Not individually inventoried; legal review required. |
| `plist` | 5.0.0 | Not individually inventoried; legal review required. |
| `saxes` | 6.0.0 | Not individually inventoried; legal review required. |
| `semver` | 7.8.5 | Not individually inventoried; legal review required. |
| `smol-toml` | 1.9.0 | Not individually inventoried; legal review required. |
| `stream-chain` | 4.2.6 | Not individually inventoried; legal review required. |
| `stream-json` | 3.7.0 | Not individually inventoried; legal review required. |
| `tokenx` | 1.3.0 | Not individually inventoried; legal review required. |
| `write-file-atomic` | 7.0.0 | Not individually inventoried; legal review required. |
| `ws` | 8.21.0 | Not individually inventoried; legal review required. |
| `yaml` | 2.9.0 | Not individually inventoried; legal review required. |
| `zod` | 4.6.6 | Not individually inventoried; legal review required. |

**SOURCE FINDING** — The REA snapshot also contains `vitest.config.ts` and `stryker.config.mjs`; these files evidence test and mutation-test configuration surfaces only. Their dependencies and licenses were not individually inventoried. Evidence: `vitest.config.ts`; `stryker.config.mjs` @commit unavailable (local snapshot).

## GPL-3.0 clean-room boundary policy

**MODVEX PROPOSAL** — Treat GPL-3.0 Seamly2D material and all associated archive contents as research-only. MODVEX implementation directories must not contain copied, translated, adapted, or vendored source code, schemas, tests, fixtures, comments, generated outputs, or implementation-specific algorithm descriptions from that material.

**MODVEX PROPOSAL** — Maintain separate access-controlled locations for: (1) third-party research archives/checkouts, (2) research notes with source citations, (3) independently written MODVEX requirements and designs, and (4) MODVEX implementation and test assets. The MODVEX build must not include the research trees in source paths, package paths, build scripts, or release artifacts.

**MODVEX PROPOSAL** — Research notes may record observed behavior, source findings, evidence paths, hashes, and verification methods. Notes must distinguish those from independently derived product requirements. A source finding does not authorize implementing its code structure or behavior.

**MODVEX PROPOSAL** — For each MODVEX feature, maintain an independent-derivation record with the product requirement, design rationale, author, source-independent acceptance tests, dependency decisions, and review outcome. The record must identify any research document consulted without reproducing third-party implementation material.

**MODVEX PROPOSAL** — Require a clean-room review before merging engineering work that overlaps a researched capability. The reviewer checks that the change is based on MODVEX requirements/tests, has no copied material, declares candidate dependencies, and has a traceable derivation record. Escalate uncertain similarity to legal review before merge.

**MODVEX PROPOSAL** — Contributors who access GPL research material must disclose that access in the change record for related work. The project should assign independent implementation review to a contributor who can assess the MODVEX requirement and test suite without relying on third-party source text.

**MODVEX PROPOSAL** — Do not accept patches, prompts, generated code, fixtures, or documentation that incorporate third-party source or schema material without provenance and license review. Automated similarity or secret scans may assist review but do not replace human provenance review.

**MODVEX PROPOSAL** — Keep third-party format compatibility separate from the canonical MODVEX model. Before accepting a Seamly2D-format reader, writer, converter, fixture, or schema reference, obtain a product decision, a file-format provenance and copyright review, an independently specified interoperability contract, security review, and legal approval. Compatibility code must be an isolated adapter and must not make the external format canonical.

**MODVEX PROPOSAL** — Compatibility testing must use lawfully obtained, provenance-recorded samples approved for that purpose. Test outputs and test metadata must identify the format version and source rights. Do not copy third-party test fixtures into MODVEX merely to claim compatibility.

## Candidate MODVEX dependency license policy

**MODVEX PROPOSAL** — No dependency enters the source tree, build, or release until an owner records its exact version, immutable retrieval reference, hash where available, direct and transitive inventory, applicable license artifacts, notices, source/binary distribution plan, vulnerability/update owner, and legal approval status.

**MODVEX PROPOSAL** — Prefer dependencies whose licensing and provenance are clear after review and whose terms are compatible with the intended MODVEX distribution model. This is a selection policy, not a conclusion that any named license is acceptable.

**MODVEX PROPOSAL** — Treat strong-copyleft, unknown, custom, dual, source-available, and patent-sensitive terms as escalation categories. Do not adopt them without documented legal approval and an ADR that records the permitted distribution model and notices.

**MODVEX PROPOSAL** — Keep dependency manifests, lockfiles, SBOM output, notices, and approval records versioned with MODVEX. Re-review a dependency when its version, package source, transitive graph, build mode, or distribution mode changes.

**MODVEX PROPOSAL** — Review native libraries, code generators, build scripts, package-manager hooks, browser assets, fonts, model/data files, sample files, and generated output as dependencies. A package name alone is insufficient evidence of license scope.

**MODVEX PROPOSAL** — Record required attribution or notice text only after review of the applicable license artifact and distribution plan. Release packaging must be blocked when an approved dependency lacks a complete attribution/notice record.

## Open legal and provenance questions

1. **SOURCE FINDING** — What upstream remote URL, immutable commit, release tag, and retrieval record identify each Seamly2D, Ghidra, and REA snapshot? These facts are unavailable locally.
2. **SOURCE FINDING** — What complete license terms and notices apply to each Seamly2D project-local library, Qt, OpenSSL, Xerces-C deployment, `pdftops.exe`, and all transitive build/runtime dependencies? The supplied evidence is incomplete.
3. **SOURCE FINDING** — What module-level and third-party license files exist in Ghidra’s `licenses/` directory and `GPL/` subtree? The supplied inputs observed the directories/notice but did not enumerate their contents.
4. **SOURCE FINDING** — Does each REA direct dependency map to the observed lockfile/version and what license, notice, source, and transitive obligations apply? The input inventory records versions but not a package-level legal audit.
5. **MODVEX PROPOSAL** — Does the intended MODVEX distribution model include proprietary distribution, open-source distribution, hosted services, plug-ins, bundled fonts, installers, or export templates? Legal compatibility cannot be assessed without this product decision.
6. **MODVEX PROPOSAL** — What user-data, privacy, retention, export-control, and jurisdiction requirements apply to body measurements, pattern files, diagnostics, analytics, and cloud/simulation options?
7. **MODVEX PROPOSAL** — What rights, if any, are required to read, write, test against, document, or distribute adapters for third-party pattern and measurement formats?
8. **MODVEX PROPOSAL** — Which team role has authority to approve dependency licenses, notices, clean-room exceptions, and release SBOMs, and how will that approval be recorded?

## Required next evidence

**MODVEX PROPOSAL** — Obtain pinned clones in a research-only location, record remote URL, commit hash, retrieval date, and hashes, then repeat the license inventory against those exact revisions.

**MODVEX PROPOSAL** — Conduct a component-level legal review of the complete applicable license and notice artifacts before making adoption or distribution decisions. This document is not legal advice.

**MODVEX PROPOSAL** — Establish a release gate that verifies approved dependency records, SBOM completeness, notices, source/package provenance, vulnerability ownership, and clean-room review records before any MODVEX release.
