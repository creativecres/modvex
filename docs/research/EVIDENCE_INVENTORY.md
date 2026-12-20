# MODVEX Research Evidence Inventory

## Scope and classification

- **SOURCE FINDING** — The workspace contains three compressed source snapshots in `D:\WEB CREATIVECR\respaldo\MODVEX`, but no local Git checkout for Seamly2D, Ghidra, or REA. The snapshots were extracted only into `D:\WEB CREATIVECR\respaldo\MODVEX\docs\research\_scratch`; the original archives and all third-party source locations were left unchanged.
- **SOURCE FINDING** — The extracted snapshot roots contain no `.git` directories. Git remotes, HEAD commits, branches, and tags are therefore unavailable. Archive names such as `*-master`, `*-main`, and `*-develop` are not evidence of a checked-out branch.
- **SOURCE FINDING** — The `MODVEX` directory itself is not a Git worktree. A read-only `git -C "D:\WEB CREATIVECR\respaldo\MODVEX" status --short` check returned `fatal: not a git repository`.
- **MODVEX HYPOTHESIS/PROPOSAL** — Treat these archives as non-authoritative research snapshots. Obtain pinned Git clones before making source-level architectural claims that require history, blame, tag, or exact commit provenance.

## Repository reconnaissance

- **SOURCE FINDING** — Every value in the following table is a source-snapshot inventory observation collected locally; no table value asserts upstream Git provenance.

| Research resource | Actual local Git repository | Snapshot evidence location | Git remote / HEAD / branch / tags | Status | Archive SHA-256 | Archive entries / extracted files / bytes |
|---|---|---|---|---|---|---|
| Seamly2D | **missing** | `D:\WEB CREATIVECR\respaldo\MODVEX\Seamly2D-develop.zip`; extracted at `D:\WEB CREATIVECR\respaldo\MODVEX\docs\research\_scratch\Seamly2D-develop\Seamly2D-develop` | **unavailable**; snapshot has no `.git` | **incomplete**: source snapshot only | `4572F3CA80B62FC48E1B2632A0793DD8679C09E43FB4E686B930ABA2E991F442` | **SOURCE FINDING:** 4,426 / 4,154 / 127,082,377 |
| Ghidra | **missing** | `D:\WEB CREATIVECR\respaldo\MODVEX\ghidra-master.zip`; extracted at `D:\WEB CREATIVECR\respaldo\MODVEX\docs\research\_scratch\ghidra-master\ghidra-master` | **unavailable**; snapshot has no `.git` | **incomplete**: source snapshot only | `1A06C430F16313F03FF2E685270222CE1561D6506217A1C1081570C8519D0F8C` | **SOURCE FINDING:** 25,264 / 20,695 / 325,766,544 |
| REA | **missing** | `D:\WEB CREATIVECR\respaldo\MODVEX\rea-main.zip`; extracted at `D:\WEB CREATIVECR\respaldo\MODVEX\docs\research\_scratch\rea-main\rea-main` | **unavailable**; snapshot has no `.git` | **incomplete**: source snapshot only | `44A5E2C55691E117476B04180E8A51EA29F0668F4A0FFF54753D04ADDE5D1B49` | **SOURCE FINDING:** 8,582 / 7,981 / 97,967,094 |

- **SOURCE FINDING** — Archive SHA-256 values and counts were collected locally on 2026-11-14. The full structured record is `source_dependency_inventory.json` beside this file.
- **SOURCE FINDING** — A workspace-wide `.git` directory search found Git repositories for unrelated projects only. It found no Git repository rooted at, or named for, Seamly2D, Ghidra, or REA.

## Artifact and license inventory

### Seamly2D

- **SOURCE FINDING** — Root build files are `Seamly2D.pro` and `common.pri`; `src/src.pro`, `src/libs/libs.pro`, `src/app/app.pro`, and the application/library `.pro` and `.pri` files under `src/` are present. `Seamly2D.pro:8-16` defines a qmake subdirectories build comprising `src` and `out`.
- **SOURCE FINDING** — License files are `LICENSE`, `LICENSE.md`, `src/libs/fervor/LICENSE`, `src/libs/vdxf/libdxfrw/COPYING`, `src/libs/vpropertyexplorer/LICENSE.txt`, and `src/libs/xerces-c/LICENSE`. `LICENSE:1-3` identifies the root license text as GNU GPL version 3.
- **SOURCE FINDING** — Documentation exists at `docs/` with top-level file `docs/docs.txt`; the Doxygen configuration is `Doxyfile`.
- **SOURCE FINDING** — Tests exist at `src/test/`; qmake test projects are `src/test/test.pro`, `src/test/CollectionTest/CollectionTest.pro`, `src/test/ParserTest/ParserTest.pro`, `src/test/Seamly2DTest/Seamly2DTest.pro`, and `src/test/TranslationsTest/TranslationsTest.pro`. `src/test/test.pro:1-7` lists the four test subprojects.
- **SOURCE FINDING** — `src/test` includes 46 `.sm2d`, 27 `.smis`, and 10 `.smms` fixture files. This count describes filenames only; their runtime semantics were not verified.
- **SOURCE FINDING** — `src/src.pro:3-16` specifies `libs`, `app`, and, unless `CONFIG+=noTests`, `test`; it makes `app` and `test` depend on `libs`. `src/app/app.pro:3-10` enumerates `seamlyme` and `seamly2d` applications.
- **SOURCE FINDING** — `src/libs/libs.pro:2-18` lists qmuparser, vpropertyexplorer, ifc, vobj, vdxf, vlayout, vgeometry, vpatterndb, vmisc, vwidgets, vtools, vformat, fervor, vtest, and tools as subprojects. `src/libs/vgeometry/vgeometry.pro:10-18` and `src/libs/vpatterndb/vpatterndb.pro:10-19` identify their respective build targets as static Qt libraries.
- **SOURCE FINDING** — `src/app/seamly2d/seamly2d.pro:12-13` names Qt modules `core`, `gui`, `widgets`, `xml`, `svg`, `printsupport`, `network`, and `multimedia`. `src/app/seamlyme/seamlyme.pro:9-10` names `core`, `gui`, `widgets`, `network`, `xml`, `printsupport`, and `svg`. `common.pri:69` selects C++14.
- **SOURCE FINDING** — `common.pri:31-39` references deployed OpenSSL 3 DLLs and `xerces-c_3_3.dll` for specified Windows MSVC configurations. No dependency version beyond those file names was independently resolved.
- **MODVEX HYPOTHESIS/PROPOSAL** — Review the listed `vgeometry`, `vpatterndb`, `vlayout`, and `vformat` source manifests as research evidence only after a pinned Seamly2D clone is acquired. Do not reuse their code or permit snapshot-only observations to establish MODVEX architecture.

### Ghidra

- **SOURCE FINDING** — Root build/configuration artifacts include `build.gradle`, `settings.gradle`, `gradlew`, `gradlew.bat`, `gradle.properties`, `Ghidra/application.properties`, `DevGuide.md`, and `README.md`. The tree also includes numerous module `build.gradle` files under `Ghidra/`, `GhidraBuild/`, `GhidraDocs/`, and `GPL/`.
- **SOURCE FINDING** — `LICENSE:1-3` is Apache License 2.0. `NOTICE:1-39` describes the project notice, says module license files exist, and identifies standalone GPL-3 support programs below `GPL/`.
- **SOURCE FINDING** — `Ghidra/application.properties:1-8` states application version `12.3`, Gradle minimum `9.1`, Java minimum/compiler `25`, and supported Python `3.9` through `3.15`.
- **SOURCE FINDING** — `build.gradle:14-15,46-56,105-114` applies Gradle configuration, sets Java/Python and dependency locations, and loads test, distribution, coverage, and virtual-environment scripts.
- **SOURCE FINDING** — `README.md:42-75` documents a development build requiring JDK 25, Gradle 9.1+ or its wrapper with available Internet access, Python 3.9-3.15, and platform C/C++ tooling. This is source documentation, not a verified build on this machine.
- **SOURCE FINDING** — Test roots include `Ghidra/Test`, `Ghidra/Test/IntegrationTest/build.gradle`, `Ghidra/Debug/Debugger/src/test`, and many module `src/test` directories. They were inventoried by path; none were executed.

### REA

- **SOURCE FINDING** — Root manifests/configuration include `package.json`, `package-lock.json`, `.nvmrc`, `turbo.json`, `vitest.config.ts`, `stryker.config.mjs`, `tsconfig.json`, `tsconfig.build.json`, and `THIRD_PARTY_NOTICES.md`; nested package manifests are also present under `scripts/verify-tools/skills`, test fixtures, and website examples.
- **SOURCE FINDING** — `LICENSE:1-3` identifies the root license as MIT. Additional legal evidence is `THIRD_PARTY_NOTICES.md`, `third_party/evmole/LICENSE`, `third_party/pwndbg/LICENSE.md`, `tests/fixtures/graphql/LICENSE`, and `tests/fixtures/openapi/LICENSE.petstore.txt`.
- **SOURCE FINDING** — `package.json:2-8,35-36` identifies package `rea-agents` version `6.8.0`, its MIT license, advertised repository URL `https://github.com/morluto/rea.git`, Node engine range `^22.23.4 || ^24.22.1 || >=26.12.1`, and package manager `npm@11.16.0`. The advertised URL is not a locally configured Git remote.
- **SOURCE FINDING** — `package-lock.json` parses as lockfile version `3` with 967 package entries. Exact direct runtime dependency versions are preserved in `source_dependency_inventory.json` from `package.json#dependencies`.
- **SOURCE FINDING** — `tests/`, including `tests/acceptance/`, is present. `package.json#scripts.test:run` declares `vitest run`; `package.json#scripts.test:python` declares `python3 scripts/run-python-tests.py`. No REA command was run because this mission only called for a safe Seamly2D build/test determination.

## Graph reconnaissance

- **SOURCE FINDING** — No `graphify-out/graph.json` exists below any extracted source snapshot root.
- **SOURCE FINDING** — Each extracted corpus exceeds the active Graphify skill's 500-file threshold: Seamly2D has 4,154 files, Ghidra has 20,695 files, and REA has 7,981 files.
- **SOURCE FINDING** — No Graphify extraction was generated. The stated reason is corpus-size threshold, which requires a narrowed subfolder selection before fresh extraction. This avoids creating any file in third-party source trees and avoids an unbounded source-graph operation.
- **SOURCE FINDING** — The omission evidence is preserved as `graphify/Seamly2D/GRAPH_RECON_REPORT.md`, `graphify/Ghidra/GRAPH_RECON_REPORT.md`, and `graphify/REA/GRAPH_RECON_REPORT.md`.
- **MODVEX HYPOTHESIS/PROPOSAL** — After acquiring pinned clones, generate directed, no-visualization graphs for narrowly scoped high-value surfaces such as Seamly2D `src/libs/vgeometry`, `src/libs/vpatterndb`, and `src/app`; write all graph output outside the third-party checkout.

## Safe Seamly2D build/test determination

- **OBSERVED BEHAVIOR** — On 2026-11-14, a read-only `Get-Command` probe found `qmake`, `qmake6`, `qmake-qt5`, `cmake`, `cl`, `g++`, `mingw32-make`, `nmake`, and `gradle` unavailable. It found Python 3.13.5, Java 21.0.6, Node 22.22.1, and npm 11.5.1.
- **SOURCE FINDING** — `Seamly2D.pro:4-7` aborts qmake configuration when source or output paths contain spaces. The available workspace path `D:\WEB CREATIVECR\respaldo\...` contains a space, so a future qmake verification must use an out-of-tree copy at a no-space path or another no-space work location.
- **OBSERVED BEHAVIOR** — No Seamly2D qmake configure, compiler invocation, test executable, CLI export, dependency installation, or network service was run. The missing qmake and C/C++ toolchain made a build attempt non-viable, and no bundled executable was identified for a safe sample export.
- **SOURCE FINDING** — `src/test/test.pro:1-7` confirms that test project definitions exist, but their executability is **unverified** on this host.
- **MODVEX HYPOTHESIS/PROPOSAL** — For later verification, use a separately provisioned no-space scratch path with a documented compatible Qt/qmake and compiler toolchain. Perform a clean out-of-tree configuration, then execute one existing test project before any sample pattern conversion. Preserve exact commands, tool versions, output, and resulting artifacts as new evidence.

## Caveats and next evidence needed

- **SOURCE FINDING** — No actual local Seamly2D, Ghidra, or REA Git repository was available. No commit hash can truthfully be recorded for any of the three resources.
- **SOURCE FINDING** — Archive SHA-256 hashes identify local files only. They do not establish source provenance, upstream revision, authenticity, branch, or tag.
- **SOURCE FINDING** — No application behavior was reproduced. This inventory contains archive inspection, source manifest inspection, and local toolchain availability results only.
- **MODVEX HYPOTHESIS/PROPOSAL** — Acquire each upstream repository using a recorded remote and immutable commit hash, retain archive hashes as supplemental chain-of-custody evidence, then repeat reconnaissance against the Git worktrees.
- **MODVEX HYPOTHESIS/PROPOSAL** — Keep all MODVEX implementation independent. GPL-3.0 Seamly2D source remains research-only; before any dependency adoption, perform a component-specific license review using the root and embedded license artifacts recorded above.
