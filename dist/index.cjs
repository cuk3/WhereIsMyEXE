/*!
MIT License

Copyright (c) 2026 cuk3

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
"use strict";

// src/action/index.ts
var import_node_fs = require("node:fs");

// src/action/sync.ts
var import_node_crypto = require("node:crypto");

// src/core/targets.ts
var platforms = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS"
};
var archives = ["zip", "tar.gz", "tar.xz", "tar.bz2", "tar.zst", "tgz"];
var formats = {
  windows: ["exe", "msi", "msix", "zip"],
  macos: ["dmg", "pkg", ...archives],
  linux: ["appimage", "deb", "rpm", "flatpak", "flatpakref", "pkg.tar.zst", ...archives],
  android: ["apk", "zip"],
  ios: ["ipa", "zip"]
};
var architectures = {
  windows: ["x64", "arm64", "x86", "universal", "generic"],
  macos: ["arm64", "x64", "universal", "generic"],
  linux: ["x64", "arm64", "x86", "armv7", "riscv64", "universal", "generic"],
  android: ["arm64", "armv7", "x64", "x86", "universal", "generic"],
  ios: ["arm64", "universal", "generic"]
};
var systems = Object.keys(platforms);
function supports(p, a, f) {
  return Object.hasOwn(platforms, p) && architectures[p].includes(a) && formats[p].includes(f);
}
var slot = (t) => t.platform ? [t.platform, t.arch, t.format.replaceAll(".", "-")].join("-") : t.arch;
var formatName = (f) => ({
  appimage: "AppImage",
  flatpak: "Flatpak",
  flatpakref: "Flatpakref"
})[f.format] || (f.format.includes(".") ? f.format : f.format.toUpperCase());
function archName(f) {
  if (f.platform === "macos" && f.arch === "x64") return "Intel";
  if (f.platform === "macos" && f.arch === "arm64") return "Apple Silicon";
  return {
    x64: "x64",
    x86: "x86",
    arm64: "ARM64",
    armv7: "ARMv7",
    riscv64: "RISC-V 64",
    universal: "Universal",
    generic: ""
  }[f.arch];
}
var platformName = (f) => platforms[f.platform || "windows"];
var isCLI = (f) => /(?:^|[^a-z0-9])cli(?:$|[^a-z0-9])/i.test(f.name || "");
var targetName = (f) => [platformName(f), archName(f), isCLI(f) ? "CLI" : ""].filter(Boolean).join(" ");
var iconName = (p) => p === "windows" ? "win" : p;
var slots = /* @__PURE__ */ new Set(["windows-x64", "windows-arm64"]);
for (const platform of systems)
  for (const arch of architectures[platform])
    for (const format of formats[platform]) slots.add(slot({ platform, arch, format }));
function managedPath(path) {
  const name = /^whereismyexe\/([a-z0-9-]+)\.svg$/.exec(path)?.[1];
  return !!name && slots.has(name.replace(/-dark$/, ""));
}
var aliases = {
  x64: ["x64", "amd64", "x86_64", "x86-64", "x8664", "win64", "64-bit", "intel", "intel64"],
  arm64: [
    "arm64",
    "aarch64",
    "arm64e",
    "arm-64",
    "arm_64",
    "arm64-v8a",
    "arm64v8",
    "arm64v8a",
    "apple-silicon",
    "applesilicon"
  ],
  x86: ["x86", "ia32", "i386", "i486", "i586", "i686", "win32", "32-bit"],
  armv7: ["armv7", "armv7l", "armv7a", "armeabi-v7a", "armhf", "arm32v7"],
  riscv64: ["riscv64", "riscv-64"],
  universal: ["universal", "universal2", "noarch", "any", "all"],
  generic: [""]
};
var suffixes = [...new Set(Object.values(formats).flat())].sort((a, b) => b.length - a.length);
function inspectName(n) {
  const format = suffixes.find((fmt) => n.endsWith("." + fmt));
  if (!format) return { reason: "format" };
  const stem = n.slice(0, -format.length - 1);
  const parts = stem.replace(/x86[-_]64/g, "x64").replace(
    /(?:^|[^a-z0-9])(linux|windows|win)[-_]?(32|64)(?=$|[^a-z0-9])/g,
    (_, os2, bits) => os2 === "win" && bits === "32" ? "-win32" : "-" + os2 + "-x" + (bits === "32" ? "86" : "64")
  ).replace(/arm[-_]64/g, "arm64").replace(/apple[-_.]silicon/g, "applesilicon").replace(/armeabi[-_]v7a/g, "android-armv7").replace(/riscv-64/g, "riscv64").replace(/(32|64)[-_]bit/g, "$1bit").replace(
    /(?:^|[^a-z0-9])(windows|win|macos|linux|android|darwin|osx)(x64|x86|amd64|arm64|aarch64|armv7)(?=$|[^a-z0-9])/g,
    "-$1-$2"
  ).split(/[^a-z0-9]+/);
  const has = (re) => parts.some((t) => re.test(t));
  if (has(
    /^(source|src|sources|debug|symbols?|pdbs?|policy|grouppolicy\w*|checksum\w*|sha\d+|signature|update|updater|delta|sdk|uninstall\w*|unins\d+|patch|headers|sbom|tools|drivers?|resources|locales?|langpacks?|updates?|dsyms?)$/
  ))
    return { reason: "aux" };
  if (has(/^(freebsd|openbsd|netbsd|dragonfly|solaris|illumos|watchos|tvos|aix|haiku|wasm\w*)$/))
    return { reason: "os" };
  const os = /* @__PURE__ */ new Set();
  if (has(/^(win|win32|win64|windows|winnt|mingw32|mingw64|msvc)$/)) os.add("windows");
  if (has(/^(darwin|osx|macosx?|mac|applesilicon)$/)) os.add("macos");
  if (has(/^(android|armeabi|v8a|arm64v8a?|arm32v7)$/)) os.add("android");
  if (has(/^(ios|iphoneos|ipados)$/)) os.add("ios");
  if (has(/^(linux|ubuntu\d*|debian\d*|musl|alpine|fedora|centos|suse|appimage)$/) && !(os.has("android") && has(/^linux$/)))
    os.add("linux");
  const candidates = systems.filter((p) => formats[p].includes(format));
  if (candidates.length === 1) os.add(candidates[0]);
  if (os.size > 1) return { reason: "conflict" };
  const platform = [...os][0];
  if (platform && !candidates.includes(platform)) return { reason: "os" };
  if (has(/^(arm32|armv[4568]\w*|armel|ppc\w*|s390\w*|mips\w*|loong\w*|sparc\w*|riscv32|ia64|arm)$/))
    return { reason: "arch" };
  const cpus = [];
  if (has(/^(x64|x8664|amd64|win64|64bit|intel64|intel)$/)) cpus.push("x64");
  if (has(/^(arm64|arm64e|aarch64|arm64v8a?|applesilicon)$/)) cpus.push("arm64");
  if (has(/^(x86|ia32|i[3-6]86|32bit)$/)) cpus.push("x86");
  if (has(/^(armv7[al]?|armhf|arm32v7)$/)) cpus.push("armv7");
  if (has(/^riscv64$/)) cpus.push("riscv64");
  if (has(/^(universal2?|noarch)$/) || /[-_.](all|any)$/.test(stem)) cpus.push("universal");
  if (!cpus.length && has(/^win32$/)) cpus.push("x86");
  if (cpus.length > 1) return { reason: "conflict" };
  const arch = cpus[0] || "generic";
  if (!candidates.some((p) => (!platform || p === platform) && supports(p, arch, format)))
    return { reason: "arch" };
  return { platform, arch, format, archive: archives.includes(format) };
}

// src/core/release.ts
var Failure = class extends Error {
  code;
  constructor(code, info) {
    super(info);
    this.code = code;
  }
};
function fail(code, info) {
  throw new Failure(code, info);
}
var safeText = (t) => typeof t === "string" && !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069\\]/.test(t);
function repository(input) {
  const bad = () => fail("BAD_URL", "Use https://github.com/owner/repo or owner/repo");
  let text = input.trim();
  if (!safeText(text) || text.length > 2048 || /\/\.\.?\//.test(text)) return bad();
  if (!/^https:\/\//i.test(text)) text = "https://github.com/" + text;
  let u;
  try {
    u = new URL(text);
  } catch {
    return bad();
  }
  if (u.origin !== "https://github.com" || u.username || u.password) return bad();
  const m = u.pathname.match(
    /^\/([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,104})(?:\/releases(?:\/latest|\/tag\/(.+?))?)?\/?$/
  );
  if (!m) return bad();
  const project = m[2].replace(/\.git$/i, "");
  if (!project || /^\.+$/.test(project) || project.length > 100) return bad();
  let tag = "";
  try {
    tag = decodeURIComponent(m[3] || "");
  } catch {
    return bad();
  }
  if (!safeText(tag) || tag.length > 255 || tag.split("/").some((s) => s === "." || s === "..")) return bad();
  return { repo: m[1] + "/" + project, tag };
}
function belongs(repo, tag, a) {
  try {
    const u = new URL(a.browser_download_url);
    const base = "/" + repo + "/releases/download/";
    if (u.origin !== "https://github.com" || u.username || u.password || u.search || u.hash || !u.pathname.startsWith(base))
      return false;
    const path = u.pathname.slice(base.length), i = path.lastIndexOf("/");
    return i > 0 && decodeURIComponent(path.slice(0, i)) === tag && decodeURIComponent(path.slice(i + 1)) === a.name && safeText(a.name) && !a.name.includes("/") && a.name.length <= 255 && a.browser_download_url === u.href;
  } catch {
    return false;
  }
}
var version = (tag) => tag.replace(/^v(?=\d)/i, "");
function infer(name, tag) {
  const v = version(tag);
  if (!/\d/.test(v) || /[{}]/.test(v)) return name;
  for (const key of /* @__PURE__ */ new Set([tag, v])) {
    const i = name.indexOf(key);
    if (i < 0 || name.lastIndexOf(key) !== i || /\d/.test(name[i - 1] || "") || /\d/.test(name[i + key.length] || ""))
      continue;
    if (!/[.]/.test(key) && key === v) continue;
    return name.slice(0, i) + (key !== v ? "{tag}" : "{version}") + name.slice(i + key.length);
  }
  return name;
}
function matches(rule, tag, name) {
  return aliases[rule.arch].some((arch) => {
    const rendered = rule.pattern.replace(
      /\{(tag|version|arch)\}/g,
      (_, key) => key === "tag" ? tag : key === "arch" ? arch : version(tag)
    );
    return rendered.toLowerCase() === name.toLowerCase();
  });
}
function analyze(repo, r) {
  if (!r || !r.tag_name || !safeText(r.tag_name) || !Array.isArray(r.assets))
    fail("NO_RELEASE", "Invalid release metadata");
  return r.assets.map((a) => {
    const name = a.name, n = name.toLowerCase();
    const skip = (reason) => ({ name, reason });
    if (!Number.isSafeInteger(a.id) || a.id <= 0 || a.state !== "uploaded" || !Number.isSafeInteger(a.size) || a.size <= 0)
      return skip("upload");
    if (!belongs(repo, r.tag_name, a)) return skip("url");
    const detected = inspectName(n);
    if (!detected.format) return skip(detected.reason);
    const { platform, arch, format, archive } = detected;
    const user = (!platform || platform === "windows") && /usersetup|per[-_.]?user|(?:^|[-_.])user(?:[-_.]|$)/.test(n);
    const machine = (!platform || platform === "windows") && /machinesetup|machine[-_.]?wide|all[-_.]?users?|systemsetup|(?:^|[-_.])(system|machine)(?:[-_.]|$)/.test(
      n
    );
    if (user && machine) return skip("conflict");
    const scope2 = user ? "user" : machine || /^powerToysSetup-/i.test(name) ? "machine" : "file";
    const portable = /portable|\.7z\.exe$/.test(n);
    const file = {
      platform,
      arch,
      format,
      scope: scope2,
      kind: portable ? "portable" : archive ? "archive" : "installer",
      pattern: infer(name, r.tag_name),
      name,
      url: a.browser_download_url,
      id: a.id,
      size: a.size
    };
    if (!platform) return { ...skip("zip"), manual: true, file };
    if (arch === "generic") return { ...skip("unknown"), manual: true, file };
    return { name, file };
  });
}
function resolve(repo, buttons, r) {
  if (r.draft || r.prerelease) fail("NO_RELEASE", "Expected stable Latest release");
  const rows = analyze(repo, r), used = /* @__PURE__ */ new Set();
  return buttons.map((b) => {
    const hits = rows.filter((t) => t.file && matches(b, r.tag_name, t.name));
    if (hits.length !== 1)
      fail(
        hits.length ? "AMBIGUOUS" : "MISSING_ASSET",
        slot(b) + " · " + b.pattern + " · matches: " + hits.length
      );
    const { file: f } = hits[0];
    if (!f || used.has(f.id) || f.platform && f.platform !== (b.platform || "windows") || f.arch !== "generic" && f.arch !== b.arch || b.format !== f.format || b.scope !== f.scope || b.kind !== f.kind)
      fail("AMBIGUOUS", "Review rule for " + slot(b));
    used.add(f.id);
    const picked = { ...f, ...b };
    if (!b.platform) delete picked.platform;
    return picked;
  });
}

// src/core/config.ts
var CFG = ".github/whereismyexe.json";
var PNG = ".github/whereismyexe-icon.png";
var README = "README.md";
var styles = ["native", "fluent", "minimal", "retro", "terminal", "custom"];
function valid(value, field) {
  if (!value) fail("BAD_CONFIG", "Check " + field + " in " + CFG);
}
function keys(obj, required, optional = []) {
  valid(obj && typeof obj === "object" && !Array.isArray(obj), "object");
  for (const k of required) valid(Object.hasOwn(obj, k), k);
  valid(
    Object.keys(obj).every((k) => required.includes(k) || optional.includes(k)),
    "unexpected property"
  );
}
var int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
function config(c, repo, mode) {
  keys(
    c,
    [
      "schemaVersion",
      "repository",
      "release",
      "mode",
      "readme",
      "style",
      "language",
      "primary",
      "showSize",
      "showVersion",
      "showIcon",
      "buttons"
    ],
    ["custom"]
  );
  valid(
    [1, 2].includes(c.schemaVersion) && c.readme === README && c.release === "latest-stable",
    "schemaVersion/readme/release"
  );
  valid(c.repository === repo && repository(repo).repo === repo, "repository");
  valid(["pr", "commit"].includes(c.mode) && (!mode || mode === c.mode), "mode");
  valid(styles.includes(c.style) && ["en", "ru"].includes(c.language), "style/language");
  for (const k of ["showSize", "showIcon", "showVersion"]) valid(typeof c[k] === "boolean", k);
  const multi = c.schemaVersion === 2;
  valid(Array.isArray(c.buttons) && int(c.buttons.length, 1, multi ? 32 : 2), "buttons");
  const seen = /* @__PURE__ */ new Set();
  for (const b of c.buttons) {
    keys(b, ["arch", "format", "kind", "scope", "pattern", ...multi ? ["platform"] : []]);
    valid(
      multi ? typeof b.platform === "string" && supports(b.platform, b.arch, b.format) : ["x64", "arm64"].includes(b.arch) && ["exe", "zip", "msi"].includes(b.format),
      "platform/arch/format"
    );
    valid(!seen.has(slot(b)), "duplicate button");
    seen.add(slot(b));
    valid(
      ["installer", "portable", "archive"].includes(b.kind) && ["file", "user", "machine"].includes(b.scope),
      "file attributes"
    );
    valid(
      safeText(b.pattern) && b.pattern.length <= 300 && b.pattern.toLowerCase().endsWith("." + b.format) && !/[{}/*?]/.test(b.pattern.replace(/\{(tag|arch|version)\}/g, "")),
      "pattern"
    );
  }
  if (!multi)
    valid(
      new Set(c.buttons.map((b) => [b.kind, b.format, b.scope].join("/"))).size === 1,
      "file family"
    );
  valid(c.primary === "none" || seen.has(c.primary), "primary");
  valid(c.style === "custom" || !Object.hasOwn(c, "custom"), "custom");
  if (c.style === "custom") {
    const v = c.custom;
    keys(v, ["color", "logo", "width", "height", "radius", "shape"], ["iconPath"]);
    valid(
      ["card", "line", "badge"].includes(v.shape) && int(v.width, 240, 350) && int(v.height, v.shape === "badge" ? 30 : 48, 90) && int(v.radius, 0, Math.floor(v.height / 2)),
      "dimensions"
    );
    valid(typeof v.color === "string" && /^#[a-fA-F0-9]{6}$/.test(v.color), "color");
    valid(
      ["win", "dl", "git", "box", "upload"].includes(v.logo) && (v.logo === "upload" ? v.iconPath === PNG : v.iconPath === void 0),
      "logo/iconPath"
    );
  }
  return c;
}
function checkPNG(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  valid(
    bytes.length <= 262144 && bytes.length > 48 && dv.getUint32(0) === 2303741511 && dv.getUint32(4) === 218765834,
    "PNG signature"
  );
  valid(
    dv.getUint32(8) === 13 && dv.getUint32(12) === 1229472850 && int(dv.getUint32(16), 1, 1024) && int(dv.getUint32(20), 1, 1024),
    "PNG dimensions"
  );
  let data = 0;
  for (let i = 8; i + 12 <= bytes.length; ) {
    const len = dv.getUint32(i), end = i + 8 + len, kind = dv.getUint32(i + 4);
    valid(end + 4 <= bytes.length, "PNG chunk");
    let crc = -1;
    for (let j = i + 4; j < end; j++) {
      crc ^= bytes[j];
      for (let bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ (crc & 1 ? 3988292384 : 0);
    }
    valid(~crc >>> 0 === dv.getUint32(end), "PNG checksum");
    if (kind === 1229209940) data += len;
    if (kind === 1229278788) {
      valid(data > 0 && len === 0 && end + 4 === bytes.length, "PNG end");
      return;
    }
    i = end + 4;
  }
  fail("BAD_CONFIG", "Incomplete PNG");
}

// src/core/icons.js
var paths = {
  macos: "M6 4h12q2 0 2 2v10H4V6q0-2 2-2ZM4 16l-2 3q0 1 1 1h18q1 0 1-1l-2-3M10 16v1h4v-1",
  linux: "M6.5 18C4 15 7 12 7 9V7a5 5 0 0 1 10 0v2c0 3 3 6 .5 9M9 7h.15M15 7h.15M10 9l2 1 2-1M8 13q-2 6 4 6t4-6M7 17l-4 3 6 1 1-2M17 17l4 3-6 1-1-2",
  android: "M3 17q0-10 9-10t9 10ZM8 8 5 3M16 8l3-5M8 13h.1M16 13h.1M6 20h12",
  ios: "M8 2h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3V5q0-3 3-3ZM10 5h4M10 19h4",
  sliders: "M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z",
  compare: "M3 4h7v16H3zM14 4h7v16h-7z",
  upload: "M4 16v4h16v-4M12 16V4M6 10l6-6 6 6",
  out: "M6 18 18 6M7 6h11v11",
  box: "M12 2 2.8 7v10L12 22l9.2-5V7L12 2Zm0 10L2.8 7M12 12l9.2-5M12 12v10M7.4 4.5l9.2 5",
  copy: "M9 9h12v12H9zM15 5V3H3v12h2",
  reset: "M3 11a9 9 0 1 1 2 7M3 4v7h7",
  check: "m5 12 4 4L19 6",
  tag: "M3 3h9l9 9-9 9-9-9zM8 8h.1",
  dl: "M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5",
  right: "m9 6 6 6-6 6",
  palette: "M12 2a10 10 0 0 0 0 20c2.4 0 2.7-2 2-3.1-1.6-2 .2-4 2-4h2a4 4 0 0 0 4-4C22 6 17 2 12 2ZM7 11h.2M10 7h.2M15 7h.2M18 11h.2",
  eye: "M2 12Q12 -4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  code: "m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5M18.5 18.5 20 20M4 20l1.5-1.5M18.5 5.5 20 4",
  moon: "M20 15A9 9 0 0 1 9 3a9.5 9.5 0 1 0 11 12Z",
  expand: "M9 4H4v5m11-5h5v5M9 20H4v-5m11 5h5v-5",
  shrink: "M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5",
  book: "M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  link: "M9 15l6-6m-5 9-2 2a4.25 4.25 0 1 1-6-6l4-4a4.3 4.3 0 0 1 6 0m2-4 2-2a4.25 4.25 0 1 1 6 6l-4 4a4.3 4.3 0 0 1-6 0",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 1.7M12 17h.1",
  close: "M5 5l14 14m0-14L5 19",
  win: "M1 1h10v10H1zM13 1h10v10H13zM1 13h10v10H1zM13 13h10v10H13z",
  git: "M5 8.82v6.36a3.5 3.5 0 1 0 2 0V15c0-2 2-2.5 5.7-2.5 4 0 6.3-1.11 6.3-4a3.5 3.5 0 1 0-2-.2c0 1.65-1.7 2.2-4.3 2.2-2.55 0-4.3.15-5.7.88V8.82a3.5 3.5 0 1 0-2 0ZM6 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3Zm12-.3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3ZM6 17a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3Z"
};

// src/core/themes.js
function size(f) {
  if (!f.size) return "";
  if (f.size < 1e3) return f.size + " B";
  if (f.size < 1e5) return Math.round(f.size / 1e3) + " KB";
  return f.size >= 1e9 ? (f.size / 1e9).toFixed(2) + " GB" : (f.size / 1e6).toFixed(1) + " MB";
}
function scope(f, language) {
  return f.scope === "file" ? "" : language === "ru" ? f.scope === "user" ? "Для текущего пользователя" : "Для всех пользователей" : f.scope === "user" ? "Per user" : "All users";
}
var xml = (str) => String(str).replace(
  /[&<>"']/g,
  (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[ch]
);
var sans = "-apple-system, BlinkMacSystemFont, Segoe UI, Arial, sans-serif";
var mono = "Consolas, Menlo, Liberation Mono, Courier New, monospace";
function luminance(c) {
  return c.slice(1).match(/../g).map((x) => parseInt(x, 16) / 255).reduce(
    (a, v, i) => a + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    0
  );
}
var contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
var onColor = (hex) => luminance(hex) > 0.179 ? "#000000" : "#ffffff";
function tintToContrast(color, background, target = 4.5) {
  const n = onColor(background) === "#000000" ? 0 : 255;
  for (let i = 0; i < 20; i++) {
    const adjusted = "#" + color.slice(1).match(/../g).map(
      (pair) => Math.round(parseInt(pair, 16) * (20 - i) / 20 + n * i / 20).toString(16).padStart(2, "0")
    ).join("");
    if (contrast(adjusted, background) >= target) return adjusted;
  }
  return onColor(background);
}
function make(f, style, mode, state, count) {
  const cli = isCLI(f);
  const key = slot(f);
  if (cli && !f.platform) f = { ...f, platform: "windows" };
  const s = state, dark = mode === "dark", ru = s.lang === "ru", arch = archName(f);
  const title = targetName(f), down = ru ? "Скачать" : "Download", bytes = size(f), showSize = s.size && !!f.size;
  const txtSize = showSize ? " · " + bytes : "", fileType = f.platform ? formatName(f) : f.name.toLowerCase().endsWith(".msi") ? "MSI" : f.name.toLowerCase().endsWith(".zip") ? "ZIP" : "EXE";
  const alt = down + " " + title + " (" + fileType + ")" + txtSize + (scope(f, s.lang) ? " — " + scope(f, s.lang) : "");
  const withIcon = s.icon, regular = dark ? "#f0f6fc" : "#1f2328", muted = dark ? "#a1abb7" : "#535d69", paper = dark ? "#0d1117" : "#ffffff";
  let w, h, p = [], defs = [];
  const box = (x, y, bw, bh, r, fill, stroke = "none", sw = 1) => p.push(
    '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + bh + '" rx="' + r + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>'
  );
  const line = (d, fill, stroke = "none", sw = 1, extra = "") => p.push(
    '<path d="' + d + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" ' + extra + "/>"
  );
  function textAt(x, y, str, font, weight, color, anchor = "start", face = sans, limit = 0) {
    const expected = str.length * font * (face === mono ? 0.61 : 0.56);
    const fit = limit && expected > limit ? ' textLength="' + limit + '" lengthAdjust="spacingAndGlyphs"' : "";
    p.push(
      '<text x="' + x + '" y="' + y + '" font-family="' + face + '" font-size="' + font + '" font-weight="' + weight + '" text-anchor="' + anchor + '" fill="' + color + '"' + fit + ">" + xml(str) + "</text>"
    );
  }
  function glyph(k, x, y, px, c) {
    if (k === "win" && f.platform) k = iconName(f.platform);
    if (k === "none") return;
    if (k === "upload") {
      if (s.image)
        p.push(
          '<image x="' + x + '" y="' + y + '" width="' + px + '" height="' + px + '" preserveAspectRatio="xMidYMid meet" xlink:href="' + s.image + '"/>'
        );
      return;
    }
    const filled = k === "win" || k === "git";
    line(
      paths[k],
      filled ? c : "none",
      filled ? "none" : c,
      filled ? 0 : 2,
      'transform="translate(' + x + " " + y + ") scale(" + px / 24 + ')" stroke-linecap="round" stroke-linejoin="round"'
    );
  }
  function grad(id2, c1, c2, across = 0) {
    defs.push(
      '<linearGradient id="' + id2 + '" x1="0" y1="0" x2="' + across + '" y2="1"><stop stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>'
    );
    return "url(#" + id2 + ")";
  }
  if (style === "native") {
    const primary = count === 1 ? s.prefer !== "none" : key === s.prefer;
    const bg = primary ? dark ? "#238636" : "#1f883d" : dark ? "#212830" : "#f6f8fa";
    const outline = primary ? dark ? "#34a24b" : "#1a7536" : dark ? "#3d444d" : "#d1d9e0";
    const fg = primary ? "#ffffff" : regular;
    if (f.platform) {
      w = 264;
      h = 56;
      box(0.5, 1.5, w - 1, h - 2, 8, dark ? "#010409" : "#e6e8eb");
      box(0.5, 0.5, w - 1, h - 2, 8, bg, outline);
      if (withIcon) glyph("win", 15, 16, 23, fg);
      const x = withIcon ? 50 : 16;
      textAt(x, 23, title, 15, 600, fg, "start", sans, w - x - 44);
      textAt(
        x,
        41,
        down + " " + fileType + txtSize,
        12,
        400,
        primary ? "#ffffff" : muted,
        "start",
        sans,
        w - x - 44
      );
      glyph("dl", w - 34, 18, 18, fg);
    } else {
      const start = withIcon ? 39 : 16;
      const label = down + (withIcon ? " " : " Windows ") + arch;
      const central = (ru ? 58 : 71) + 51 + (withIcon ? 0 : 64);
      const counter = showSize ? Math.max(73, bytes.length * 7 + 17) : 0;
      w = start + central + (showSize ? counter + 9 : 0) + 14;
      h = 39;
      box(0.5, 1.5, w - 1, h - 2, 7, dark ? "#010409" : "#e6e8eb");
      box(0.5, 0.5, w - 1, h - 2, 7, bg, outline);
      if (withIcon) glyph("win", 14, 11, 16, fg);
      textAt(start + central / 2, 24, label, 14, 600, fg, "middle");
      if (showSize) {
        const x = w - 13 - counter;
        box(
          x,
          8.5,
          counter,
          21,
          10.5,
          primary ? dark ? "#1a6631" : "#176a30" : dark ? "#343c46" : "#e6e9ed"
        );
        textAt(x + counter / 2, 23.5, bytes, 12, 500, fg, "middle");
      }
    }
  } else if (style === "fluent") {
    w = f.platform ? 280 : withIcon ? 267 : 225;
    h = 66;
    const blue = dark ? "#77ceff" : "#0067be";
    box(1, 2, w - 2, h - 2.5, 10, dark ? "#05090e" : "#d5e0ed");
    box(
      0.6,
      0.6,
      w - 1.2,
      h - 3,
      10,
      grad("surface", dark ? "#283443" : "#f4faff", dark ? "#1a2431" : "#e2f0ff", 1),
      dark ? "#3a526a" : "#c3d8ef",
      1.2
    );
    if (withIcon && f.platform && f.platform !== "windows") glyph("win", 16, 17, 31, blue);
    else if (withIcon) {
      const tile = [
        ["#4cd5ff", "#1488ed"],
        ["#54bdff", "#0274e5"],
        ["#1da5f2", "#006be2"],
        ["#1886ed", "#084dc4"]
      ];
      tile.forEach(
        ([a, b], n) => box(16 + n % 2 * 16, 17 + Math.floor(n / 2) * 16, 14.4, 14.4, 1.2, grad("pane" + n, a, b, 1))
      );
    }
    textAt(
      withIcon ? 60 : 17,
      28,
      title,
      16,
      600,
      dark ? "#f0f6ff" : "#11253a",
      "start",
      sans,
      f.platform ? 166 : 0
    );
    textAt(
      withIcon ? 60 : 17,
      47,
      down + " " + fileType + txtSize,
      12,
      400,
      dark ? "#c3d5e4" : "#3e5a75",
      "start",
      sans,
      f.platform ? 166 : 0
    );
    box(w - 47, 16, 33, 33, 7, blue);
    glyph("dl", w - 40, 22.5, 19, dark ? "#061d31" : "white");
  } else if (style === "minimal") {
    w = f.platform ? 280 : (withIcon ? 193 : 170) + (showSize ? 84 : 0);
    h = 44;
    box(0.5, 0.5, w - 1, h - 1, 22, paper, dark ? "#56616e" : "#bac3cf");
    if (withIcon) glyph("win", 18, 14.5, 15, regular);
    if (f.platform) {
      const x = withIcon ? 43 : 20;
      textAt(
        x,
        27,
        title,
        13,
        600,
        regular,
        "start",
        sans,
        Math.min(129, w - x - 52 - Math.min(108, (fileType.length + txtSize.length) * 6.5))
      );
      textAt(w - 42, 27, fileType + txtSize, 11.5, 400, muted, "end", sans, 108);
    } else textAt(withIcon ? 43 : 20, 27, title, 14, 500, regular);
    if (!f.platform && showSize) textAt(w - 47, 27, bytes, 13, 400, muted, "end");
    line(
      "M" + (w - 25) + " 14v15m-6-6 6 6 6-6",
      "none",
      regular,
      1.65,
      'stroke-linecap="round" stroke-linejoin="round"'
    );
  } else if (style === "retro") {
    w = f.platform ? 280 : withIcon ? 264 : 224;
    h = 60;
    const face = "Tahoma, Verdana, Arial, sans-serif";
    p.push('<g shape-rendering="crispEdges">');
    box(0, 0, w, h, 0, "#000000");
    box(0, 0, w - 2, h - 2, 0, "#ffffff");
    box(2, 2, w - 4, h - 4, 0, "#808080");
    box(2, 2, w - 6, h - 6, 0, "#c0c0c0");
    box(4, 4, w - 8, h - 8, 0, "#c0c0c0");
    p.push(
      '<rect x="7" y="7" width="' + (w - 16) + '" height="' + (h - 16) + '" fill="none" stroke="#363636" stroke-dasharray="1 2"/>'
    );
    if (withIcon && f.platform && f.platform !== "windows") glyph("win", 17, 15, 29, "#000080");
    else if (withIcon) {
      p.push('<g transform="translate(16 14) scale(2)">');
      line("M0 0h14v1h1v1h1v14H0Z", "#101018");
      line("M1 1h12v1h1v1h1v12H1Z", "#000080");
      box(3, 1, 9, 5, 0, "#bdbdc7");
      box(8, 1, 2, 4, 0, "#15152b");
      box(3, 8, 10, 7, 0, "#fff");
      box(4, 9, 2, 2, 0, "#df2929");
      box(6, 9, 2, 2, 0, "#008035");
      box(4, 11, 2, 2, 0, "#193ede");
      box(6, 11, 2, 2, 0, "#ffc500");
      box(9, 10, 3, 1, 0, "#969699");
      box(9, 12, 3, 1, 0, "#969699");
      p.push("</g>");
    }
    const arrowX = w - 37;
    line("M" + arrowX + " 21h7v9h5l-8.5 9-8.5-9h5Z", "#000080");
    p.push("</g>");
    textAt(withIcon ? 60 : 19, 27, title, 15, 700, "#050505", "start", face, cli ? 164 : 0);
    textAt(
      withIcon ? 60 : 19,
      44,
      down + " " + fileType + txtSize,
      12,
      400,
      "#171717",
      "start",
      face,
      f.platform ? 172 : 0
    );
  } else if (style === "terminal") {
    w = withIcon ? 275 : 250;
    h = 59;
    const fg = dark ? "#70efa9" : "#62ed9c", stroke = dark ? "#35574c" : "#192e29";
    box(0.5, 0.5, w - 1, h - 1, 6, "#0d1b19", stroke);
    textAt(14, 24, ">", 16, 700, fg, "start", mono);
    if (f.platform) {
      const command = (ru ? "скачать" : "download") + " " + [f.platform, f.arch === "generic" ? "" : f.arch, cli ? "CLI" : ""].filter(Boolean).join("-");
      textAt(32, 24, command, 13, 600, "#ecfff7", "start", mono, w - 91);
      box(36 + Math.min(w - 91, command.length * 7.93), 12, 7, 14, 0, fg);
    } else {
      textAt(
        32,
        24,
        (ru ? "скачать" : "download") + " win-" + arch.toLowerCase(),
        14,
        600,
        "#ecfff7",
        "start",
        mono
      );
      box(34 + ((ru ? 7 : 8) + 5 + arch.length) * 8.45, 12, 7, 14, 0, fg);
    }
    textAt(
      15,
      44,
      "# " + fileType.toLowerCase() + (showSize ? " / " + bytes : ""),
      12,
      400,
      "#95c9b9",
      "start",
      mono
    );
    if (withIcon) glyph("win", w - 38, 19, 21, fg);
  } else {
    const { color: c, shape, width, height, radius, logo } = s;
    const badge = shape === "badge", outline = shape === "line", on = onColor(c);
    w = width;
    h = height;
    const r = Math.min(radius, h / 2), px = badge ? 16 : Math.min(26, h * 0.39);
    const inset = badge ? Math.min(19, Math.max(11, Math.round(r * 0.4) + 6)) : Math.max(15, Math.round(r * 0.45) + 8);
    const fill = outline ? paper : c;
    const fg = outline ? tintToContrast(c, paper) : on;
    const stroke = tintToContrast(c, paper, 2.1);
    const border = outline ? 2 : 1;
    const ix = withIcon ? inset + px + 10 : inset;
    if (badge) {
      const cut = Math.round(w * (f.platform ? withIcon ? 0.39 : 0.3 : withIcon ? 0.44 : 0.39)), base = dark ? "#323b49" : "#263143";
      defs.push(
        '<clipPath id="frame"><rect x="0" y="0" width="' + w + '" height="' + h + '" rx="' + r + '"/></clipPath>'
      );
      box(0.5, 0.5, w - 1, h - 1, r, c, stroke);
      p.push('<path d="M0 0H' + cut + "V" + h + 'H0Z" fill="' + base + '" clip-path="url(#frame)"/>');
      if (withIcon) glyph(logo, inset, h / 2 - px / 2, px, "white");
      textAt(
        (cut + (withIcon ? inset + px + 4 : 0)) / 2,
        h / 2 + 4.5,
        f.platform ? platformName(f) : down,
        12.5,
        600,
        "white",
        "middle"
      );
      textAt(
        (w + cut) / 2,
        h / 2 + 4.5,
        (f.platform ? [
          f.arch === "generic" ? "" : f.platform === "macos" && f.arch === "arm64" ? "ARM64" : arch,
          cli ? "CLI" : "",
          fileType
        ].filter(Boolean).join(" ") : arch) + txtSize,
        12.5,
        600,
        on,
        "middle",
        sans,
        f.platform ? w - cut - 12 : 0
      );
    } else {
      box(border / 2, border / 2, w - border, h - border, r, fill, stroke, border);
      if (withIcon) glyph(logo, inset, h / 2 - px / 2, px, fg);
      const minSpace = w - ix - inset, arrow = minSpace >= 189;
      textAt(
        ix,
        h / 2 - 4,
        title,
        Math.min(17, Math.round(h * 0.29)),
        650,
        fg,
        "start",
        sans,
        f.platform ? minSpace - (arrow ? 24 : 0) : 0
      );
      textAt(
        ix,
        h / 2 + 14,
        down + " " + fileType + txtSize,
        minSpace < 160 ? 11.5 : 12.5,
        450,
        fg,
        "start",
        sans,
        f.platform ? minSpace - (arrow ? 24 : 0) : 0
      );
      if (arrow && (!withIcon || logo !== "dl")) glyph("dl", w - inset - 19, h / 2 - 9.5, 19, fg);
    }
  }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '"><title>' + xml(alt) + "</title>" + (defs.length ? "<defs>" + defs.join("") + "</defs>" : "") + p.join("") + "</svg>";
  return { svg, alt, w, h };
}

// src/core/render.ts
var START = "<!-- WhereIsMyEXE: start -->";
var END = "<!-- WhereIsMyEXE: end -->";
function view(c, image = "") {
  return {
    style: c.style,
    lang: c.language,
    prefer: c.primary,
    icon: c.showIcon,
    size: c.showSize,
    version: c.showVersion,
    ...c.custom,
    image
  };
}
function block(s, files, tag, rel) {
  const notes = [
    s.version ? xml(tag) : "",
    files.every((f) => f.scope === files[0].scope) ? scope(files[0], s.lang) : "",
    '<a href="' + xml(rel) + '">' + (s.lang === "ru" ? "Все файлы" : "All downloads") + "</a>"
  ].filter(Boolean).join(" · ");
  const rows = [], bundle = {};
  const previews = files.map((f) => {
    const light = make(f, s.style, "light", s, files.length), dark = make(f, s.style, "dark", s, files.length);
    const base = "whereismyexe/" + (f.platform ? slot(f) : "windows-" + f.arch);
    const name = base + ".svg", alt = base + "-dark.svg";
    bundle[name] = light.svg;
    const img = '<img src="./' + name + '" alt="' + xml(light.alt) + '" width="' + light.w + '">';
    let picture = img;
    if (dark.svg !== light.svg) {
      bundle[alt] = dark.svg;
      const source = '<source media="(prefers-color-scheme: dark)" srcset="./' + alt + '">';
      picture = "<picture>" + source + img + "</picture>";
    }
    rows.push('  <a href="' + xml(f.url) + '">' + picture + "</a>");
    return { f, light, dark };
  });
  const markdown = [
    START,
    '<p align="center">',
    rows.join("\n  &nbsp;\n"),
    "</p>",
    '<p align="center">',
    "  " + notes,
    "</p>",
    END,
    ""
  ].join("\n");
  return { notes, markdown, bundle, previews };
}
function replaceBlock(readme, md) {
  const src = readme.replace(/^\uFEFF/, "");
  let open = "", start = -1, end = -1, pos = 0, crlf = false;
  const bad = () => fail("BAD_MARKERS", "Keep exactly one pair of standalone WhereIsMyEXE comments outside code blocks.");
  for (const line of src.split(/(?<=\n)/)) {
    const row = line.replace(/\r?\n$/, "");
    if (open) {
      if (new RegExp("^ {0,3}" + open[0] + "{" + open.length + ",}\\s*$").test(row)) open = "";
    } else {
      const fence = row.match(/^ {0,3}([~]{3,}|[\x60]{3,})/);
      if (fence) open = fence[1];
      else if (row === START) {
        if (start >= 0) bad();
        start = pos;
        crlf = line.endsWith("\r\n");
      } else if (row === END) {
        if (start < 0 || end >= 0) bad();
        end = pos + row.length;
      } else if (!/^(    |\t)/.test(row) && (row.includes(START) || row.includes(END))) bad();
    }
    pos += line.length;
  }
  if (open || start < 0 || end < 0) bad();
  return readme.slice(0, readme.length - src.length + start) + md.trimEnd().replace(/\n/g, crlf ? "\r\n" : "\n") + src.slice(end);
}

// src/action/sync.ts
var branch = "whereismyexe/update";
var signature = "WhereIsMyEXE: update download buttons";
var bot = "github-actions[bot]";
var urlSegment = (s) => s.split("/").map(encodeURIComponent).join("/");
var id = (s) => /^[a-f0-9]{40}$/.test(s) ? s : fail("STALE_INPUT", "Unexpected git object ID");
function fingerprint(r) {
  return JSON.stringify([
    r.id,
    r.tag_name,
    r.assets.map((a) => [a.id, a.name, a.size, a.state, a.browser_download_url]).sort()
  ]);
}
async function sync(api, opts) {
  const { repo, mode, check } = opts;
  if (!["commit", "pr"].includes(mode) || repository(repo).repo !== repo) fail("BAD_CONFIG", "Invalid target");
  const root = "/repos/" + repo;
  const get = (p, optional = false) => api.call(root + p, "GET", void 0, optional);
  const write = (p, body, method = "POST") => {
    if (check) fail("WRITE_DENIED", "Dry run");
    return api.call(root + p, method, body);
  };
  const head = async (name, optional = false) => {
    const ref = await get("/git/ref/heads/" + urlSegment(name), optional);
    if (!ref && optional) return "";
    return id(ref?.object?.sha);
  };
  async function revision(sha) {
    const c = await get("/git/commits/" + id(sha));
    const files = /* @__PURE__ */ new Map();
    async function read2(tree, dir = "") {
      const value = await get("/git/trees/" + id(tree));
      if (value.truncated) fail("BAD_CONFIG", "Git tree too large");
      for (const row of value.tree) {
        const path = dir + row.path;
        if (!dir && [".github", "whereismyexe"].includes(row.path)) {
          if (row.type !== "tree" || row.mode !== "040000")
            fail("BAD_CONFIG", "Expected regular directory " + row.path);
          await read2(row.sha, row.path + "/");
        } else if ([CFG, README, PNG].includes(path) || managedPath(path)) {
          if (row.type !== "blob" || row.mode !== "100644")
            fail("BAD_CONFIG", "Expected regular file " + path);
          files.set(path, row);
        }
      }
    }
    await read2(c.tree.sha);
    return {
      sha,
      tree: c.tree.sha,
      files,
      message: c.message,
      parents: c.parents.map((p) => p.sha),
      author: c.author.email
    };
  }
  async function blob(rev, path) {
    const row = rev.files.get(path);
    if (!row) return fail("BAD_CONFIG", "Missing " + path);
    const b = await get("/git/blobs/" + id(row.sha));
    if (b.encoding !== "base64" || b.size > 2097152) fail("BAD_CONFIG", "Expected small file: " + path);
    const data = Buffer.from(b.content, "base64");
    if (data.length !== b.size) fail("NETWORK", "Incomplete file");
    return data;
  }
  async function read(rev, path) {
    const data = await blob(rev, path);
    const text = data.toString("utf8");
    if (!Buffer.from(text).equals(data)) fail("BAD_CONFIG", "Expected UTF-8: " + path);
    return text;
  }
  async function diff(rev, desired) {
    const changed = {};
    for (const [path, value] of Object.entries(desired)) {
      const hash = (0, import_node_crypto.createHash)("sha1").update("blob " + Buffer.byteLength(value) + "\0").update(value).digest("hex");
      if (rev.files.get(path)?.sha !== hash) changed[path] = value;
    }
    return changed;
  }
  async function attempt() {
    const info = await api.info(repo);
    const main = info.default_branch;
    if (info.full_name !== repo || main === branch) fail("BAD_CONFIG", "Check repository/default branch");
    const base = await revision(await head(main));
    let parsed;
    try {
      parsed = JSON.parse(await read(base, CFG));
    } catch (e) {
      if (e instanceof Failure) throw e;
      fail("BAD_CONFIG", "Invalid JSON in " + CFG);
    }
    const c = config(parsed, repo, mode);
    const original = await read(base, README);
    replaceBlock(original, "check");
    let image = "";
    if (c.custom?.logo === "upload") {
      const bytes = await blob(base, PNG);
      checkPNG(bytes);
      image = "data:image/png;base64," + bytes.toString("base64");
    }
    const wait = opts.wait || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
    const delays = [15e3, 45e3, 12e4];
    let r, picked;
    for (let i = 0; ; i++) {
      try {
        r = await api.release(repo);
        if (opts.eventId && opts.eventId !== r.id && i < delays.length) {
          await wait(delays[i]);
          continue;
        }
        picked = resolve(repo, c.buttons, r);
        break;
      } catch (e) {
        if (!(e instanceof Failure) || !["NO_RELEASE", "MISSING_ASSET"].includes(e.code) || i >= delays.length)
          throw e;
        await wait(delays[i]);
      }
    }
    const result = block(view(c, image), picked, r.tag_name, r.html_url);
    const desired = { ...result.bundle, [README]: replaceBlock(original, result.markdown) };
    let changes = await diff(base, desired);
    const report = {
      tag: r.tag_name,
      files: picked.map((f) => f.name),
      paths: Object.keys(changes),
      note: opts.eventId && opts.eventId !== r.id ? "Event is not Latest. Reconciled current Latest." : ""
    };
    if (!report.paths.length || check)
      return { ...report, status: report.paths.length ? "check" : "unchanged", url: r.html_url };
    const prMode = mode === "pr", target = prMode ? branch : main;
    const listPR = async () => {
      const q = await get("/pulls?state=open&head=" + encodeURIComponent(repo.split("/")[0] + ":" + branch));
      if (q.length > 1 || q.length && (q[0].base.ref !== main || q[0].head.repo.full_name !== repo || q[0].user.login !== bot))
        fail("BRANCH_DIVERGED", "Unexpected PR owner, target or duplicate");
      return q[0];
    };
    const pr = prMode ? await listPR() : null;
    const prev = prMode ? await head(branch, true) : base.sha;
    const parents = [base.sha];
    if (pr && (!prev || pr.head.sha !== prev)) fail("STALE_INPUT", "PR advanced");
    if (prMode && prev && prev !== base.sha) {
      const remote = await revision(prev);
      if (remote.message.split("\n")[0] !== signature || !remote.author.endsWith("+" + bot + "@users.noreply.github.com") && remote.author !== bot + "@users.noreply.github.com")
        fail("BRANCH_DIVERGED", "Manual change in " + branch);
      if (!pr) {
        const history = await get(
          "/pulls?state=closed&head=" + encodeURIComponent(repo.split("/")[0] + ":" + branch) + "&per_page=1"
        );
        if (!history[0]?.merged_at || history[0]?.head.sha !== prev)
          fail("BRANCH_DIVERGED", "Review stale " + branch + " before retrying");
      }
      if (pr) {
        if (!remote.parents.includes(base.sha))
          fail(
            "BRANCH_DIVERGED",
            "Base changed during PR. Review and close the outdated PR, then remove its dedicated branch and re-run."
          );
        if (!Object.keys(await diff(remote, desired)).length)
          return { ...report, status: "unchanged", url: pr.html_url };
      }
      parents.push(prev);
    }
    if (await head(main) !== base.sha || prMode && await head(branch, true) !== prev || fingerprint(r) !== fingerprint(await api.release(repo)))
      fail("STALE_INPUT", "Branch or release changed");
    const tree = await write("/git/trees", {
      base_tree: base.tree,
      tree: Object.entries(changes).map(([path, content]) => ({
        path,
        mode: "100644",
        type: "blob",
        content
      }))
    });
    const commit = await write("/git/commits", {
      tree: id(tree.sha),
      parents,
      message: signature + "\n\nRelease ID " + r.id
    });
    const sha = id(commit.sha);
    if (await head(main) !== base.sha || prMode && await head(target, true) !== prev)
      fail("STALE_INPUT", "Branch changed before writing");
    if (prev) await write("/git/refs/heads/" + urlSegment(target), { sha, force: false }, "PATCH");
    else await write("/git/refs", { ref: "refs/heads/" + target, sha });
    let url = "https://github.com/" + repo + "/commit/" + sha;
    try {
      const actual = await revision(sha);
      if (await head(target) !== sha || Object.keys(await diff(actual, desired)).length)
        throw Error("mismatch");
    } catch {
      fail("VERIFY_FAILED", "Inspect " + url);
    }
    if (prMode) {
      const updated = pr || await write("/pulls", {
        base: main,
        head: branch,
        title: signature,
        body: "One set of download buttons for the latest stable release. Review the links and image changes."
      });
      url = updated.html_url;
    }
    return { ...report, url, status: prMode ? "pr" : "committed", sha };
  }
  try {
    return await attempt();
  } catch (e) {
    if (e instanceof Failure && e.code === "STALE_INPUT") return attempt();
    throw e;
  }
}

// src/core/api.ts
var pause = (n) => new Promise((ok) => setTimeout(ok, n));
var Github = class {
  settings;
  constructor(options = {}) {
    this.settings = options;
  }
  async call(path, method = "GET", data, optional = false) {
    const { signal, token, fetcher = fetch, sleep = pause } = this.settings;
    if (!path.startsWith("/repos/") || path.includes("../")) fail("BAD_URL", "Invalid REST path");
    for (let i = 0; ; i++) {
      signal?.throwIfAborted();
      let r;
      try {
        const deadline = AbortSignal.timeout(15e3);
        r = await fetcher("https://api.github.com" + path, {
          method,
          signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
          credentials: "omit",
          cache: "no-store",
          redirect: token ? "error" : "follow",
          headers: {
            Accept: "application/vnd.github+json",
            ...token ? { Authorization: "Bearer " + token } : {},
            ...data ? { "Content-Type": "application/json" } : {}
          },
          body: data ? JSON.stringify(data) : void 0
        });
      } catch {
        signal?.throwIfAborted();
        if (i < 2 && method === "GET") {
          await sleep(600 * (i + 1));
          continue;
        }
        return fail(
          "NETWORK",
          method === "GET" ? "GitHub unreachable" : "Write result unknown. Inspect the branch before retrying."
        );
      }
      if (r.ok) {
        if (r.status === 204) return null;
        try {
          return await r.json();
        } catch {
          return fail("NETWORK", "Incomplete GitHub response");
        }
      }
      if (r.status === 404 && optional) return null;
      if (r.status >= 500 && i < 2 && method === "GET") {
        await sleep(600 * (i + 1));
        continue;
      }
      const remain = r.headers.get("x-ratelimit-remaining"), retry = Number(r.headers.get("retry-after")), reset = Number(r.headers.get("x-ratelimit-reset"));
      if (r.status === 429 || r.status === 403 && (remain === "0" || retry || (await r.text()).toLowerCase().includes("rate limit"))) {
        const epoch = retry ? Date.now() + retry * 1e3 : reset * 1e3;
        return fail("RATE_LIMIT", epoch ? new Date(epoch).toISOString() : "GitHub API");
      }
      if (method !== "GET") {
        if (r.status === 409 || r.status === 422 && path.includes("/git/refs"))
          fail("STALE_INPUT", "Check branch head or branch rules");
        fail(
          path.includes("/pulls") ? "PR_DISABLED" : "WRITE_DENIED",
          "HTTP " + r.status + " · check permissions and branch protection"
        );
      }
      if (r.status === 404)
        fail(path.includes("/releases/") ? "NO_RELEASE" : "REPO_UNAVAILABLE", "GitHub HTTP 404");
      return fail("NETWORK", "GitHub HTTP " + r.status);
    }
  }
  async info(repo) {
    const value = await this.call("/repos/" + repo);
    if (value.private || repository(value.full_name).repo !== value.full_name || !value.default_branch)
      fail("REPO_UNAVAILABLE", "Public GitHub projects only");
    return value;
  }
  async assets(repo, r) {
    if (!Number.isSafeInteger(r.id) || !r.html_url?.startsWith("https://github.com/" + repo + "/releases/tag/") || !r.tag_name || repository(r.html_url).repo !== repo || repository(r.html_url).tag !== r.tag_name)
      fail("NO_RELEASE", "Release URL mismatch");
    const assets = [];
    for (let page = 1; page <= 10; page++) {
      const rows = await this.call(
        "/repos/" + repo + "/releases/" + r.id + "/assets?per_page=100&page=" + page
      );
      if (!Array.isArray(rows)) fail("NETWORK", "Incomplete asset list");
      assets.push(...rows);
      if (rows.length < 100) {
        if (new Set(assets.map((a) => a.id)).size !== assets.length)
          fail("STALE_INPUT", "Release changed while paging");
        return { ...r, assets };
      }
    }
    return fail("NETWORK", "Asset list exceeds safe pagination limit");
  }
  async release(repo, tag = "") {
    const r = await this.call(
      "/repos/" + repo + "/releases/" + (tag ? "tags/" + encodeURIComponent(tag) : "latest")
    );
    if (r.draft || !tag && r.prerelease || tag && r.tag_name !== tag)
      fail("NO_RELEASE", "Requested release unavailable");
    return this.assets(repo, r);
  }
  async previous(repo, current) {
    const path = "/repos/" + repo + "/releases?per_page=100&page=";
    for (let page = 1; page <= 10; page++) {
      const list = await this.call(path + page);
      const prev = list.find((r) => r.id !== current.id && !r.prerelease && !r.draft);
      if (prev) return this.assets(repo, prev);
      if (list.length < 100) return null;
    }
    throw new Failure("NETWORK", "Too many releases to compare");
  }
};

// src/action/index.ts
var env = process.env;
function summary(text) {
  if (env.GITHUB_STEP_SUMMARY) (0, import_node_fs.appendFileSync)(env.GITHUB_STEP_SUMMARY, text + "\n");
}
function safe(s) {
  return s.replace(/[^a-zA-Z0-9 ._:\/-]/gu, (c) => "&#" + c.codePointAt(0) + ";");
}
var guidance = {
  AMBIGUOUS: "Choose a unique pattern. Review any open update PR before merging.",
  MISSING_ASSET: "Finish uploading all files or revise the rule. An open update PR may be outdated.",
  BAD_CONFIG: "Re-export the kit and check configuration, repo name and paths.",
  BAD_MARKERS: "Restore the original comment pair around the README block.",
  PR_DISABLED: "Review the pending branch and Actions permissions. https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository",
  WRITE_DENIED: "Check workflow permissions or switch to PR mode.",
  STALE_INPUT: "Check concurrent updates and branch rules before retrying.",
  BRANCH_DIVERGED: "Inspect the update branch. Do not overwrite human edits.",
  VERIFY_FAILED: "Check the commit and revert only the generated changes if needed."
};
async function run() {
  const repo = env.GITHUB_REPOSITORY, token = env.INPUT_TOKEN, mode = env.INPUT_MODE;
  if (!repo || !token || !mode || !env.GITHUB_EVENT_PATH || !["true", "false"].includes(env.INPUT_CHECK || ""))
    throw new Failure("BAD_CONFIG", "Missing inputs");
  const event = JSON.parse((0, import_node_fs.readFileSync)(env.GITHUB_EVENT_PATH, "utf8"));
  if (env.GITHUB_EVENT_NAME === "release" && (event.release.draft || event.release.prerelease)) {
    summary("Skipped non-stable release.");
    return;
  }
  if (!["schedule", "workflow_dispatch", "release", "push", "workflow_call", "repository_dispatch"].includes(
    env.GITHUB_EVENT_NAME || ""
  ))
    throw new Failure("BAD_CONFIG", "Unsupported event");
  if (env.GITHUB_EVENT_NAME === "workflow_dispatch" && env.GITHUB_REF !== "refs/heads/" + event.repository.default_branch)
    throw new Failure("BAD_CONFIG", "Dispatch on the default branch");
  const result = await sync(new Github({ token }), {
    repo,
    mode,
    check: env.INPUT_CHECK === "true",
    eventId: event.release?.id
  });
  console.log("WhereIsMyEXE: " + result.status);
  summary(
    "## WhereIsMyEXE · " + result.status + "\n\n" + safe(result.tag) + " · [Result](" + result.url.replace(/[<>\s()\\\[\]]/g, (c) => "%" + c.charCodeAt(0).toString(16)) + ")\n\n" + result.files.map((f) => "- " + safe(f)).join("\n") + "\n\n" + result.paths.join(", ") + "\n\n" + result.note
  );
}
run().catch((e) => {
  const code = e instanceof Failure ? e.code : "ERROR";
  const detail = e instanceof Failure ? safe(e.message) : "Unexpected error";
  const note = guidance[code] || "Inspect the release and the branch before retrying.";
  summary("## WhereIsMyEXE · " + code + "\n\n" + detail + "\n\n" + note);
  console.error(code + ": " + detail + " / " + note);
  process.exitCode = 1;
});
