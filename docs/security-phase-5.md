# Phase 5 — Security model and Windows isolation

## Enforced in the current Phase 5 slice

- Agent permissions remain deny-by-default for filesystem read/write and network.
- The tool registry and per-agent allowlist are checked immediately before execution.
- A manual-mode tool call creates one approval request linked to one tool execution.
- Approval parameters are serialized canonically with serde_json and hashed as SHA-256 over tool_id + LF + canonical_params.
- Approve once recomputes and compares the stored hash, atomically consumes a pending approval, rechecks the registry, agent allowlist, schema and capability permissions, then executes only that action.
- CRITICAL risk is refused by the runtime even if the agent is in automatic mode.
- Reject consumes the pending request. Revoke disables that tool for that agent and revokes its pending requests.
- STOP ALL cancels every in-memory agent CancellationToken and marks active database runs cancelled.
- Audit events and mission messages are persisted locally. Audit metadata must never contain API keys, credentials, or authorization headers.

## Windows isolation status

No external process execution, shell, PowerShell, or arbitrary code execution is exposed by the product. Therefore there is currently no child process to contain with a Job Object.

- Job Objects: not implemented. If external process support is ever introduced, it must be created suspended, assigned to a kill-on-job-close Job Object, and only then resumed. Resource limits need explicit product policy and tests.
- ACL: not modified by the application. File operations run under the current Windows user token and inherit the user's filesystem ACLs. The app does not claim a separate Windows security principal.
- AppContainer: research only; not enabled. Tauri/WebView2 packaging, brokered filesystem access, networking capabilities, and compatibility must be evaluated before adoption.
- TOCTOU: canonical-path and reparse-point checks reduce traversal risks but do not provide a kernel-enforced sandbox. A hostile concurrent filesystem mutation may still race path validation.
- STOP ALL: cancellation is cooperative. It aborts supported async requests and runtime loops; it cannot reverse a completed filesystem write or guarantee interruption of an OS call already in progress.

## Remaining Phase 5 work

- Keep the agent waiting for an approval decision and deliver the approved tool result back into the same model turn.
- Add first-class fs_delete, per-agent iteration/timeout/budget controls to the Security editor and enforce them at runtime.
- Add risk_level to every audit event and complete date filtering in the Activity UI.
- Add native Windows Job Object/ACL/AppContainer research prototype only if the product introduces external process execution.
- Add integration tests for concurrent approval consumption, revocation races, STOP ALL, and Windows reparse points.
