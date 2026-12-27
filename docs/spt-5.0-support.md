# SPT 5.0 support

SPT Mod Manager supports SPT 4.x and 5.0.x instances side by side (Windows builds and native Linux SPT servers). This document describes how instance versions, mod metadata and compatibility are determined.

## How the SPT version is detected and chosen

1. **Instance roots.** A client root is a folder with `EscapeFromTarkov.exe` or `BepInEx`; a server root has a server executable (`SPT.Server.exe` on Windows, `SPT.Server.Linux` on Linux). With the split layout (`<game>/SPT_Runtime`), `resolveSptInstance` resolves `clientRoot = <game>` and `serverRoot = <game>/SPT_Runtime`. App state files live in `<server>/user/spt-mod-manager/`.
2. **Label shown in the header.** `detectSptVersion` reads `core.json` (`sptVersion` or legacy `akiVersion`). From SPT 4.0 onward that file usually only carries `compatibleTarkovVersion` (for example `1.3.5.1.48982`); in that case it is shown as `Tarkov <version>` rather than presented as an SPT version. Lookups try known direct paths (`serverRoot` first) before a bounded recursive search and cache the result by file mtime and size.
3. **Functional SPT version.** `detectSptSemver` reads `sptVersion`/`akiVersion` from `core.json` when present. Otherwise it reads the PE version resource of `SPT.Server.exe` (ProductVersion first, then FileVersion, normalized to `X.Y.Z`, e.g. `5.0.0-RELEASE+<hash>` becomes `5.0.0`). For native Linux servers without a PE executable it also checks `SPT.Server.Linux.dll` / `SPT.Server.dll` version resources. Executable version lookups are cached by mtime and size.
4. **Version selector and manual override.** `getForgeSptVersions` follows `meta.last_page` on `/spt/versions` (`per_page=50`, up to 10 pages), deduplicates versions, sorts them numerically (newest first) and keeps the pages already fetched if a later page fails. Choosing a SPT version manually stores it together with the installed version it was chosen for (`sptVersionOverrideFor`): `versaoDoSpt()` uses the manual choice only while `escolhaAindaVale` considers it valid for the installed SPT. Upgrading the SPT folder's version drops a stale override; selecting a folder again clears it via `escolherVersao(null)`.

## Mod metadata from DLLs (`electron/dotnet.ts`)

DLLs are read as ECMA-335 metadata tables and IL bytes only — assemblies are never loaded or executed. `lerAssembly` is the primary reader, with the legacy string-window parser used only as a fallback for unreadable or obfuscated assemblies.

- **Server mods (`IModMetadata` / `AbstractModMetadata`).** Types exposing `get_ModGuid` and `get_SptVersion` are found by name; `.ctor` IL records `ldstr` and numeric `ldc.i4` values assigned by `stfld` (`<Prop>k__BackingField`) or setter calls (`set_Prop`), plus `new Version(a,b,c)` and `GetName().Version` assembly-version fallbacks, and getter-only `get_Prop` literals. Compiler field order and `#US` string deduplication therefore cannot shift values between fields. `ModDependencies` and `Incompatibilities` are read from the same metadata.
- **Client plugins (`[BepInPlugin]`).** CustomAttribute blobs are parsed by SerString compressed length right after the `01 00` prologue, so length prefixes that happen to be printable ASCII characters (spaces, punctuation, digits) never merge into the GUID. Both constructors referenced externally via `MemberRef` and attribute classes compiled directly into the plugin DLL (`MethodDef` constructors owned by a type in the `BepInEx` namespace, with or without the `Attribute` suffix) are recognized.
- **Target loader and SPT generation.** `AssemblyRef` references distinguish BepInEx 5 / Mono (`BepInEx`, SPT `spt-*` assemblies) from BepInEx 6 / IL2CPP (`BepInEx.Core`, `sptushonka.*`), producing `clientLoader` (`mono` or `il2cpp`) and `sptVersion` (`4.1`, `5.0`, `<4.1`). BepInEx 6 `[BepInDependency]` constraints are treated as semver ranges, while BepInEx 5 versions are treated as minimum versions.
- **Helper DLLs and multi-plugin folders.** `scanMods` summarizes a folder from DLLs that actually declare mod metadata (cached marker flag and path+mtime+size in `user/spt-mod-manager/dll-meta-cache.json`), preferring the DLL that shares the folder name. A package carrying one client plugin per SPT generation reports no single `clientLoader`/`sptVersion` so it is not flagged for either game generation.

## Compatibility and SPT 5 core protection

`scan-mods` runs in a background `utilityProcess` and combines each `ModInfo` with `compatibilidadeComSpt(mod, versaoDoSpt())` in the main process:

- Client mods built for another loader generation get `clientSptEffect: "ignored"` (Mono vs IL2CPP mismatch, which BepInEx skips without loading). Client mods from the same generation whose declared SPT version does not accept an instance running SPT `>=4.1.3` get `clientSptEffect: "game-exits"` (SPT shows `Outdated Mods` and closes the game at startup). Both are surfaced in warnings and in the installation check.
- Server mods declaring an incompatible SPT range are reported as `incompatible`, because SPT 5 (like SPT 4) refuses server mods when one active server mod does not accept the server version.
- SPT 5's own core under `BepInEx/plugins/sptushonka` (and related core paths) is protected: it is not listed as a user mod and cannot be toggled, removed, quarantined or overwritten by a package.

## Portable copy inside an SPT folder

A packaged copy launched from `<SPT>/mod-manager/` (or directly from `<SPT>`) adopts the surrounding instance once per app directory when it has a server executable. It records `portableAutoPath` so a later manual folder choice is respected, and clears inherited manual version override fields when the adopted client root differs from the previously configured one. Unpacked development runs never auto-adopt.

## Operational note

Automatic semver detection needs a server executable (or server DLL on Linux) in the instance. If a 5.0 staging folder has no server binary yet and `core.json` has no SPT version field, pick `5.0.0` from the version selector manually; automatic detection takes over once the server executable is installed.
