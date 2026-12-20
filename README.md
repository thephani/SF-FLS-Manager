## SF-FLS-MANAGER

> Salesforce FLS Commit Manager is a VS Code extension that lets you review and update Field-Level Security (FLS) — and optionally create custom field metadata — across many profiles and permission sets at once, without hand-editing XML.
>
> It’s built for Salesforce devs and admins working with source-tracked projects (`force-app/...`) who want a clear, repeatable way to apply the same FLS rules across multiple targets with minimal, surgical diffs.

## Quick start

1. Open your Salesforce DX project in VS Code.
2. Install / run the **SF-FLS-MANAGER** extension.
3. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run
   **Salesforce: Open FLS Commit Manager**.
4. In **Fields**, add the fields and `READ`/`EDIT` access levels you want. Check **CREATE** when custom field metadata should be generated first.
5. In **Targets**, tick the profiles and permission sets you want to update.
6. Click **Apply FLS Changes**.
7. Review the Git diff and commit when you’re happy.

![Salesforce FLS Commit Manager](images/screenshot.png)

---

### What it does

- Central place to define Field-Level Security (FLS) rules for fields.
- Optional custom field creation (14 Salesforce field types) before FLS is applied.
- One click to push those rules to:
  - Multiple **profiles** (`*.profile-meta.xml`)
  - Multiple **permission sets** (`*.permissionset-meta.xml`)
- Simple add/update vs remove switch per field.
- Surgical, minimal XML diffs – only changed `<fieldPermissions>` blocks are rewritten, preserving original indentation, line endings (`LF`/`CRLF`), XML comments, entities, and unrelated sections; unchanged files are skipped.
- Explicit target selection – unchecked profiles and permission sets are skipped.
- Saved target selections – profiles and permission sets are stored alongside your field rules in `.fls.config.json`.
- Preserved webview state – unsaved field rules, target selections, and search terms survive switching away from and back to the extension tab.
- Workspace-scoped discovery – profiles, permission sets, objects, and fields are read from the active project folder, with duplicate target names collapsed in the picker.
- Inline validation for missing dots in `Object.Field`, duplicate field API names, unknown local fields, create-field settings, and missing targets.
- Full-width **Fields** editor above **Selected Targets** and **Targets** in a 40/60 split.

The extension scans your workspace for:

- Profiles: `**/force-app/main/default/profiles/**/*.profile-meta.xml`
- Permission sets: `**/force-app/main/default/permissionsets/**/*.permissionset-meta.xml`
- Objects and fields: `**/force-app/main/default/objects/**`

In multi-root VS Code workspaces, the extension uses the first workspace folder as the active project.

---

### Fields

Describe *what* FLS (and optional new custom fields) you want:

- Add one row per field with **Add Field**:
  - **`×` button** (first column) – deletes the row from the editor.
  - **Trash icon checkbox (`🗑`)** (second column) – marks the rule to **remove** this field permission from the selected targets. Checking it turns off and disables **CREATE** and skips local-field existence validation so stale permissions can still be removed.
  - **CREATE** – create a new custom field metadata file before applying FLS.
  - **Object** – the Salesforce object that prefixes generated custom field API names.
  - **Label** – the field label. When **CREATE** is checked, typing a label auto-generates the field API name.
  - **Field API Name** – e.g. `Account.Type`, `Account.Customer_Tier__c`.
  - **Object / Label / Type / Len / Prec / Scale / Picklist Values / Description / Help Text** – metadata settings used only when **CREATE** is checked:
    - Generated custom field API names use `Object.Words_Only__c` format (trims whitespace, converts separators to underscores, drops unsupported characters, and ends in `__c`).
    - Irrelevant metadata inputs are disabled by field type. For example, Text uses **Len** and disables **Prec**, **Scale**, and **Picklist Values**.
    - **Text** and **Text Area** default **Len** to `255` (valid range `1–255`).
    - **Text Area Long** and **Text Area (Rich)** default **Len** to `32768` (valid range `256–131072`) and emit `visibleLines` (default `3`, configurable `2–50` in `.fls.config.json`).
    - **Number** defaults **Prec** to `18` and **Scale** to `0`; **Currency** and **Percent** default **Scale** to `2` (**Prec** `1–18`, **Scale** `0–17` and less than **Prec**).
    - **Picklist Values** accepts entries one per line or separated by commas/semicolons. Generated picklists use a restricted value set with the first value marked default.
    - **Description** and **Help Text** appear at the end of the row and are written to metadata even when blank.
  - **READ** – grant read access. Turning this off automatically turns off **EDIT**.
  - **EDIT** – grant edit access. Turning this on automatically turns on **READ**.
- Validation rules:
  - Field API names must include the object and field separated by a dot (`Object.Field`).
  - Duplicate field API names are highlighted and must be fixed before you can apply changes.
  - Existing fields are validated against local source metadata and existing FLS entries in profiles and permission sets.
  - Standard fields such as `Account.Type` are allowed when they already appear in local target FLS metadata.
  - Unknown fields such as `Account.Hello` are blocked unless they exist locally, are created by the current run, or are marked for removal.

When **CREATE** is checked:

- The object folder must already exist under `force-app/main/default/objects`.
- An **Object** must be selected and **Label** / **Type** must be populated.
- The field API name must end in `__c`.
- The field must not already exist in source metadata.
- Supported field types are:
  - Text
  - Text Area
  - Text Area Long
  - Text Area (Rich)
  - Number
  - URL
  - Currency
  - Checkbox
  - Email
  - Date
  - DateTime
  - Percent
  - Phone
  - Picklist

The sticky top command bar shows how many **fields**, **targets**, and total **operations** (`fields × targets`) are currently configured, alongside inline validation messages.

All rules and target selections are stored in a single config file at the workspace root:

- `.fls.config.json`

You can commit this file and share it with your team:

```json
{
  "fields": [
    {
      "field": "Account.Type",
      "readable": true,
      "editable": false,
      "remove": false
    },
    {
      "field": "Account.Customer_Score__c",
      "label": "Customer Score",
      "description": "Internal score used to prioritize account follow-up.",
      "inlineHelpText": "Enter a whole number score for this account.",
      "type": "Number",
      "precision": 18,
      "scale": 0,
      "readable": true,
      "editable": true,
      "remove": false,
      "create": true
    },
    {
      "field": "Account.Customer_Tier__c",
      "label": "Customer Tier",
      "type": "Picklist",
      "picklistValues": ["Bronze", "Silver", "Gold"],
      "readable": true,
      "editable": true,
      "remove": false,
      "create": true
    }
  ],
  "profiles": ["Admin", "Sales Manager"],
  "permissionSets": ["Sales_User"]
}
```

---

### Selected Targets & Targets

Choose *where* the field rules will run:

- A search box filters both **Profiles** and **Permission Sets** live and updates each list’s `X found` count badge.
- **Profiles** and **Permission Sets** each have:
  - A checkbox column to include/exclude each item.
  - A header checkbox to select or clear all currently visible rows (with an indeterminate state when partially selected).
  - A **Name** column taken from the file name (e.g. `Sales Manager.profile-meta.xml` → `Sales Manager`).
- The **Selected Targets** panel displays chip badges and `X selected` counts that update live as you pick targets.
- Existing selections are reloaded from `.fls.config.json` when present.
- If no profiles or permission sets are checked, **Apply FLS Changes** stays disabled (preventing accidental bulk edits) *unless* at least one field row has **CREATE** checked, in which case custom field metadata files are created without modifying any profile or permission set.

When ready, click **Apply FLS Changes**:

- Your current rules and selections are saved to `.fls.config.json`.
- Any rows marked **CREATE** generate `.field-meta.xml` files first.
- The extension updates only the selected profiles and permission sets.
- A notification summarizes created fields (if any), updated profiles and permission sets, field count per target, and total operations.

---

### How changes are applied (simple view)

You don’t need to touch XML, but here’s what happens under the hood:

- Rows marked **CREATE** first write a custom field metadata file at:
  `force-app/main/default/objects/<Object>/fields/<Field>.field-meta.xml`
- For every selected profile or permission set, FLS updates run through a surgical text-based editor:
  - For each field row **without** remove (`🗑`) checked:
    - If the `<fieldPermissions>` block is missing, it is inserted alphabetically.
    - If it exists, only `<readable>` and `<editable>` are updated in place.
  - For each field row **with** remove (`🗑`) checked:
    - If the `<fieldPermissions>` block exists, it is removed cleanly (including its trailing line break so no blank line is left behind).
    - If it doesn’t exist, that file is left untouched.
- Original file indentation, line endings (`LF` / `CRLF`), XML comments, entities, and unrelated metadata sections are preserved verbatim.
- Files are only rewritten when at least one permission actually changed, keeping diffs small and meaningful.

---

### Development (VS Code extension)

- Install dependencies: `npm install`
- Build once: `npm run compile`
- Watch mode: `npm run watch`
- Run tests: `npm test` (compiles, then runs the FLS text-editor suite)
- Run the extension:
  - In VS Code, add an "Extension" debug configuration if you don't have one yet.
  - Start debugging to launch the Extension Development Host.

Build output is generated in `out/` and should not be committed.

### Release automation

The repository includes a manual GitHub Actions workflow: **Release Extension**.

Use it from the GitHub **Actions** tab when you are ready to package or publish:

- `version` accepts any `npm version` argument, such as `patch`, `minor`, `major`, `prerelease`, or an exact version like `1.0.1`.
- `publish_marketplace=false` only bumps the version, packages the VSIX, uploads it as a workflow artifact, and pushes the version commit/tag.
- `publish_marketplace=true` also publishes that VSIX to Visual Studio Marketplace.
- `prerelease=true` marks the VSIX and Marketplace publish as a pre-release.

Marketplace publishing requires a repository secret named `VSCE_PAT` containing a Visual Studio Marketplace personal access token.

---

### Troubleshooting

- **“I don’t see any profiles or permission sets”**
  - Check that your project uses the standard SFDX layout under `force-app/main/default/...`.
  - Make sure you have `*.profile-meta.xml` and/or `*.permissionset-meta.xml` files.

- **“Run did nothing” / “Apply FLS Changes is disabled”**
  - Confirm you have at least one field rule configured.
  - Confirm at least one profile or permission set is checked (unless you are only creating new custom fields with **CREATE**).
  - Confirm there are no duplicate or invalid field API names or invalid **CREATE** settings highlighted in red.
  - Remember: if a field is marked for removal (`🗑`) and doesn’t exist in a file, that file won’t change.

- **“I see duplicate profile or permission set names”**
  - Restart the Extension Development Host after rebuilding.
  - Check whether the same Salesforce project is open more than once in a multi-root workspace.
  - The picker de-duplicates matching file names inside the active project folder.

- **“I want to see what will change”**
  - Use Git (or your VCS) to review the diff after running **Apply FLS Changes**.
  - If you don’t like the result, simply discard the changes and adjust the rules or selections.

If behavior ever looks off, your source control is your safety net – roll back, tweak the configuration in the manager, and run again.
