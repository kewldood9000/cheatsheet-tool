# Cheatsheet Builder — agent instructions

## Repository and synchronization

- Canonical remote: https://github.com/kewldood9000/cheatsheet-tool.git
- Deployment branch: `main`; expected local upstream: `origin/main`.
- At the start of development, inspect the local repository root, current branch, working tree, staged changes, remote URL and upstream. Verify remote identity before fetching or pushing.
- Fetch with authorized network access and compare histories before integrating. Prefer fast-forward integration. Preserve all local files and remote history. If histories diverge or conflicts arise, do not silently overwrite changes; reconcile non-destructively.
- Never force-push (including force-with-lease), perform destructive resets or cleans, rewrite published history, or bypass branch protection.
- On authentication errors or HTTP 403, check the remote, authenticated account and repository write permissions. Use approved GitHub CLI or Git Credential Manager authentication. Request user approval for authentication or network access whenever required. Never expose tokens or store credentials in repository files or remote URLs.

## Development and publication workflow

1. Implement requested changes locally without undoing unrelated user edits.
2. Run appropriate tests and review the diff. Existing browser regression suites: `node test.cjs`, `node studio.test.cjs`, and `node controls.test.cjs`. Consult DEVELOPMENT_STATUS.md for dependencies and test artifacts. Test relevant UI behavior. Report failures or unavailable tests; do not claim unverified changes passed.
3. Leave the changes available for the user's local review. Do not automatically publish application changes before the user approves them.
4. When the user says **"send changes to github"** or otherwise explicitly requests publication, inspect the approved local changes, check for secrets/private study materials, stage only intended files, and commit with a descriptive message. Reuse an existing intended commit if already committed; do not create empty commits.
5. Fetch and check the upstream again; push to `origin/main` normally, never with force. Preserve local commits and report any blockers, conflicts or authorization requirements.
6. Verify the remote main branch contains the intended commit and local main tracks origin/main. Check GitHub Actions for the matching Pages deployment; report whether triggered, pending, successful or failed.
7. Report tests, commit SHA and message, push verification, deployment status and limitations. Keep credentials private.

The publication command authorizes this workflow without an additional routine confirmation, subject to required authentication/network approvals and unresolved conflicts. If the environment cannot access the local checkout, distinguish remote-only changes from local synchronization. Never claim that local files were inspected, tested or uploaded when they were not accessible.
