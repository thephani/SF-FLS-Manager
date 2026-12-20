# SF FLS Manager

**Create Salesforce fields, update field-level security (FLS) in bulk, and keep Git diffs small.**

[![VS Code 1.85 or later](https://img.shields.io/badge/VS_Code-1.85%2B-007ACC)](https://marketplace.visualstudio.com/items?itemName=thephani.sf-fls-manager)
[![MIT license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[Install from Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=thephani.sf-fls-manager) · [User guide](docs/user-guide.md) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/thephani/SF-FLS-Manager/issues)

## Demo

[**▶ Watch the 37-second demo (MP4)**](images/demo.mp4)

[![SF FLS Manager in VS Code with field rules above the selected profiles and permission sets. Click to open the demo.](images/screenshot.png)](images/demo.mp4)

## Why use SF FLS Manager?

Configure a field once in VS Code and apply the same rule to every selected profile and permission set. The extension edits local Salesforce DX metadata. You review, commit, and deploy the changes through your usual workflow.

| Feature | What you can do |
| --- | --- |
| Bulk permissions | Grant read or edit access, or remove a field permission from selected targets. |
| Custom fields | Generate metadata for [14 field types](docs/user-guide.md#fields), including picklists. |
| Focused Git diffs | Change only the affected `<fieldPermissions>` blocks while preserving comments, indentation, and line endings. |
| Local validation | Catch duplicate field names, unknown fields, and invalid field settings before applying changes. |
| Saved configuration | Share rules and target selections through [`.fls.config.json`](docs/user-guide.md#saved-configuration). |

## Quick start

Use **VS Code 1.85 or later** and a Salesforce DX project with metadata under `force-app/main/default`. In a multi-root workspace, the extension uses the first folder.

1. Open your project. In Extensions, search for `@id:thephani.sf-fls-manager` and select **Install**.
2. Open the Command Palette (`Ctrl+Shift+P` or `Cmd+Shift+P`) and run **Salesforce: Open FLS Commit Manager**.
3. Select **Add Field**, enter an existing local field such as `Account.Customer_Tier__c`, and choose **READ** or **EDIT**. Leave **CREATE** off for existing fields.
4. In **Targets**, select the profiles and permission sets to update. Check **Selected Targets** before applying.
5. Click **Apply FLS Changes**. Review the Git diff and any new files in Source Control before committing.

## Example: give sales users edit access

Suppose 10 profiles and 15 permission sets already have read-only access to `Account.Customer_Tier__c`. Add one rule, check **EDIT** (which also enables **READ**), and select all 25 targets. Each matching block changes by one line.

```diff
 <fieldPermissions>
-    <editable>false</editable>
+    <editable>true</editable>
     <field>Account.Customer_Tier__c</field>
     <readable>true</readable>
 </fieldPermissions>
```

For a **new field**, check **CREATE**, choose an existing object folder, and enter the label, type, and required settings. The extension writes the field metadata before applying permissions. Leave all targets unchecked to create only the field.

## FAQ

**Do I need to authenticate or deploy?**

No Salesforce login is required to edit local files. The extension neither commits nor deploys changes. Deploy separately when you want them in your org.

**Why is an existing field marked as unknown?**

The extension checks local field metadata and existing FLS entries. A field that exists only in your org may be missing locally. [Check workspace discovery](docs/user-guide.md#workspace-discovery).

**How do I remove a permission?**

Check the trash icon in the field row and apply the change. This removes the permission block from selected files. The **×** button only removes the row from the editor.

## Contributing

See [Contributing](CONTRIBUTING.md) for local setup and tests, or the [release guide](docs/releasing.md) for publishing.

## License

[MIT](LICENSE)
