import * as assert from 'assert';
import {
  applyFieldPermissionsToXml,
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
