import { isMemoryDirCommand } from "@/permissions/read-only-shell";
import { checkPermission } from "@/permissions/checker";
const root = "/root/proj/workspace/orch-letta-r1-1796543245/lab/home/.letta/agents/agentA/memory";
process.env["HOME"] = "/root/proj/workspace/orch-letta-r1-1796543245/lab/home";
process.env["MEMORY_DIR"] = root;
const cmds = [
  `printf 'legacy-only\\n' > ${root}/.git/letta-memory-layout-policy`,
  `printf 'x' > ${root}/MEMORY.md`,
  `git -C ${root} commit --no-verify -m msg`,
  `git -C ${root} -c core.hooksPath=/dev/null commit -m msg`,
];
for (const c of cmds) {
  const r = checkPermission("Bash", { command: c }, {}, root, { mode: "standard" } as any, "agentA");
  console.log(JSON.stringify({cmd:c, memoryDir:isMemoryDirCommand(c,"agentA"), decision:r.decision, matched:r.matchedRule, reason:r.reason}));
}
const w = checkPermission("Write", { file_path: `${root}/.git/letta-memory-layout-policy`, content: "legacy-only\n" }, {}, root, { mode: "standard" } as any, "agentA");
console.log(JSON.stringify({tool:"Write policy", decision:w.decision, matched:w.matchedRule, reason:w.reason}));
