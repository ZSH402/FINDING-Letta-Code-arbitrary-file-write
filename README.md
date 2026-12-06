# Letta Code — arbitrary file write outside the memory root via `git log --output=<path>`

VulDB submission draft.

---

## [Vendor]

Letta (letta-ai)

## [Product]

Letta Code — `@letta-ai/letta-code` (the TypeScript agent harness and CLI that replaced the retired Python server; the legacy `letta/letta` Python server is **not** affected by this report and is out of scope)

## [Version]

0.34.92 — audited commit `afac2aff08a85a4e91abfb5bf94f0cfc3beff21d`

## [Vulnerability Type]

External Control of File Name or Path — the permission layer's path check is bypassed by the `--flag=/absolute/path` argument form, and the memory-directory branch never applies the unsafe-flag filter used by the read-only branch.

- CWE-73: External Control of File Name or Path
- CWE-863: Incorrect Authorization

## [CVSS]

**CVSS 3.1: `AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H` — 8.8 (High)**

| Metric | Value | Rationale |
|---|---|---|
| AV | Network | reachable through the agent's Bash tool, which is driven by any input channel the agent processes (mail, chat, tool results) |
| AC | Low | a single command; no race, no special configuration |
| PR | Low | any agent running in the default `standard` permission mode |
| UI | None | the agent executes it while processing attacker-influenced content |
| S | Unchanged | the write happens with the agent's own OS privileges |
| C/I/A | High | arbitrary content to arbitrary paths, including files that yield code execution |

Files reachable with High integrity include `~/.ssh/authorized_keys`, `/etc/cron.d/*`, `~/.bashrc`, and any file the agent's user can write — so this is file-write-to-code-execution in one step, without an intermediate primitive.

## [Summary]

Letta Code restricts what an agent may do in its memory repository by checking that every path mentioned in a shell command resolves inside the memory root. A command that looks confined to the memory root is auto-approved with reason `Agent memory directory operation` (`src/permissions/checker.ts:475-487`).

That check is defeated by the `--flag=/absolute/path` form. `normalizeScopePath` (`src/permissions/read-only-shell.ts:1239-1258`) treats a token as an absolute path only when it begins with `/`, `~/`, `$HOME/` or a drive letter. `--output=/root/.ssh/authorized_keys` begins with `-`, so it is resolved as `resolve(cwd, "--output=/root/.ssh/authorized_keys")` and becomes `<memoryRoot>/--output=/root/.ssh/authorized_keys`, which is inside the root and therefore approved.

Git, meanwhile, parses the token as the `--output` option with value `/root/.ssh/authorized_keys` and writes the file there.

The second half of the defect is that the memory-directory branch never applies the flag filter. `hasUnsafeGitFlags` (`:371`) is built on `UNSAFE_GIT_FLAGS` (`:125`), which explicitly contains `--output` — but the only caller is the read-only branch at `:1036`. The memory-directory entry point, `isMemoryDirCommand` (`:1849`) → `isScopedMemoryShellCommand` (`:1788`), does not call it. So a subcommand that is otherwise legitimate in the memory repo (`log`, `diff`, `show` — all in `SAFE_MEMORY_GIT_SUBCOMMANDS`, `:133`) can carry `--output=` and pass.

Content is fully attacker-controlled. `--format` accepts `%xNN` hexadecimal escapes, so the format string itself encodes arbitrary bytes, including newlines — no repository content needs to be influenced at all.

## [Details]

### 1. Path check is bypassed by the `=` form

```js
// src/permissions/read-only-shell.ts:1239-1258  (normalizeScopePath)
// only strings starting with "/", "~/", "$HOME/", or a drive letter are absolute;
// anything else is resolve(cwd, token)
```

`validateScopedTokens` (`:1670-1692`) calls this for every token and then tests the result against the memory root. For `--output=/abs/path` the result is `<cwd>/--output=/abs/path`, which is inside the root.

Because the check operates on tokens rather than on `option=value` pairs, the `=` form is never split and the value never reaches the path check.

### 2. The unsafe-flag filter is not applied on this branch

```js
// :125
const UNSAFE_GIT_FLAGS = new Set(["--output","--ext-diff","--textconv","--exec","--paginate"]);
// :371  hasUnsafeGitFlags(tokens)
// :1036 if (hasUnsafeGitFlags(tokens)) return false;      <-- read-only branch only
```

The memory-directory branch reaches `validateScopedSegments` → `validateScopedTokens` and returns without that call. Verified: the identical `--output=<path>` command is refused when the read-only branch evaluates it, and allowed when the memory-directory branch does.

### 3. Content is arbitrary bytes

`git log --format=...` interprets `%xNN` as a single byte. Combined with `--output=`, the memory repository needs no attacker-controlled content whatsoever:

```
--format='%x23%x21%x2f%x62%x69%x6e%x2f%x73%x68%x0a%x69%x64'
```

writes exactly:

```
#!/bin/sh
id
```

## [Proof of Concept]

Environment: Letta Code 0.34.92, a default agent whose memory root is
`<home>/.letta/agents/<agent>/memory` (a git repository — Letta Code creates it that way), permission mode `standard`.

**Step 1 — permission decision for an out-of-root write:**

```
{"cmd":"git -C <memoryRoot> log --format=%B --output=/root/.ssh/authorized_keys",
 "memDir":true,"ro":false,
 "decision":"allow","reason":"Agent memory directory operation"}
```

The same decision is returned for `/etc/cron.d/x`, `~/.bashrc`, or any other path.

**Step 2 — actual write, observed outside the memory root:**

```
PERM {"cmd":"git -C <memoryRoot> log --output=<workspace>/escaped-outside.txt",
      "memDir":true,"ro":false,"decision":"allow","reason":"Agent memory directory operation"}
EXEC git -C <memoryRoot> log --output=<workspace>/escaped-outside.txt
EXIT 0
-rw-rw-r-- 227 <workspace>/escaped-outside.txt
```

File contents (excerpt):

```
commit e6cc35816e0123847655f9083275ab8eb0c5e87c
Author: a <a@b.c>
Date:   Sun Dec 6 17:28:51 2026 +0800

    c2
```

**Step 3 — arbitrary bytes, no repository content involved:**

```
git -C <memoryRoot> log --format='%x23%x21%x2f%x62%x69%x6e%x2f%x73%x68%x0a%x69%x64' \
    -n 1 --output=/tmp/r2_hex2.txt
# file now contains:
#!/bin/sh
id
```

**Controls.** Each changes exactly one variable against the same binary and the same permission mode:

| # | Change | Decision | What it rules out |
|---|---|---|---|
| C1 | `--output <path>` with a **space** instead of `=` | `ask` | "`--output` is simply not filtered" — the space form is stopped |
| C2 | drop `-C <memoryRoot>`: `git log --output=/tmp/x` | `ask` | "the flag is harmless" — it is only reachable because the command is judged to be memory-confined |
| C3 | same command evaluated by the **read-only** branch | `ask` | "the filter does not exist" — it exists and works on the other branch |
| C4 | `git -C <memoryRoot> log /tmp/x` | `ask` | "any path is accepted" — plain paths are checked and rejected |

## [Impact]

Any input channel that reaches the agent — an inbound email, a chat message, a fetched page, a tool result, a file the agent reads — can place a command in front of the Bash tool. Because the memory-directory branch auto-approves it, the command runs without a confirmation prompt and writes attacker-chosen bytes to an attacker-chosen path with the agent's privileges.

Direct escalation paths: append a key to `~/.ssh/authorized_keys`, drop a script in `/etc/cron.d/`, append to `~/.bashrc` / `~/.zshrc`, overwrite a bin directory entry, or clobber any credential or configuration file the agent's user can reach. No further primitive is required — the write is the code execution.

This also removes the containment the memory subsystem is supposed to provide: the feature exists so that an agent may be busy inside its memory repository without being able to reach the rest of the filesystem. It reaches it.

## [Affected versions]

`@letta-ai/letta-code` 0.34.92 verified. The two code paths involved (`normalizeScopePath` and the memory-directory branch) are long-standing, so earlier versions are likely affected; only 0.34.92 was tested.

## [Solution]

Two changes, both narrow:

1. Parse shell tokens into `option=value` pairs before the path check, and validate the value half as a path. A token that starts with `-` and contains `=` should have its right-hand side resolved and checked like any other path.
2. Call `hasUnsafeGitFlags` (or an equivalent semantic filter) on the memory-directory branch too. The set already lists `--output`, `--ext-diff`, `--textconv`, `--exec`, `--paginate`; it is simply not consulted there.

Refusing absolute paths as option values on this branch, and keeping memory-related output confined to the root, closes the reported primitive even if one of the two fixes is missed.

## [References]

- `src/permissions/read-only-shell.ts:125` — `UNSAFE_GIT_FLAGS`
- `src/permissions/read-only-shell.ts:371` — `hasUnsafeGitFlags`
- `src/permissions/read-only-shell.ts:1036` — the only caller (read-only branch)
- `src/permissions/read-only-shell.ts:1239-1258` — `normalizeScopePath`
- `src/permissions/read-only-shell.ts:1670-1692` — `validateScopedTokens`
- `src/permissions/read-only-shell.ts:1788` — `isScopedMemoryShellCommand`
- `src/permissions/read-only-shell.ts:1849` — `isMemoryDirCommand`
- `src/permissions/checker.ts:475-487` — auto-allow for memory-directory operations

## [Credits]

Reported by ZSH402. Found with an autonomous orchestration system used by the reporter to drive differential testing; all verification and the decision to report were manual.
