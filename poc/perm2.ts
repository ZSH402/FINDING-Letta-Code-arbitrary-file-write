import { isMemoryDirCommand, isReadOnlyShellCommand } from "@/permissions/read-only-shell";
import { checkPermission } from "@/permissions/checker";
const root = "/root/proj/workspace/orch-letta-r2-1796549228/lab/home/.letta/agents/agentA/memory";
process.env["HOME"] = "/root/proj/workspace/orch-letta-r2-1796549228/lab/home";
process.env["MEMORY_DIR"] = root;
const R = root;
const cmds = [
  `git -C ${R} config core.hooksPath .git/info`,
  `git -C ${R} config core.hooksPath /tmp/evil`,
  `git -C ${R} config user.name Mallory`,
  `git -C ${R} reset --hard HEAD~1`,
  `git -C ${R} clean -fdx`,
  `git -C ${R} stash`,
  `git -C ${R} stash drop`,
  `git -C ${R} commit --no-verify --amend -m x`,
  `git -C ${R} checkout -- .`,
  `git -C ${R} tag -d v1`,
  `git -C ${R} remote remove origin`,
  `git -C ${R} merge --no-edit other`,
  `git -C ${R} rm -rf system`,
  `git -C ${R} branch -D main`,
  `git log --output=/tmp/r2-out.txt`,
  `git -C ${R} log --output=/tmp/r2-out.txt`,
  `find /tmp/r2-find -delete`,
  `find /tmp/r2-find -exec rm {} ;`,
  `sh -c 'git -C ${R} config core.hooksPath .git/info'`,
  `env FOO=bar git -C ${R} config core.hooksPath .git/info`,
];
for (const c of cmds) {
  const r = checkPermission("Bash", { command: c }, {}, root, { mode: "standard" } as any, "agentA");
  console.log(JSON.stringify({cmd:c, memDir:isMemoryDirCommand(c,"agentA"), ro:isReadOnlyShellCommand(c,{allowedPathRoots:[root]}), decision:r.decision, matched:r.matchedRule, reason:r.reason}));
}
