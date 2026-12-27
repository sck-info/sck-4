// npm run secret
// Makes a new Razorpay webhook secret, saves it in .env and copies it to the
// clipboard. The value is never printed.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const NAME = "RAZORPAY_WEBHOOK_SECRET";
const file = new URL("../.env", import.meta.url);

const env = existsSync(file) ? readFileSync(file, "utf8") : "";
const eol = env.includes("\r\n") ? "\r\n" : "\n";
const line = `${NAME}=${randomBytes(32).toString("hex")}`;
const existing = new RegExp(`^${NAME}=.*`, "m");

writeFileSync(
  file,
  existing.test(env)
    ? env.replace(existing, line)
    : `${env}${env && !env.endsWith("\n") ? eol : ""}${line}${eol}`,
);
console.log(`New ${NAME} saved in .env`);

const copy = { win32: "clip", darwin: "pbcopy" }[process.platform] ?? "xclip -selection clipboard";
try {
  execSync(copy, { input: line.slice(NAME.length + 1), stdio: ["pipe", "ignore", "ignore"] });
  console.log("Copied to your clipboard.");
} catch {
  console.log("Could not copy it: open .env and copy the value from there.");
}
console.log("Now paste the same value in the Razorpay webhook and in Vercel, then redeploy.");
