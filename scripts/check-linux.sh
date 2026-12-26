#!/usr/bin/env bash
# Inspect both packages as data. Never install a package or start its bundled programs here.
set -euo pipefail
export LC_ALL=C
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
base="Sable-$version-linux"
out="${1:-release-linux}"
deb="$out/$base-amd64.deb"
image="$out/$base-x86_64.AppImage"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT

test "$(dpkg-deb -f "$deb" Package)" = sable
test "$(dpkg-deb -f "$deb" Architecture)" = amd64
test "$(dpkg-deb -f "$deb" Version)" = "$version"
dpkg-deb -R "$deb" "$tmp/deb"
app="$tmp/deb/opt/Sable"
desktop="$tmp/deb/usr/share/applications/sable.desktop"
desktop-file-validate "$desktop"
grep -Fxq 'Exec=/opt/Sable/sable %U' "$desktop"
grep -Fxq 'Icon=sable' "$desktop"
test -s "$tmp/deb/usr/share/icons/hicolor/512x512/apps/sable.png"
grep -Fq '/etc/apparmor.d/sable' "$tmp/deb/DEBIAN/postinst"
grep -Fq '"/opt/Sable/sable"' "$app/resources/apparmor-profile"
if command -v apparmor_parser >/dev/null && test -f /etc/apparmor.d/abi/4.0; then
  apparmor_parser --skip-kernel-load --skip-cache "$app/resources/apparmor-profile"
fi
for bin in "$app/sable" "$app/resources/claude/claude"; do
  test -x "$bin"
  file "$bin" | grep -q 'ELF 64-bit .*x86-64'
done
test -s "$app/resources/app.asar"
test -x "$image"
# Type 2 AppImages append SquashFS after the runtime's ELF section headers.
offset=$(python3 - "$image" <<'PY'
import struct, sys
with open(sys.argv[1], 'rb') as f:
    h = f.read(64)
    if h[:6] != b'\x7fELF\x02\x01' or h[8:11] != b'AI\x02':
        sys.exit('Expected an ELF64 type 2 AppImage')
    size, count = struct.unpack_from('<HH', h, 58)
    print(struct.unpack_from('<Q', h, 40)[0] + size * count)
PY
)
squash() { unsquashfs -offset "$offset" "$1" "$image" "${@:2}"; }
squash -ll > "$tmp/contents"
for bin in AppRun sable resources/claude/claude; do
  grep -Eq "^-..x.* squashfs-root/$bin$" "$tmp/contents"
done
squash -cat AppRun | cmp - build/AppRun
squash -cat sable.desktop > "$tmp/sable.desktop"
desktop-file-validate "$tmp/sable.desktop"
grep -Fxq 'Exec=AppRun %U' "$tmp/sable.desktop"
grep -Fq 'squashfs-root/usr/share/icons/hicolor/512x512/apps/sable.png' "$tmp/contents"
for file in sable resources/app.asar resources/claude/claude; do
  squash -cat "$file" | cmp - "$app/$file"
done
(cd "$out" && sha256sum "$base-amd64.deb" "$base-x86_64.AppImage" > SHA256SUMS && sha256sum -c SHA256SUMS)
