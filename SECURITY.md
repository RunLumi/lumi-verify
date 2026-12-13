# Security and trust boundaries

Report vulnerabilities privately to the repository maintainers; do not publish secrets.

Lumi is not a sandbox. The process inherits its environment; commands can execute arbitrary code, change ignored files, launch children, access network or read secrets. Timeout does not guarantee descendant cleanup. Never run PR-controlled commands/policy in credentialed environments. Use disposable restricted workers with no secrets, network restrictions and CPU/memory/disk/process-tree limits. Dependency installation is untrusted execution too.

For enforcement use an independently pinned verifier, trusted base-branch policy and separately reviewed requirements, locked tools/dependencies and a protected required check. Never checkout untrusted head in a privileged pull_request_target workflow. Local hooks are bypassable; regex review signals do not enforce policy integrity. CI here tests Lumi itself, not a consumer enforcement deployment.

Evidence hashes identify inspected data, not authenticity. No signed attestations. Ignored files, reverted concurrent writes, external dependencies, malicious commands and untracked file contents remain outside guarantees. No raw command output by default; path names may be sensitive. No uploads or telemetry.

Paired comparison checks exact clean workspace revisions and policy digest before/after execution; workspaces are provisioned by the caller and are not isolated from each other. Environment/dependency equivalence, ignored files and changes that are reverted before inspection are not established. Stop feedback contains only predefined finding identifiers/counts; review mode is opt-in and relies on runtime Stop continuation flag. Imported mutation JSON is untrusted: a matching source blob does not prove that the reported tests ran, and all imported assessments are inconclusive. Never enforce a merge based on imported evidence alone.

Mutation execution is opt-in via an external trusted policy and a fresh temporary report destination. Matching source and successful process exit are not a security attestation; malicious runner/test code could fabricate output or modify and restore state. No sandbox or descendant cleanup guarantee. The checked set is explicitly scoped to required files and changed lines, not every behavior or possible mutation. Inconclusive results include missing reports, incomplete files and unresolved mutants. Do not use this local execution path as an untrusted PR gate without a separate restricted worker and trusted toolchain.
