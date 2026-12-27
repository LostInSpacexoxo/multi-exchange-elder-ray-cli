import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import manifest from "../package.json" with { type: "json" };

const base = resolve(".tmp");
mkdirSync(base, { recursive: true });
const cwd = mkdtempSync(join(base, "verify-"));
const options = { cwd, encoding: "utf8", env: { ...process.env, TMPDIR: cwd } };
const forbidden = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:api[_-]?(?:key|secret)|password|passphrase|secret|access[_-]?token|_authToken)["']?\s*[:=]\s*["']?[^\s"']{8,}/i,
  /(?:npm_|gh[pousr]_|github_pat_|sk-)[A-Za-z0-9_-]{20,}/,
  /(?:AKIA|ASIA)[A-Z0-9]{16}/,
  /https?:\/\/[^/\s]+:[^/\s]+@/,
  /\/(?:work(?:space|spaces)|home|Users|private|root|tmp)(?:\/|\b)|[A-Z]:\\Users\\/i,
];

try {
  execFileSync("npm", ["pack", "--pack-destination", cwd], { stdio: "pipe", env: options.env });
  const archive = join(cwd, `${manifest.name}-${manifest.version}.tgz`);
  assert.equal(readdirSync(cwd).length, 1);
  const files = execFileSync("tar", ["-tzf", archive], options).trim().split("\n");
  for (const file of files) {
    assert.match(
      file,
      /^package\/(?:LICENSE|README\.md|package\.json|dist\/[\w-]+\.(?:js|d\.ts))$/,
    );
    const content = execFileSync("tar", ["-xOzf", archive, file], options);
    for (const pattern of forbidden) {
      if (pattern.test(content)) throw new Error(`Potential secret or private path in ${file}`);
    }
  }
  for (const file of ["README.md", "LICENSE", "dist/index.d.ts", "dist/index.js", "dist/cli.js"]) {
    assert.ok(files.includes(`package/${file}`), `Missing ${file}`);
  }
  console.log(`PASS archive scan (${files.length} files)`);

  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({ name: "package-check", private: true, type: "module" }),
  );
  execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", archive], options);
  execFileSync("npm", ["ls", "--omit=dev", "--all"], options);
  const bin = join(cwd, "node_modules", ".bin", manifest.name);
  assert.match(execFileSync(bin, ["--help"], options), /Usage: multi-exchange-elder-ray-cli/);
  const smoke = `
    import assert from "node:assert/strict";
    import { elderRay, scan } from "${manifest.name}";
    assert.equal(typeof scan, "function");
    assert.deepEqual(elderRay([{high:12,low:9,close:10}],1),{ema:10,bullPower:2,bearPower:-1});
  `;
  execFileSync(process.execPath, ["--input-type=module", "-e", smoke], options);
  console.log("PASS isolated install, dependency tree, CLI and ESM import");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
