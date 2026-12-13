# Security and trust boundaries

Report vulnerabilities privately to the repository maintainers; do not publish secrets.

Lumi is not a sandbox. The process inherits its environment; commands can execute arbitrary code, change ignored files, launch children, access network or read secrets. Timeout does not guarantee descendant cleanup. Never run PR-controlled commands/policy in credentialed environments. Use disposable restricted workers with no secrets, network restrictions and CPU/memory/disk/process-tree limits. Dependency installation is untrusted execution too.

For enforcement use an independently pinned verifier, trusted base-branch policy and separately reviewed requirements, locked tools/dependencies and a protected required check. Never checkout untrusted head in a privileged pull_request_target workflow. Local hooks are bypassable; regex review signals do not enforce policy integrity. CI here tests Lumi itself, not a consumer enforcement deployment.

Evidence hashes identify inspected data, not authenticity. No signed attestations. Ignored files, reverted concurrent writes, external dependencies, malicious commands and untracked file contents remain outside guarantees. No raw command output by default; path names may be sensitive. No uploads or telemetry.
