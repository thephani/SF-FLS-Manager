# SF-FLS-MANAGER — Next Steps

Status snapshot: repo at `package.json` version `2.1.0`; Marketplace shows `2.0.0` as the published version.

Marketplace numbers as of 2026-10-01: 426 downloads, 20 installs, 4.45 weighted rating, published since 2026-01-08.

---

## 1. What the extension does today

VS Code extension that defines Field-Level Security (FLS) rules once in a committable `.fls.config.json` and pushes them across many profiles and permission sets, instead of hand-editing XML.

- Entry point: single command `salesforce.openFlsConfigBuilder` (`src/extension.ts:62`)
- Implementation: one file, `src/extension.ts` (~2,449 lines), webview + `fast-xml-parser`
- Discovery: `**/force-app/main/default/{profiles,permissionsets,objects}/**`
- Optional custom field creation (14 field types) before FLS is applied (`createConfiguredFields`, `src/extension.ts:551`)
- First workspace folder is the active project in multi-root workspaces

## 2. Verified gaps

Each item below was checked against the code, not inferred.

### 2.1 Only `fieldPermissions` was handled — PARTIALLY FIXED

`objectPermissions` are now supported. `tabVisibilities`,
`recordTypeVisibilities`, and `classAccesses` remain unhandled — see Remaining below.

`rg` for `objectPermissions`, `tabVisibilities`, `recordTypeVisibilities`, `classAccesses` returns zero hits. The extension never touches object-level CRUD, tab visibility, record type visibility, Apex class access, or user permissions.

Impact: partial coverage of the permission model. Existing config, webview, and target-selection plumbing can be reused, so this is a new rule type plus a sibling updater next to `updateFieldPermissionsObject` (`src/extension.ts:817`).

### 2.2 Every touched file gets reformatted — FIXED

Resolved by replacing the parse/rebuild write path with surgical text editing. See "Completed work" below.

Ran the actual parser/builder configuration from `src/extension.ts:456` against a representative 4-space-indented profile:

- XML declaration and `xmlns` survive
- Whole file comes back at 2-space indentation

Parsing discards original whitespace and the builder does not restore it, so any file not already at 2 spaces gets a full-file diff.

Impact: contradicts the README claim of "clean, minimal diffs". The no-op skip works (files with no actual change are left alone), but the first real change reformats the entire file. This trains users to distrust the diff, which undermines the tool's core value proposition.

### 2.3 No dry-run

README directs users to review the Git diff afterward as the safety net. A "Preview changes" mode with per-file before/after and an exact operation count would move that from a post-hoc check to a pre-flight check.

### 2.4 No tests

`package.json` has `"test": "echo \"No tests configured\""`. Given 2.2, a round-trip fidelity test is the highest-value first test.

### 2.5 Release drift

`package.json` is at `2.1.0` but the Marketplace lists only `2.0.0`. Version 2.1.0 was committed through the release workflow with `publish_marketplace=false` and never shipped.

## 3. Feature roadmap

### Tier 1 — high value, low effort

- [x] **Object permissions** (Create/Read/Update/Delete) — done: `objects` in config, webview panel, single-pass apply
- [ ] **Dry-run preview** with per-file diff summary
- [x] **Indentation-preserving writer** — fixes 2.2 (done: `src/flsTextEditor.ts` + tests)
- [ ] **Publish 2.1.0** to Marketplace — closes release drift

### Tier 2 — high value, medium effort

- [ ] **Tab visibility** and **record type visibility** rules
- [ ] **Permission set group** support — Salesforce's answer to profile sprawl, relevant to teams migrating off profiles
- [ ] **Undo last apply** — snapshot plus restore
- [ ] **FLS audit / report view** — scan all profiles and show who can see what. Turns a write tool into a governance tool, which is what security teams actually buy.

### Tier 3 — differentiation

- [ ] **Org-aware validation** — connect to a sandbox, verify fields exist, warn on fields that will not deploy
- [ ] **CLI mode** — `sf fls apply --config .fls.config.json` so the same config runs in CI or a pre-commit hook. Turns a personal tool into a team standard.
- [ ] **Import/export FLS** between orgs or sandboxes

Suggested sequence: Tier 1 → the audit view → CLI mode. The audit view and CLI are what make the extension survive a tool budget review; everything else is table stakes.

## 4. Marketing plan

The number to fix: 426 downloads against 20 installs is roughly 4% conversion. That points at top-of-funnel — people who do not already know the tool are not finding it — rather than a failure once tried.

### 4.1 Foundation (fix the funnel before driving traffic)

- [ ] **Rename and reposition.** "SF-FLS-MANAGER" reads like an internal tool. Buyer language is "permission management", "access control", "security review". Consider `Salesforce Permission Manager` and lead with the problem: *"Review and update field-level security across every profile and permission set without hand-editing XML"* — not the mechanism.
- [ ] **Screenshot to short GIF.** One static screenshot exists today. A 30-second loop showing "select 8 profiles → check Read/Edit → Apply" is worth more than any copy change.
- [ ] **Marketplace hygiene.** No badges, `categories: ["Other"]`, no topics/tags, single screenshot. Add tags (`salesforce`, `permission-set`, `fls`, `security`, `sfdx`), fix categories, and mark the README with the current published version.
- [ ] **Request reviews from existing users.** A 4.45 average needs more samples to rank well.

### 4.2 Content engine

- [ ] **Answer high-intent search queries.** Targets: *"how to grant field level security to permission set"*, *"Salesforce profile vs permission set best practice"*, *"FLS review checklist before release"*. Write 4–6 posts, each ending with the extension as the practical shortcut. Slow, compounding, and matches how developers find tooling.
- [ ] **Community presence.** r/salesforce, Salesforce Architects, Trailhead modules, SalesforceBen. Publish the permission-audit walkthrough rather than a product announcement — the audience is exactly the ICP.
- [ ] **Use the audit view as the hook.** "Run this before every release to see exactly who has access to what" is a story. "Set FLS via JSON" is not.

### 4.3 Community

- [ ] **Lean into open source.** MIT licensed and on GitHub already — add `CONTRIBUTING.md` and issue templates. Contributors become distribution.
- [ ] **Interview the 20 installers.** Ask what they use it for and what breaks. 20 users is a feedback panel, not a metric. Their answers should drive Tier 2 prioritization.

### 4.4 90-day target

Fix naming, publishing, GIF, and tags first (cheap, compounds). Publish 2.1.0 plus the audit view as the flagship feature. Then 5–6 search-targeted posts and a couple of community posts.

Realistic goal: 500–1,500 installs, driven by the audit view being genuinely useful to security-minded admins rather than by promotion.

## 5. Completed work

### Indentation-preserving FLS writes (item 2.2)

**Status: implemented, tests passing.** Not yet published to the Marketplace.

Root cause was broader than indentation alone. A full `XMLParser` -> `XMLBuilder`
round-trip through fast-xml-parser 4.5.3 is lossy for this file type:

- XML comments are dropped entirely
- text values are trimmed
- entities are re-encoded (`"` -> `&quot;`, `'` -> `&apos;`)
- `preserveOrder` rebuild emits invalid output

Fix: new dependency-free module `src/flsTextEditor.ts` that rewrites only the
`<fieldPermissions>` blocks that actually change, leaving every other byte
untouched. `applyFlsToProfiles` now calls it instead of rebuilding the document,
and the dead `updateFieldPermissionsObject` helper was removed (net -87 lines in
`src/extension.ts`).

Behavior preserved: no-op writes are still skipped, new blocks insert
alphabetically, removals do not leave blank lines, and indentation and line
endings are detected per file.

Verification:
- `npm test` — 10/10 passing (`src/test/flsTextEditor.test.ts`)
- `npx tsc --noEmit -p ./` — clean
- End-to-end against a representative profile: 4 changed lines out of 27,
  comment and `&amp;` entity intact, unrelated sections byte-identical
- `.vscodeignore` updated so compiled tests stay out of the VSIX (verified by
  simulating the vsce filter; an actual `vsce package` run was blocked by
  sandbox network access)

### Object-level permissions (item 2.1, partial)

**Status: implemented, tests passing.** Not yet published to the Marketplace.

Adds Create/Read/Update/Delete rules alongside field FLS. Field and object rules
are applied in a single edit pass, so both land in one diff.

- `objects` array in `.fls.config.json`, backward compatible with configs that
  only have `fields`
- New Object Permissions panel in the webview with duplicate and
  unknown-object validation
- Only the four `allow*` tags are managed. `viewAllFields`, `viewAllRecords`,
  and `modifyAllRecords` are never granted implicitly and are preserved
  verbatim when they already exist — verified by test and end-to-end run
- Text editor refactored to a shared `BlockSpec` engine so field and object
  blocks use one code path

Verification:
- `npm test` — 15/15 passing
- `npx tsc --noEmit -p ./` — clean
- Webview JS syntax-checked by parsing the emitted `<script>` block
- End-to-end: field + object rules on one profile produced valid, correctly
  ordered XML with `userPermissions` intact

### Remaining

- Tab visibility and record type visibility (Tier 2, still open)
- Dry-run preview
- Publish to Marketplace. Item 2.5 (release drift) is unchanged — the
  Marketplace still shows 2.0.0.
