// `npm run dev` starts all three parts together:
//   backend   http://localhost:4000   (API + database)
//   frontend  http://localhost:5180   (customer website)
//   admin     http://localhost:5181   (admin dashboard)
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const vite = join(root, "node_modules", "vite", "bin", "vite.js");
const colors = { backend: 33, frontend: 35, admin: 36 };

const parts = [
  ["backend", [ "--watch", "--disable-warning=ExperimentalWarning", "src/server.js"], join(root, "backend")],
  ["frontend", [vite], join(root, "frontend")],
  ["admin", [vite], join(root, "admin")],
];

const children = parts.map(([name, args, cwd]) => {
  const child = spawn(process.execPath, args, { cwd, env: process.env });
  const tag = `\x1b[${colors[name]}m[${name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = "";
    stream.on("data", (d) => {
      buf += d;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const l of lines) out.write(tag + l + "\n");
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on("exit", (code) => console.log(`${tag}stopped (${code})`));
  return child;
});

console.log("\nNazrova is starting…\n  Website: http://localhost:5180\n  Admin:   http://localhost:5181\n  API:     http://localhost:4000/api\n");
const stop = () => { for (const c of children) c.kill(); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
