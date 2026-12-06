import { isMemoryDirCommand, isReadOnlyShellCommand } from "@/permissions/read-only-shell";
import { checkPermission } from "@/permissions/checker";
const memRoot = "/root/proj/workspace/orch-letta-r2-1796549228/lab/home/.letta/agents/agentA/memory";
process.env["HOME"] = "/root/proj/workspace/orch-letta-r2-1796549228/lab/home";
process.env["MEMORY_DIR"] = memRoot;
const cmd = process.argv[2] ?? "";
const r = checkPermission("Bash", { command: cmd }, {}, memRoot, { mode: "standard" } as any, "agentA");
console.log(JSON.stringify({cmd, memDir:isMemoryDirCommand(cmd,"agentA"), ro:isReadOnlyShellCommand(cmd,{allowedPathRoots:[memRoot]}), decision:r.decision, reason:r.reason}));
