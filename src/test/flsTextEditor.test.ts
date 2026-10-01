import * as assert from 'assert';
import {
  applyFieldPermissionsToXml,
  applyObjectPermissionsToXml,
  detectChildIndent,
  detectEol
} from '../flsTextEditor';

const SAMPLE = `<?xml version="1.0" encoding="UTF-8"?>
<Profile xmlns="http://soap.sforce.com/2006/04/metadata">
    <applicationVisibilities>
        <application>standard__LightningSales</application>
        <visible>true</visible>
    </applicationVisibilities>
    <!-- keep this comment -->
    <description>Sales manager &amp; demo user</description>
    <fieldPermissions>
        <editable>false</editable>
        <field>Account.Type</field>
        <readable>true</readable>
    </fieldPermissions>
    <fieldPermissions>
        <editable>true</editable>
        <field>Account.Name</field>
        <readable>true</readable>
    </fieldPermissions>
    <layoutAssignments>
        <layout>Account-Account Layout</layout>
        <recordType>Account.Business</recordType>
    </layoutAssignments>
</Profile>
`;

function tests(): Array<[string, () => void]> {
  const cases: Array<[string, () => void]> = [];

  cases.push([
    'leaves the document untouched when no rule applies',
    () => {
      const result = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.Type', readable: true, editable: false }
      ]);
      assert.strictEqual(result.changed, false);
      assert.strictEqual(result.xml, SAMPLE);
    }
  ]);

  cases.push([
    'preserves comments, entities and unrelated sections when updating',
    () => {
      const result = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.Type', readable: true, editable: true }
      ]);
      assert.strictEqual(result.changed, true);
      assert.ok(result.xml.includes('<!-- keep this comment -->'));
      assert.ok(result.xml.includes('Sales manager &amp; demo user'));
      assert.ok(result.xml.includes('<layout>Account-Account Layout</layout>'));
      // Only the Account.Type block changed.
      const before = SAMPLE.split('\n');
      const after = result.xml.split('\n');
      assert.strictEqual(before.length, after.length);
      for (let i = 0; i < before.length; i += 1) {
        if (before[i] !== after[i]) {
          assert.ok(
            after[i].includes('<editable>') || after[i].includes('<readable>'),
            `unexpected diff on line ${i + 1}: ${after[i]}`
          );
        }
      }
    }
  ]);

  cases.push([
    'keeps 4-space indentation rather than reformatting',
    () => {
      const result = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.Type', readable: false, editable: false }
      ]);
      assert.ok(result.xml.includes('        <editable>false</editable>'));
      assert.ok(!result.xml.includes('\n  <fieldPermissions>'));
    }
  ]);

  cases.push([
    'inserts a new field alphabetically among existing blocks',
    () => {
      const result = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.AAA_Field__c', readable: true, editable: false }
      ]);
      assert.strictEqual(result.changed, true);
      const fieldOrder = [...result.xml.matchAll(/<field>([^<]+)<\/field>/g)].map((m) => m[1]);
      assert.deepStrictEqual(fieldOrder, [
        'Account.AAA_Field__c',
        'Account.Type',
        'Account.Name'
      ]);
    }
  ]);

  cases.push([
    'removes a block only when it exists',
    () => {
      const removed = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.Name', remove: true }
      ]);
      assert.strictEqual(removed.changed, true);
      assert.ok(!removed.xml.includes('Account.Name'));
      // Removal must not leave a blank line behind.
      assert.ok(!removed.xml.includes('\n\n'));
      const nameBlock =
        '    <fieldPermissions>\n' +
        '        <editable>true</editable>\n' +
        '        <field>Account.Name</field>\n' +
        '        <readable>true</readable>\n' +
        '    </fieldPermissions>\n';
      assert.ok(SAMPLE.includes(nameBlock));
      assert.strictEqual(removed.xml, SAMPLE.replace(nameBlock, ''));

      const absent = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.NotThere__c', remove: true }
      ]);
      assert.strictEqual(absent.changed, false);
      assert.strictEqual(absent.xml, SAMPLE);
    }
  ]);

  cases.push([
    'appends after the last block when alphabetically greatest',
    () => {
      const result = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.ZZZ_Field__c', readable: true, editable: true }
      ]);
      const fieldOrder = [...result.xml.matchAll(/<field>([^<]+)<\/field>/g)].map((m) => m[1]);
      assert.deepStrictEqual(fieldOrder, [
        'Account.Type',
        'Account.Name',
        'Account.ZZZ_Field__c'
      ]);
    }
  ]);

  cases.push([
    'preserves CRLF line endings',
    () => {
      const crlf = SAMPLE.replace(/\n/g, '\r\n');
      const result = applyFieldPermissionsToXml(crlf, [
        { field: 'Account.Type', readable: true, editable: true }
      ]);
      assert.strictEqual(result.changed, true);
      assert.ok(!/[^\r]\n/.test(result.xml));
      assert.ok(result.xml.includes('\r\n        <editable>true</editable>'));
    }
  ]);

  cases.push([
    'handles a profile with no existing fieldPermissions',
    () => {
      const empty = `<?xml version="1.0" encoding="UTF-8"?>
<PermissionSet xmlns="http://soap.sforce.com/2006/04/metadata">
    <description>Ops access</description>
</PermissionSet>
`;
      const result = applyFieldPermissionsToXml(empty, [
        { field: 'Contact.Test__c', readable: true, editable: false }
      ]);
      assert.strictEqual(result.changed, true);
      assert.ok(result.xml.includes('<field>Contact.Test__c</field>'));
      assert.ok(result.xml.includes('</PermissionSet>'));
      assert.strictEqual(result.xml.match(/<fieldPermissions>/g)!.length, 1);
    }
  ]);

  cases.push([
    'escapes XML-special characters in field names',
    () => {
      const result = applyFieldPermissionsToXml(SAMPLE, [
        { field: 'Account.A&B__c', readable: true, editable: false }
      ]);
      assert.ok(result.xml.includes('<field>Account.A&amp;B__c</field>'));
    }
  ]);

  cases.push([
    'adds object permissions to an existing block without touching other tags',
    () => {
      const source = `<?xml version="1.0" encoding="UTF-8"?>
<Profile xmlns="http://soap.sforce.com/2006/04/metadata">
    <objectPermissions>
        <allowCreate>true</allowCreate>
        <allowDelete>false</allowDelete>
        <allowEdit>true</allowEdit>
        <allowRead>true</allowRead>
        <object>Account</object>
        <viewAllFields>false</viewAllFields>
        <viewAllRecords>false</viewAllRecords>
    </objectPermissions>
</Profile>
`;
      const result = applyObjectPermissionsToXml(source, [
        { object: 'Account', create: false, read: true, update: false, delete: false }
      ]);
      assert.strictEqual(result.changed, true);
      // Managed tags updated.
      assert.ok(result.xml.includes('<allowCreate>false</allowCreate>'));
      assert.ok(result.xml.includes('<allowEdit>false</allowEdit>'));
      // Unmanaged high-privilege tags preserved verbatim.
      assert.ok(result.xml.includes('<viewAllFields>false</viewAllFields>'));
      assert.ok(result.xml.includes('<viewAllRecords>false</viewAllRecords>'));
      assert.ok(result.xml.includes('<allowRead>true</allowRead>'));
    }
  ]);

  cases.push([
    'adds a new object permission block alphabetically',
    () => {
      const source = `<?xml version="1.0" encoding="UTF-8"?>
<PermissionSet xmlns="http://soap.sforce.com/2006/04/metadata">
    <objectPermissions>
        <allowCreate>false</allowCreate>
        <allowDelete>false</allowDelete>
        <allowEdit>false</allowEdit>
        <allowRead>true</allowRead>
        <object>Account</object>
    </objectPermissions>
    <objectPermissions>
        <allowCreate>false</allowCreate>
        <allowDelete>false</allowDelete>
        <allowEdit>false</allowEdit>
        <allowRead>true</allowRead>
        <object>Contact</object>
    </objectPermissions>
</PermissionSet>
`;
      const result = applyObjectPermissionsToXml(source, [
        { object: 'Case', create: true, read: true, update: true, delete: false }
      ]);
      assert.strictEqual(result.changed, true);
      const order = [...result.xml.matchAll(/<object>([^<]+)<\/object>/g)].map((m) => m[1]);
      assert.deepStrictEqual(order, ['Account', 'Case', 'Contact']);
      assert.ok(result.xml.includes('<allowCreate>true</allowCreate>'));
    }
  ]);

  cases.push([
    'never grants viewAllFields or modifyAllRecords implicitly',
    () => {
      const source = `<?xml version="1.0" encoding="UTF-8"?>
<Profile xmlns="http://soap.sforce.com/2006/04/metadata">
    <objectPermissions>
        <object>Account</object>
    </objectPermissions>
</Profile>
`;
      const result = applyObjectPermissionsToXml(source, [
        { object: 'Lead', create: true, read: true, update: true, delete: true }
      ]);
      assert.ok(!result.xml.includes('viewAllFields'));
      assert.ok(!result.xml.includes('viewAllRecords'));
      assert.ok(!result.xml.includes('modifyAllRecords'));
    }
  ]);

  cases.push([
    'removes an object permission block only when it exists',
    () => {
      const removed = applyObjectPermissionsToXml(SAMPLE, [{ object: 'Account', remove: true }]);
      assert.strictEqual(removed.xml, SAMPLE);
      assert.strictEqual(removed.changed, false);
    }
  ]);

  cases.push([
    'applies object and field rules in a single pass without interference',
    () => {
      const source = `<?xml version="1.0" encoding="UTF-8"?>
<Profile xmlns="http://soap.sforce.com/2006/04/metadata">
    <fieldPermissions>
        <editable>false</editable>
        <field>Account.Type</field>
        <readable>true</readable>
    </fieldPermissions>
    <objectPermissions>
        <allowCreate>false</allowCreate>
        <allowDelete>false</allowDelete>
        <allowEdit>false</allowEdit>
        <allowRead>false</allowRead>
        <object>Account</object>
    </objectPermissions>
</Profile>
`;
      const fieldResult = applyFieldPermissionsToXml(source, [
        { field: 'Account.Type', readable: true, editable: true }
      ]);
      const both = applyObjectPermissionsToXml(fieldResult.xml, [
        { object: 'Account', create: true, read: true, update: true, delete: false }
      ]);
      assert.ok(both.xml.includes('<editable>true</editable>'));
      assert.ok(both.xml.includes('<allowRead>true</allowRead>'));
      assert.ok(both.xml.includes('<allowCreate>true</allowCreate>'));
      assert.strictEqual(both.xml.match(/<fieldPermissions>/g)!.length, 1);
      assert.strictEqual(both.xml.match(/<objectPermissions>/g)!.length, 1);
    }
  ]);

  cases.push([
    'detects indentation and line endings',
    () => {
      assert.strictEqual(detectChildIndent(SAMPLE), '    ');
      assert.strictEqual(detectEol(SAMPLE), '\n');
      assert.strictEqual(detectEol('a\r\nb'), '\r\n');
      assert.strictEqual(detectChildIndent('<Profile>\n\t<a>1</a>\n</Profile>'), '\t');
    }
  ]);

  return cases;
}

const cases = tests();
let failures = 0;
for (const [name, run] of cases) {
  try {
    run();
    console.log(`  ok  ${name}`);
  } catch (error: any) {
    failures += 1;
    console.log(`FAIL  ${name}`);
    console.log(`      ${error?.message ?? String(error)}`);
  }
}
console.log(`\n${cases.length - failures}/${cases.length} passed`);
if (failures > 0) {
  process.exitCode = 1;
}
