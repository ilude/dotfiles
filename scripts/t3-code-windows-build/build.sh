#!/usr/bin/env bash
set -euo pipefail

# Input is an explicit Git snapshot, never host credentials, ignored files or live T3 state.
export CI=true VP_REMOTE_CACHE=off T3CODE_TELEMETRY_CHANNEL=dev
export T3CODE_HOME=/workspace/.t3
export TMPDIR
TMPDIR=$(mktemp -d /tmp/t3code-windows.XXXXXX)
mkdir -p /out
exec > >(tee /out/build.log) 2>&1

if [[ ! -d /workspace/.git ]]; then
    git init /workspace
    if [[ -f /input/upstream-commit ]]; then
        read -r source_commit </input/upstream-commit
        [[ $source_commit =~ ^[a-f0-9]{40}$ ]]
        git fetch --depth=1 --no-tags https://github.com/pingdotgg/t3code.git "$source_commit"
        [[ $(git rev-parse FETCH_HEAD) == "$source_commit" ]]
    else
        # Bundles omit shallow boundaries; carry the source checkout's marker separately.
        if [[ -f /input/shallow ]]; then
            cp /input/shallow /workspace/.git/shallow
        fi
        git bundle unbundle /input/source.bundle
        read -r source_commit _ < <(git bundle list-heads /input/source.bundle refs/heads/main)
    fi
    git sparse-checkout set --no-cone '/*' '!/.repos/'
    git checkout -b main "$source_commit"
    if [[ -f /input/source.patch ]]; then
        git apply --check /input/source.patch
        git apply /input/source.patch
    fi
fi
cd /workspace
version="${1:-$(node -p 'require("./apps/server/package.json").version')-preview.$(date -u +%Y%m%d).1}"
git rev-parse HEAD >/out/source-commit.txt
if [[ -f /input/source.patch ]]; then
    sha256sum /input/source.patch >/out/source-patch.sha256
fi
printf '%s\n' "$version" >/out/version.txt
node --version
vp --version

if [[ ${T3CODE_BUILD_CHECK_CHANGED:-0} == 1 ]]; then
    vp install --frozen-lockfile
    if [[ -f /input/regenerate-web-catalogs ]]; then
        catalogs=apps/web/src/i18n/translations
        git add -- "$catalogs"
        (cd apps/web && vp run i18n:generate)
        vp fmt "$catalogs"
        git diff --binary -- "$catalogs" >/out/web-catalogs.patch
        git diff --binary HEAD | sha256sum >/out/source-patch.sha256
    fi
    playwright_version=$(node -p 'require("./apps/web/package.json").devDependencies.playwright ?? ""')
    if [[ -z $playwright_version || ${T3CODE_PREINSTALLED_PLAYWRIGHT_VERSION:-} != "$playwright_version" ]]; then
        vp exec --filter @t3tools/web -- playwright install --with-deps chromium
    fi
    vp run check:changed main --compact
else
    vp install --frozen-lockfile --filter=t3... --filter=@t3tools/web... --filter=@t3tools/desktop... --filter=@t3tools/scripts...
fi
node scripts/update-release-package-versions.ts "$version"
vp run build:desktop:bundle

cargo build --locked --release --manifest-path native/resource-monitor/Cargo.toml
cargo xwin build --locked --release --manifest-path native/resource-monitor/Cargo.toml --target x86_64-pc-windows-msvc
mkdir -p /out/resource-monitor-linux/linux-x64 /out/resource-monitor-windows/win32-x64
cp native/resource-monitor/target/release/t3-resource-monitor /out/resource-monitor-linux/linux-x64/
cp native/resource-monitor/target/x86_64-pc-windows-msvc/release/t3-resource-monitor.exe /out/resource-monitor-windows/win32-x64/

# The Windows desktop includes the matching Linux CLI archive for its WSL backend.
node apps/server/scripts/cli.ts build-exe --verbose
node scripts/build-cli-archive.ts --platform linux --arch x64 --version "$version" \
    --resource-monitor-dir /out/resource-monitor-linux --output-dir /out/cli-linux
node scripts/smoke-cli-archive.ts --archive "/out/cli-linux/t3-$version-linux-x64.tar.gz" --expect-version "$version"
node apps/server/scripts/cli.ts build-exe --verbose --target win-x64
node scripts/build-cli-archive.ts --platform win --arch x64 --version "$version" \
    --resource-monitor-dir /out/resource-monitor-windows --output-dir /out/cli-windows

if [[ -n "${T3CODE_DESKTOP_UPDATE_FEED_URL:-}" ]]; then
    # Point app-update.yml and manifest generation at a custom generic feed URL
    # without embedding private feed URLs in the source branch.
    node -e '
const fs = require("node:fs");
const p = "scripts/build-desktop-artifact.ts";
const src = fs.readFileSync(p, "utf8");
const target = "  if (!isDesktopPreviewVersion(version)) {\n    const publishConfig = yield* resolveGitHubPublishConfig(updateChannel);";
if (!src.includes(target)) {
  throw new Error("Expected publish block not found in scripts/build-desktop-artifact.ts");
}
const replacement = `  if (!isDesktopPreviewVersion(version)) {
    const customFeedUrl = process.env.T3CODE_DESKTOP_UPDATE_FEED_URL?.trim();
    const publishConfig = customFeedUrl
      ? { provider: "generic", url: customFeedUrl, channel: updateChannel }
      : yield* resolveGitHubPublishConfig(updateChannel);`;
fs.writeFileSync(p, src.replace(target, replacement));
'
fi

T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=true vp run dist:desktop:artifact \
    --platform win --target nsis --arch x64 --build-version "$version" --skip-build --keep-stage \
    --wsl-runtime "/out/cli-linux/t3-$version-linux-x64.tar.gz" --verbose

cp -a release /out/installer
stages=("$TMPDIR"/t3code-desktop-win-stage-*/app/dist/win-unpacked)
[[ ${#stages[@]} -eq 1 ]]
cp -a "${stages[0]}" /out/win-unpacked

# Match upstream's dependency-free verification scripts for the Windows host.
mkdir -p /out/verify
esbuild=scripts/node_modules/.bin/esbuild
banner="import{createRequire as __cr}from'node:module';const require=__cr(import.meta.url);"
"$esbuild" scripts/verify-windows-desktop-artifact.ts --bundle --platform=node --format=esm \
    --target=node24 --define:import.meta.main=false --banner:js="$banner" \
    --outfile=/out/verify/verify-windows-desktop-artifact.mjs
"$esbuild" scripts/smoke-cli-archive.ts --bundle --platform=node --format=esm \
    --target=node24 --banner:js="$banner" --outfile=/out/verify/smoke-cli-archive.mjs
printf '\nWindows x64 build complete: %s\n' "$version"
