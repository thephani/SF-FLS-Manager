# SF FLS Manager user guide

[Quick start](../README.md#quick-start)

## Workspace discovery

The extension scans your workspace for:

- Profiles: `**/force-app/main/default/profiles/**/*.profile-meta.xml`
- Permission sets: `**/force-app/main/default/permissionsets/**/*.permissionset-meta.xml`
- Objects and fields: `**/force-app/main/default/objects/**`

In multi-root VS Code workspaces, the extension uses the first workspace folder as the active project.

## Fields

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

## Saved configuration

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

If you reuse a configuration after creating a field, clear **CREATE** for that field before applying it again.

## Selecting targets

The picker shows duplicate target names once. Switching tabs preserves unsaved field rules, selections, and search terms.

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

## How changes are applied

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

## Troubleshooting

- **“I don’t see any profiles or permission sets”**
  - Check that your project uses the standard SFDX layout under `force-app/main/default/...`.
  - Make sure you have `*.profile-meta.xml` and/or `*.permissionset-meta.xml` files.

- **“Run did nothing” / “Apply FLS Changes is disabled”**
  - Confirm you have at least one field rule configured.
  - Confirm at least one profile or permission set is checked (unless you are only creating new custom fields with **CREATE**).
  - Confirm there are no duplicate or invalid field API names or invalid **CREATE** settings highlighted in red.
  - Remember: if a field is marked for removal (`🗑`) and doesn’t exist in a file, that file won’t change.
