/**
 * Surgical, text-based editing of permission blocks in Salesforce profile /
 * permission set metadata.
 *
 * Why text-based instead of XMLParser -> XMLBuilder:
 * A full parse/rebuild round-trip is lossy for this file type. Verified with
 * fast-xml-parser 4.5.3: XML comments are dropped, text values are trimmed,
 * entities are re-encoded, and `preserveOrder` rebuild emits invalid output.
 * Any of those silently changes files the user did not ask us to touch.
 *
 * This module only rewrites the specific blocks that need to change and
 * leaves every other byte of the file exactly as it was.
 */

export interface FieldPermissionRule {
  field: string;
  readable?: boolean;
  editable?: boolean;
  remove?: boolean;
}

export interface ObjectPermissionRule {
  object: string;
  create?: boolean;
  read?: boolean;
  update?: boolean;
  delete?: boolean;
  remove?: boolean;
}

export interface EditResult {
  xml: string;
  changed: boolean;
}

function escapeXmlValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function readTagValue(inner: string, tag: string): string | undefined {
  const match = inner.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? match[1].trim() : undefined;
}

/** Detects the indentation unit used for the root's child elements. */
export function detectChildIndent(xml: string): string {
  const match = xml.match(/\r?\n([ \t]+)<[A-Za-z_]/);
  return match ? match[1] : '    ';
}

/** Detects the dominant line ending so new content matches the file. */
export function detectEol(xml: string): string {
  return xml.includes('\r\n') ? '\r\n' : '\n';
}

interface BlockSpec {
  /** Element name, e.g. `fieldPermissions`. */
  tagName: string;
  /** Child tag holding the block's identity, e.g. `field`. */
  keyTag: string;
  /** Child tags this module owns, e.g. `['editable', 'readable']`. */
  managedTags: string[];
}

interface ParsedBlock {
  key: string;
  inner: string;
  start: number;
  end: number;
  indent: string;
  childIndent: string;
}

function parseBlocks(xml: string, spec: BlockSpec): ParsedBlock[] {
  const pattern = new RegExp(
    `([ \\t]*)<${spec.tagName}(\\s[^>]*)?>([\\s\\S]*?)</${spec.tagName}>`,
    'g'
  );
  const blocks: ParsedBlock[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(xml)) !== null) {
    const inner = match[3];
    const key = readTagValue(inner, spec.keyTag);
    if (key === undefined || !key) {
      continue;
    }
    const childIndentMatch = inner.match(/\r?\n([ \t]+)<[A-Za-z_]/);
    blocks.push({
      key,
      inner,
      start: match.index,
      end: match.index + match[0].length,
      indent: match[1],
      childIndent: childIndentMatch ? childIndentMatch[1] : `${match[1]}    `
    });
  }
  return blocks;
}

/**
 * Builds a complete block. Children are emitted in the alphabetical order
 * Salesforce metadata uses, which is also the order the extension sorts by.
 */
function buildBlock(
  spec: BlockSpec,
  key: string,
  tagValues: Map<string, string>,
  indent: string,
  childIndent: string,
  eol: string
): string {
  const entries: Array<[string, string]> = [
    ...[...tagValues.entries()].map(([tag, value]) => [tag, value] as [string, string]),
    [spec.keyTag, escapeXmlValue(key)]
  ];
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const body = entries
    .map(([tag, value]) => `${childIndent}<${tag}>${value}</${tag}>`)
    .join(eol);
  return `${indent}<${spec.tagName}>${eol}${body}${eol}${indent}</${spec.tagName}>`;
}

/**
 * Rewrites an existing block's managed tags in place, preserving every other
 * tag (and their order) that this module does not own.
 */
function updateBlockInner(
  spec: BlockSpec,
  block: ParsedBlock,
  tagValues: Map<string, string>
): string {
  // The capture group stops right before `</tag>`, so `block.inner` ends with
  // the closing tag's own line break + indentation. Strip it, edit the body,
  // then re-attach the block's real closing indent.
  const eol = detectEol(block.inner);
  let inner = block.inner;
  if (inner.endsWith(eol + block.indent)) {
    inner = inner.slice(0, inner.length - block.indent.length);
  }

  for (const tag of spec.managedTags) {
    const desired = tagValues.get(tag);
    if (desired === undefined) {
      continue;
    }
    const existing = new RegExp(`<${tag}>[\\s\\S]*?</${tag}>`);
    if (existing.test(inner)) {
      inner = inner.replace(existing, `<${tag}>${desired}</${tag}>`);
    } else {
      // Managed tag absent from an existing block: append it before the close.
      const trailingNewline = /(\r?\n)$/.exec(inner)?.[1] ?? '';
      inner = `${inner.replace(/\r?\n$/, '')}${trailingNewline}${block.childIndent}<${tag}>${desired}</${tag}>`;
    }
  }
  if (!inner.endsWith(eol)) {
    inner = `${inner}${eol}`;
  }
  return inner;
}

function rebuildBlock(
  spec: BlockSpec,
  block: ParsedBlock,
  inner: string
): string {
  // `block.inner` is captured between the opening and closing tags, so it ends
  // just before the closing tag's indentation. Re-attach that indentation.
  return `${block.indent}<${spec.tagName}>${inner}${block.indent}</${spec.tagName}>`;
}

/** Adds a block to a document that has none, placed alphabetically by key. */
function insertTopLevelBlock(
  xml: string,
  spec: BlockSpec,
  key: string,
  tagValues: Map<string, string>,
  indent: string,
  childIndent: string,
  eol: string
): string {
  const openTag = xml.match(/<([A-Za-z_][\w.:-]*)(\s[^>]*)?>/);
  if (!openTag || openTag.index === undefined) {
    return xml;
  }
  const rootClose = xml.lastIndexOf(`</${openTag[1]}>`);
  if (rootClose === -1) {
    return xml;
  }

  const body = xml.slice(openTag.index, rootClose);
  const sibling = /\n([ \t]*)<([A-Za-z_][\w.:-]*)[\s/>]/g;
  let insertAt = -1;
  let siblingMatch: RegExpExecArray | null;
  while ((siblingMatch = sibling.exec(body)) !== null) {
    if (siblingMatch[2] > key && insertAt === -1) {
      insertAt = siblingMatch.index;
    }
  }

  const block = buildBlock(spec, key, tagValues, indent, childIndent, eol);
  const absolute = insertAt === -1 ? openTag.index + body.length : openTag.index + insertAt;
  const addition = insertAt === -1 ? `${eol}${block}` : `${block}${eol}`;
  return xml.slice(0, absolute) + addition + xml.slice(absolute);
}

interface ManagedRule {
  key: string;
  tagValues: Map<string, string>;
  remove: boolean;
}

function applyManagedBlocks(
  xml: string,
  spec: BlockSpec,
  rules: ManagedRule[]
): EditResult {
  const unit = detectChildIndent(xml);
  const eol = detectEol(xml);
  const blocks = parseBlocks(xml, spec);

  // First occurrence wins; later duplicates are left untouched.
  const blockByKey = new Map<string, ParsedBlock>();
  for (const block of blocks) {
    const key = block.key.toLowerCase();
    if (!blockByKey.has(key)) {
      blockByKey.set(key, block);
    }
  }

  const removals: ParsedBlock[] = [];
  const updates = new Map<string, { block: ParsedBlock; inner: string }>();
  const additions: ManagedRule[] = [];

  for (const rule of rules) {
    const existing = blockByKey.get(rule.key.toLowerCase());

    if (rule.remove) {
      if (existing) {
        removals.push(existing);
      }
      continue;
    }

    if (!existing) {
      additions.push(rule);
      continue;
    }

    const inner = updateBlockInner(spec, existing, rule.tagValues);
    if (inner !== existing.inner) {
      updates.set(existing.key.toLowerCase(), { block: existing, inner });
    }
  }

  if (removals.length === 0 && updates.size === 0 && additions.length === 0) {
    return { xml, changed: false };
  }

  let output = xml;
  const edits: Array<{ start: number; end: number; text: string }> = [];
  const removalSet = new Set(removals);

  for (const block of removals) {
    // Consume the trailing line break too, otherwise removing a block that sits
    // between two siblings leaves a blank line behind and pollutes the diff.
    const consumesEol = xml.slice(block.end, block.end + eol.length) === eol;
    edits.push({
      start: block.start,
      end: consumesEol ? block.end + eol.length : block.end,
      text: ''
    });
  }

  for (const update of updates.values()) {
    if (!removalSet.has(update.block)) {
      edits.push({
        start: update.block.start,
        end: update.block.end,
        text: rebuildBlock(spec, update.block, update.inner)
      });
    }
  }

  // Additions are anchored to a neighbouring block so file order is stable.
  for (const addition of additions) {
    const nextBlock = blocks.find(
      (block) => !removalSet.has(block) && block.key.toLowerCase() > addition.key.toLowerCase()
    );
    if (nextBlock) {
      const newBlock = buildBlock(
        spec,
        addition.key,
        addition.tagValues,
        nextBlock.indent,
        nextBlock.childIndent,
        eol
      );
      edits.push({ start: nextBlock.start, end: nextBlock.start, text: `${newBlock}${eol}` });
    } else if (blocks.length > 0) {
      const anchor = blocks[blocks.length - 1];
      const newBlock = buildBlock(
        spec,
        addition.key,
        addition.tagValues,
        anchor.indent,
        anchor.childIndent,
        eol
      );
      edits.push({ start: anchor.end, end: anchor.end, text: `${eol}${newBlock}` });
    } else {
      output = insertTopLevelBlock(
        output,
        spec,
        addition.key,
        addition.tagValues,
        unit,
        `${unit}${unit}`,
        eol
      );
    }
  }

  // Apply edits back-to-front so earlier offsets stay valid.
  edits.sort((a, b) => b.start - a.start);
  for (const edit of edits) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }

  return { xml: output, changed: output !== xml };
}

const FIELD_PERMISSIONS_SPEC: BlockSpec = {
  tagName: 'fieldPermissions',
  keyTag: 'field',
  managedTags: ['editable', 'readable']
};

const OBJECT_PERMISSIONS_SPEC: BlockSpec = {
  tagName: 'objectPermissions',
  keyTag: 'object',
  managedTags: ['allowCreate', 'allowDelete', 'allowEdit', 'allowRead']
};

/** Applies field-level FLS rules, rewriting only changed blocks. */
export function applyFieldPermissionsToXml(
  xml: string,
  rules: FieldPermissionRule[]
): EditResult {
  const managed: ManagedRule[] = rules
    .filter((rule) => !!rule.field && !!rule.field.trim())
    .map((rule) => ({
      key: rule.field.trim(),
      remove: rule.remove === true,
      tagValues: new Map<string, string>([
        ['editable', rule.editable === true ? 'true' : 'false'],
        ['readable', rule.readable === true ? 'true' : 'false']
      ])
    }));
  return applyManagedBlocks(xml, FIELD_PERMISSIONS_SPEC, managed);
}

/**
 * Applies object-level CRUD rules, rewriting only changed blocks.
 *
 * Only the four `allow*` tags are managed. `viewAllRecords`,
 * `viewAllFields`, and `modifyAllRecords` are high-privilege settings that
 * this extension never grants on its own; on an existing block they are
 * preserved untouched.
 */
export function applyObjectPermissionsToXml(
  xml: string,
  rules: ObjectPermissionRule[]
): EditResult {
  const managed: ManagedRule[] = rules
    .filter((rule) => !!rule.object && !!rule.object.trim())
    .map((rule) => ({
      key: rule.object.trim(),
      remove: rule.remove === true,
      tagValues: new Map<string, string>([
        ['allowCreate', rule.create === true ? 'true' : 'false'],
        ['allowDelete', rule.delete === true ? 'true' : 'false'],
        ['allowEdit', rule.update === true ? 'true' : 'false'],
        ['allowRead', rule.read === true ? 'true' : 'false']
      ])
    }));
  return applyManagedBlocks(xml, OBJECT_PERMISSIONS_SPEC, managed);
}
