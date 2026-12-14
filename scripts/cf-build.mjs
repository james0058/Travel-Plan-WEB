import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const authDir = path.join(root, "src", "app", "auth");
const tmpDir = path.join(root, ".cf-tmp");
const tmpApi = path.join(tmpDir, "api");
const tmpAuth = path.join(tmpDir, "auth");

function moveIfExists(src, dst) {
  if (fs.existsSync(src)) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.renameSync(src, dst);
    return true;
  }
  return false;
}

let movedApi = false;
let movedAuth = false;

try {
  movedApi = moveIfExists(apiDir, tmpApi);
  movedAuth = moveIfExists(authDir, tmpAuth);
  execSync("npx next build", {
    stdio: "inherit",
    env: { ...process.env, CF_EXPORT: "1" },
  });
} finally {
  if (movedApi) moveIfExists(tmpApi, apiDir);
  if (movedAuth) moveIfExists(tmpAuth, authDir);
  if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
}
