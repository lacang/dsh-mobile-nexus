#!/bin/bash
# Publish the Nexus app repository and v0.4.0-dsh release to GitHub.
# Requires an authenticated `gh` CLI (browser/device login done by the user) or
# an existing GitHub remote plus `gh` auth. Never pass tokens on the command line.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="${1:-${GITHUB_REPO:-}}"
TAG="v0.4.0-dsh"
IPA="dist/Nexus-v0.4.0-dsh-unsigned.ipa"
SHA="$IPA.sha256"

if [ ! -f "$IPA" ] || [ ! -f "$SHA" ]; then
  echo "missing $IPA or $SHA; run scripts/build-nexus-ipa.sh first" >&2
  exit 1
fi
# Prefer a workspace-local gh CLI (dsh-mobile-app/tools/gh/bin/gh) when gh is not
# installed system-wide; the binary is not committed to this repository.
if ! command -v gh >/dev/null 2>&1; then
  LOCAL_GH_DIR="$(cd "$(dirname "$0")/../../tools/gh/bin" 2>/dev/null && pwd || true)"
  if [ -n "$LOCAL_GH_DIR" ] && [ -x "$LOCAL_GH_DIR/gh" ]; then
    export PATH="$LOCAL_GH_DIR:$PATH"
  fi
fi
command -v gh >/dev/null 2>&1 || { echo "gh CLI not installed. Run with PATH including dsh-mobile-app/tools/gh/bin, or install GitHub CLI and run 'gh auth login' first." >&2; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "gh is not authenticated. Run 'gh auth login' (user action), or export GH_TOKEN=... (do not share/commit it)." >&2; exit 1; }
if [ -z "$REPO" ]; then
  LOGIN="$(gh api user --jq .login 2>/dev/null || true)"
  if [ -n "$LOGIN" ]; then
    REPO="$LOGIN/nexus-dsh"
  else
    echo "usage: $0 <owner>/<repo>   (or set GITHUB_REPO; no authenticated gh user to derive <owner>)" >&2
    exit 2
  fi
fi
if ! printf '%s' "$REPO" | grep -Eq '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'; then
  echo "invalid repository '$REPO' (expected owner/repo)" >&2
  exit 2
fi
git rev-parse --git-dir >/dev/null 2>&1 || { echo "not a git repository" >&2; exit 1; }
if [ -n "$(git status --porcelain)" ]; then
  echo "working tree is not clean; commit changes before publishing:" >&2
  git status --short >&2
  exit 1
fi
# Refuse to publish obvious secrets accidentally added to the index.
if git ls-files | grep -Eiq '(^|/)(\.env|\.netrc|id_rsa|id_ed25519|.*\.p8|.*credential.*\.(json|yaml|yml))$'; then
  echo "refusing: secret-like file is tracked; remove it before publishing" >&2
  exit 1
fi

if ! gh repo view "$REPO" >/dev/null 2>&1; then
  echo "creating private repository $REPO ..."
  gh repo create "$REPO" --private --description "Nexus（天枢）iPhone App：原生 SwiftUI + WKWebView 承载完整 DSH 桌面版" --source=. --remote=origin
fi
if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/$REPO.git"
fi

HEAD_SHA="$(git rev-parse HEAD)"
git push -u origin HEAD:main
REMOTE_TAG_LINES="$(git ls-remote --tags origin "refs/tags/$TAG" "refs/tags/$TAG^{}")"
REMOTE_TAG_SHA="$(printf '%s\n' "$REMOTE_TAG_LINES" | awk -v peeled="refs/tags/$TAG^{}" '$2==peeled {print $1}' | head -1)"
if [ -z "$REMOTE_TAG_SHA" ]; then
  REMOTE_TAG_SHA="$(printf '%s\n' "$REMOTE_TAG_LINES" | awk -v plain="refs/tags/$TAG" '$2==plain {print $1}' | head -1)"
fi
if [ -n "$REMOTE_TAG_SHA" ] && [ "$REMOTE_TAG_SHA" != "$HEAD_SHA" ]; then
  echo "remote tag $TAG already exists at $REMOTE_TAG_SHA, not HEAD $HEAD_SHA; refusing to overwrite it. Bump the version or resolve it manually." >&2
  exit 1
fi
if [ -z "$REMOTE_TAG_SHA" ]; then
  # The tag is not on the remote yet: (re)point the local tag at the commit being released.
  git tag -f "$TAG" "$HEAD_SHA" >/dev/null
  git push origin "refs/tags/$TAG:refs/tags/$TAG"
fi

if gh release view "$TAG" --repo "$REPO" >/dev/null 2>&1; then
  gh release upload "$TAG" "$IPA" "$SHA" --repo "$REPO" --clobber
else
  gh release create "$TAG" "$IPA" "$SHA" --repo "$REPO" \
    --title "Nexus v0.4.0 · 完整 DSH 桌面版内嵌" \
    --notes-file RELEASE_NOTES.md
fi

echo "published: https://github.com/$REPO/releases/tag/$TAG"
