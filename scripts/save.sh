#!/usr/bin/env bash
# Runs on GitHub only. Uploads a version, has GitHub vouch for it, checks that worked, and only then gives it its other names.
# usage: save.sh LOCAL-IMAGE try|tested FIRST-NAME [MORE-NAMES...]
set -euo pipefail
image=$1 state=$2 first=$3; shift 3
repo=ghcr.io/$(tr '[:upper:]' '[:lower:]' <<<"$OWNER")/jarvis-os
work=$(mktemp -d); trap 'sudo rm -rf "$work"' EXIT
sudo podman login ghcr.io -u "$OWNER" --password-stdin --authfile "$work/config.json" <<<"$REGISTRY_TOKEN"
sudo podman push --authfile "$work/config.json" --digestfile "$work/digest" "$image" "$repo:$first"
digest=$(sudo cat "$work/digest"); [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]]
cosign() { sudo podman run --rm --network host -v "$work:/w" -e DOCKER_CONFIG=/w -e HOME=/w --env-file "$work/pass" --entrypoint cosign localhost/jarvis-os:new "$@"; }
(umask 077; printf '%s=%s\n' ACTIONS_ID_TOKEN_REQUEST_URL "$ACTIONS_ID_TOKEN_REQUEST_URL" ACTIONS_ID_TOKEN_REQUEST_TOKEN "$ACTIONS_ID_TOKEN_REQUEST_TOKEN" > "$work/pass")   # deleted when this ends
cosign sign --yes -a "state=$state" "$repo@$digest"
cosign verify "$repo@$digest" -a "state=$state" --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  --certificate-identity "https://github.com/$GITHUB_REPOSITORY/.github/workflows/build.yml@$GITHUB_REF" >/dev/null
for name in "$@"; do sudo skopeo copy -q --preserve-digests --authfile "$work/config.json" "docker://$repo@$digest" "docker://$repo:$name"; done
for name in "$first" "$@"; do [ "$(sudo skopeo inspect --authfile "$work/config.json" --no-tags --format '{{.Digest}}' "docker://$repo:$name")" = "$digest" ]; done
echo "Saved and vouched for as $state: $repo@$digest"
