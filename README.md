## SF-FLS-MANAGER

> Salesforce FLS Commit Manager is a VS Code extension that lets you review and update Field-Level Security (FLS) for many profiles and permission sets at once – without hand-editing XML.
> 
> It’s built for Salesforce devs and admins working with source-tracked projects (`force-app/...`) who want a clear, repeatable way to apply the same FLS rules across multiple targets.

## Quick start

1. Open your Salesforce DX project in VS Code.
2. Install / run the **SF-FLS-MANAGER** extension.
3. Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and run
   **Salesforce: Open FLS Commit Manager**.
4. In **Step 1**, add the fields and access levels you care about. Check **Create** when the field metadata should be created first.
5. In **Step 2**, tick the profiles and permission sets you want to update.
6. Click **Apply FLS Changes**.
7. Review the Git diff and commit when you’re happy.

<img width="3320" height="1908" alt="image" src="https://github.com/user-attachments/assets/0ca15d66-5835-4372-8fb2-d084af9de3ca" />

---

### What it does

- Central place to define FLS rules for fields.
- Optional custom field creation before FLS is applied.
- One click to push those rules to:
  - Multiple **profiles** (`*.profile-meta.xml`)
  - Multiple **permission sets** (`*.permissionset-meta.xml`)
- Simple “add/update vs remove” switch per field.
- Clean, minimal diffs – files are only changed when something in FLS actually changes.
- Explicit target selection – unchecked profiles and permission sets are skipped.
- Saved target selections – profiles and permission sets are stored with your field rules in `.fls.config.json`.
- Workspace-scoped discovery – profiles and permission sets are read from the active project folder, with duplicate names collapsed in the picker.
- Inline validation for missing dots in `Object.Field`, duplicate field API names, unknown local fields, create-field settings, and missing targets.
- Full-width field editor with selected targets and target pickers below it in a 40/60 split.

The extension scans your workspace for:

- Profiles: `**/force-app/main/default/profiles/**/*.profile-meta.xml`
- Permission sets: `**/force-app/main/default/permissionsets/**/*.permissionset-meta.xml`
- Objects and fields: `**/force-app/main/default/objects/**`

In multi-root VS Code workspaces, the extension uses the first workspace folder as the active project.

---

### Step 1 – Add / remove fields

Describe *what* FLS you want:

- Add one row per field:
  - **Create** – create a new custom field metadata file before applying FLS.
  - **Object** – the Salesforce object that will prefix generated custom field API names.
  - **Label** – the field label. When **Create** is checked, typing a label auto-generates the field API name.
  - **Field API Name** – e.g. `Account.Type`, `Contact.Test__c`.
  - **Object / Label / Type / Len / Prec / Scale / Description / Help Text** – metadata settings used only when **Create** is checked.
    - Generated custom field API names use `Object.Words_Only__c` format.
    - The generated field name trims whitespace, converts separators to underscores, drops unsupported characters, and ends in `__c`.
    - Irrelevant metadata inputs are disabled by field type. For example, Text uses **Len** and disables **Prec** and **Scale**.
    - Text and Text Area default **Len** to `255`.
    - Text Area Long and Text Area (Rich) default **Len** to `32768`.
    - Description and Help Text appear at the end of the row and are written to metadata even when blank.
    - Picklist values can be entered one per line, or separated with commas/semicolons. Generated picklists use a restricted value set and make the first value the default.
  - **Readable** – grant read access.
  - **Editable** – grant edit access. Turning this on automatically turns on **Readable**.
- Trash icon in the first column deletes the row from the configuration.
- Trash can checkbox column:
  - When checked, this rule means “remove this field permission” from the selected targets.
  - Use this when you want to strip access that may already exist.
- Field API names must include the object and field separated by a dot.
- Duplicate field API names are highlighted and must be fixed before you can apply changes.
- Existing fields are validated against local source metadata and existing FLS entries in profiles and permission sets.
- Standard fields such as `Account.Type` are allowed when they already appear in local target FLS metadata.
- Unknown fields such as `Account.Hello` are blocked unless they exist locally or are created by the current run.

When **Create** is checked:

- The object folder must already exist under `force-app/main/default/objects`.
- The object must be selected before a generated API name is valid.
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

The top command bar shows how many field rules, selected targets, and total operations are currently configured.
The **Selected Targets** panel shows which profiles and permission sets are currently selected in Step 2.

All of this is stored in a single config file at the workspace root:

- `.fls.config.json`

You can commit this file and share it with your team. The file stores field rules plus the selected profiles and permission sets:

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
  "profiles": ["Admin"],
  "permissionSets": ["Sales_User"]
}
```

---

### Object Permissions

Between the Fields panel and the targets, an **Object Permissions** panel configures object-level CRUD:

- One row per object with **Create**, **Read**, **Update**, and **Delete** checkboxes.
- The same trash-can flag removes an existing object permission from the selected targets.
- Objects are validated against local source metadata, and duplicate rows are highlighted.
- Only the four `allow*` tags are managed. `viewAllFields`, `viewAllRecords`, and `modifyAllRecords` are high-privilege settings this extension never grants on its own, and are preserved untouched when they already exist.

Object rules are stored in `.fls.config.json` under `objects`:

```json
{
  "objects": [
    { "object": "Account", "create": true, "read": true, "update": true, "delete": false },
    { "object": "Contact", "create": false, "read": true, "update": false, "delete": false }
  ]
}
```

Field and object rules are applied together in a single edit pass, so both land in one diff.

---

### Step 2 – Pick where to apply it

Decide *where* the rules from Step 1 will run:

- A search box filters both lists by name.
- **Profiles** and **Permission Sets** each have:
  - A checkbox column to include/exclude each item.
  - A header checkbox to select or clear all currently visible rows.
  - A **Name** column (taken from the file name, e.g.  
    `Sales Manager.profile-meta.xml` → `Sales Manager`).
- Existing selections are reloaded from `.fls.config.json` when present.
- If no profiles or permission sets are checked, the apply button stays disabled and the extension will not update every file by accident.
- As you change selections, the preview in Step 1 updates.

When ready, click **Apply FLS Changes**:

- Your current rules and selections are saved to `.fls.config.json`.
- Any rows marked **Create** generate `.field-meta.xml` files first.
- The extension updates just the selected profiles and permission sets.
- A notification tells you how many of each were updated and how many fields per target.

---

### How changes are applied (simple view)

You don’t need to touch XML, but here’s what happens under the hood:

- For every selected profile or permission set:
  - Rows marked **Create** first write a field metadata file at:
    `force-app/main/default/objects/<Object>/fields/<Field>.field-meta.xml`
  - For each field row **without** Delete checked:
    - If the field permission is missing, it’s added.
    - If it exists, readable/editable are updated to match your checkboxes.
  - For each field row **with** Delete checked:
    - If the field permission exists, it’s removed.
    - If it doesn’t exist, that file is left exactly as-is.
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

- **“Run did nothing”**
  - Confirm you have at least one field in Step 1.
  - Confirm at least one profile or permission set is checked in Step 2.
  - Confirm there are no duplicate field API names highlighted in the Fields table.
  - Remember: if a field is marked Delete and it doesn’t exist in a file, that file won’t change.

- **“I see duplicate profile or permission set names”**
  - Restart the Extension Development Host after rebuilding.
  - Check whether the same Salesforce project is open more than once in a multi-root workspace.
  - The picker de-duplicates matching file names inside the active project folder.

- **“I want to see what will change”**
  - Use Git (or your VCS) to review the diff after running **Apply FLS Changes**.
  - If you don’t like the result, simply discard the changes and adjust the rules or selections.

If behavior ever looks off, your source control is your safety net – roll back, tweak the configuration in the manager, and run again. 
