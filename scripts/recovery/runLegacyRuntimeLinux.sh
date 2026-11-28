#!/usr/bin/env bash
# New GitHub-hosted VM only. No production host, DB, keys or repository are
# mounted inside the runtime root. Public preparation is a separate phase.
set -euo pipefail
test "$#" -eq 4
work=$(realpath "$1")
nodehome=$(realpath "$2")
uid="$3"
gid="$4"
[[ "$work" == /home/runner/work/_temp/recovery-runtime-* ]]
[[ "$uid" =~ ^[0-9]+$ && "$gid" =~ ^[0-9]+$ ]]
test "$uid" -ne 0
test "$(id -u)" -eq 0
test -d "$work/prepared"
test -d "$work/install/node_modules"
test -f "$nodehome/bin/node"
root="$work/root"
test ! -e "$root"
mkdir -m 755 "$root"
mount --make-rprivate /
mount -t tmpfs -o size=256m,nosuid,nodev tmpfs "$root"
mkdir -p "$root"/{input,deps,node,usr/lib,lib,lib64,sbin,etc/secrets,var/data,out,home,proc,dev,tmp}
chmod 755 "$root" "$root/usr" "$root/usr/lib" "$root/lib" "$root/lib64" "$root/sbin" "$root/etc" "$root/var" "$root/proc" "$root/dev"
mount --bind "$work/prepared" "$root/input"
mount -o remount,bind,ro,nosuid,nodev "$root/input"
mount --bind "$work/install" "$root/deps"
mount -o remount,bind,ro,nosuid,nodev "$root/deps"
mount --bind "$nodehome" "$root/node"
mount -o remount,bind,ro,nosuid,nodev "$root/node"
# Copy only public runtime libraries, not /usr or the host filesystem wholesale.
copy_binary() {
  local bin="$1" target="$2" lib
  install -D -m 755 "$bin" "$root$target"
  while IFS= read -r lib; do
    test -f "$lib"
    if test ! -e "$root$lib"; then install -D -m 755 "$lib" "$root$lib"; fi
  done < <(ldd "$bin" | awk '/=> \/|^[[:space:]]*\// {for(i=1;i<=NF;i++) if($i ~ /^\//) print $i}' | sort -u)
}
copy_binary /usr/bin/setpriv /sbin/setpriv
# node itself is a read-only mount; copy its dynamic libraries only.
while IFS= read -r lib; do
  test -f "$lib"
  if test ! -e "$root$lib"; then install -D -m 755 "$lib" "$root$lib"; fi
done < <(ldd "$nodehome/bin/node" | awk '/=> \/|^[[:space:]]*\// {for(i=1;i<=NF;i++) if($i ~ /^\//) print $i}' | sort -u)
native="$work/install/node_modules/better-sqlite3/prebuilds/linux-x64.node"
test -f "$native"
while IFS= read -r lib; do
  test -f "$lib"
  if test ! -e "$root$lib"; then install -D -m 755 "$lib" "$root$lib"; fi
done < <(ldd "$native" | awk '/=> \/|^[[:space:]]*\// {for(i=1;i<=NF;i++) if($i ~ /^\//) print $i}' | sort -u)
find "$root/lib" "$root/lib64" "$root/usr" "$root/sbin" -type d -exec chmod 755 {} +
printf 'synthetic:x:%s:%s:synthetic:/home:/bin/false\n' "$uid" "$gid" > "$root/etc/passwd"
chmod 644 "$root/etc/passwd"
chown "$uid:$gid" "$root/var/data" "$root/etc/secrets" "$root/out" "$root/home" "$root/tmp"
chmod 700 "$root/var/data" "$root/etc/secrets" "$root/out" "$root/home" "$root/tmp"
touch "$root/dev/null" "$root/dev/urandom"
mount --bind /dev/null "$root/dev/null"
mount --bind /dev/urandom "$root/dev/urandom"
mount -t proc -o nosuid,nodev,noexec proc "$root/proc"
test "$(ip -o link show | wc -l)" -eq 1
ip -o link show lo >/dev/null
test -z "$(ip route show table all)"
test -z "$(ip -6 route show table all)"
# Loopback only, for synthetic HTTP; no external device or route exists.
ip link set lo up
test "$(ip -o link show | wc -l)" -eq 1
test -z "$(ip route show default)"
test ! -e "$root/home/runner"
test ! -e "$root/github/workspace"
test ! -e "$root/input/.git"
env -i PATH=/node/bin HOME=/home LANG=C.UTF-8 /usr/sbin/chroot "$root" /sbin/setpriv --reuid="$uid" --regid="$gid" --clear-groups --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all /node/bin/node -e '
const fs=require("fs");for(const p of ["/var/data","/etc/secrets","/out","/home","/tmp"]){fs.accessSync(p,fs.constants.R_OK|fs.constants.W_OK|fs.constants.X_OK);}
const fd=fs.openSync("/dev/null","w");fs.closeSync(fd);const r=fs.openSync("/dev/urandom","r");const b=Buffer.alloc(1);fs.readSync(r,b,0,1,null);fs.closeSync(r);
if(process.getuid()===0||process.version!=="v24.15.0")throw Error("RUNTIME_IDENTITY");console.log("ISOLATION_PREFLIGHT_PASS");'
account=ddf3ed8ce417de12a4f5ec50a6fa506ff1fb842d15d19b663f69a16d331372f4
gateway=7003bd4daea8b80efcd188dade1da0e29988e5e60ab9d80b457d58cbf2c81b8c
ulimit -t 120
ulimit -f 131072
set +e
env -i PATH=/node/bin HOME=/home LANG=C.UTF-8 \
  /usr/sbin/chroot "$root" /sbin/setpriv --reuid="$uid" --regid="$gid" --clear-groups \
  --no-new-privs --bounding-set=-all --inh-caps=-all --ambient-caps=-all \
  /node/bin/node --max-old-space-size=512 /input/legacyRuntimeSmoke.cjs \
  --account-package /input/account-source-package.json --account-artifact "$account" \
  --gateway-package /input/gateway-source-package.json --gateway-artifact "$gateway" \
  --dependencies-dir /deps/node_modules --fixture-root /var/data --report /out/runtime.json
status=$?
set -e
# Never follow a low-privilege output symlink from the host collection process.
"$nodehome/bin/node" - "$root/out/runtime.json" "$work/runtime-result.json" "$uid" "$gid" <<'COLLECT'
const fs=require('fs');const [src,dst,uid,gid]=process.argv.slice(2);
let fd;try{fd=fs.openSync(src,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW);}catch(e){if(e.code==='ENOENT')process.exit(0);throw Error('OUTPUT_BOUNDARY');}
try{const s=fs.fstatSync(fd);if(!s.isFile()||s.nlink!==1||s.uid!==Number(uid)||s.size>524288)throw Error('OUTPUT_BOUNDARY');
const b=Buffer.alloc(s.size);let at=0;while(at<b.length){const n=fs.readSync(fd,b,at,b.length-at,at);if(!n)throw Error('OUTPUT_PARTIAL');at+=n;}
JSON.parse(b.toString('utf8'));
if(/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-proj-|sk-admin-|github_pat_|C:[\\/]Users/i.test(b.toString()))throw Error('OUTPUT_REDACTION');
fs.writeFileSync(dst,b,{flag:'wx',mode:0o600});fs.chownSync(dst,Number(uid),Number(gid));
}finally{fs.closeSync(fd);}
COLLECT
printf 'RUNTIME_EXIT=%s\n' "$status"
exit "$status"
