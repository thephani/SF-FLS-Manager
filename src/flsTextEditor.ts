/**
 * Surgical, text-based editing of `fieldPermissions` blocks in Salesforce
 * profile / permission set metadata.
 *
 * Why text-based instead of XMLParser -> XMLBuilder:
 * A full parse/rebuild round-trip is lossy for this file type. Verified with
 * fast-xml-parser 4.5.3: XML comments are dropped, text values are trimmed,
 * entities are re-encoded, and `preserveOrder` rebuild emits invalid output.
 * Any of those silently changes files the user did not ask us to touch.
 *
 * This module only rewrites the specific `<fieldPermissions>` blocks that need
 * to change and leaves every other byte of the file exactly as it was.
 */

export interface FieldPermissionRule {
  field: string;
  readable?: boolean;
  editable?: boolean;
  remove?: boolean;
}

export interface FieldPermissionEditResult {
  xml: string;
  changed: boolean;
}

const FIELD_PERMISSIONS_BLOCK = /([ \t]*)<fieldPermissions(\s[^>]*)?>([\s\S]*?)<\/fieldPermissions>/g;

function escapeXmlValue(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function readTagValue(inner: string, tag: string): string | undefined {
  const match = inner.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? match[1] : undefined;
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

interface ParsedBlock {
  field: string;
  readable: boolean;
  editable: boolean;
  start: number;
  end: number;
  indent: string;
  childIndent: string;
}

function parseBlocks(xml: string): ParsedBlock[] {
  const blocks: ParsedBlock[] = [];
  FIELD_PERMISSIONS_BLOCK.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FIELD_PERMISSIONS_BLOCK.exec(xml)) !== null) {
    const inner = match[3];
    const field = readTagValue(inner, 'field');
    if (field === undefined || !field.trim()) {
      continue;
    }
    // Reuse the file's own nesting depth for this block so a rewrite is a
    // true in-place edit rather than a reformat.
    const childIndentMatch = inner.match(/\r?\n([ \t]+)<(?:editable|field|readable)>/);
    blocks.push({
      field: field.trim(),
      readable: readTagValue(inner, 'readable') === 'true',
      editable: readTagValue(inner, 'editable') === 'true',
      start: match.index,
      end: match.index + match[0].length,
      indent: match[1],
      childIndent: childIndentMatch ? childIndentMatch[1] : `${match[1]}    `
    });
  }
  return blocks;
}

function buildBlock(
  rule: FieldPermissionRule,
  indent: string,
  childIndent: string,
  eol: string
): string {
  return (
    `${indent}<fieldPermissions>${eol}` +
    `${childIndent}<editable>${rule.editable ? 'true' : 'false'}</editable>${eol}` +
    `${childIndent}<field>${escapeXmlValue(rule.field)}</field>${eol}` +
    `${childIndent}<readable>${rule.readable ? 'true' : 'false'}</readable>${eol}` +
    `${indent}</fieldPermissions>`
  );
}

/**
 * Adds a `fieldPermissions` block to a document that has none, placed
 * alphabetically among the root's existing child elements.
 */
function insertTopLevelBlock(
  xml: string,
  rule: FieldPermissionRule,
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
    if (siblingMatch[2] > rule.field && insertAt === -1) {
      insertAt = siblingMatch.index;
    }
  }

  const block = buildBlock(rule, indent, childIndent, eol);
  // `insertAt` is relative to `body`; body starts at the root open tag.
  const absolute = insertAt === -1 ? openTag.index + body.length : openTag.index + insertAt;
  const newBlock = insertAt === -1 ? `${eol}${block}` : `${block}${eol}`;
  return xml.slice(0, absolute) + newBlock + xml.slice(absolute);
}

/**
 * Applies FLS rules to a profile / permission set XML document, rewriting only
 * the `fieldPermissions` blocks that actually change.
 */
export function applyFieldPermissionsToXml(
  xml: string,
  rules: FieldPermissionRule[]
): FieldPermissionEditResult {
  const applicable = rules.filter((rule) => !!rule.field && !!rule.field.trim());
  if (applicable.length === 0) {
    return { xml, changed: false };
  }

  const unit = detectChildIndent(xml);
  const eol = detectEol(xml);
  const blocks = parseBlocks(xml);

  // First occurrence wins; later duplicates are left untouched.
  const blockByField = new Map<string, ParsedBlock>();
  for (const block of blocks) {
    const key = block.field.toLowerCase();
    if (!blockByField.has(key)) {
      blockByField.set(key, block);
    }
  }

  const removals: ParsedBlock[] = [];
  const replacements = new Map<string, string>();
  const additions: FieldPermissionRule[] = [];

  for (const rule of applicable) {
    const existing = blockByField.get(rule.field.trim().toLowerCase());
    const readable = rule.readable === true;
    const editable = rule.editable === true;

    if (rule.remove === true) {
      if (existing) {
        removals.push(existing);
      }
      continue;
    }

    if (!existing) {
      additions.push({ field: rule.field.trim(), readable, editable });
      continue;
    }

    if (existing.readable !== readable || existing.editable !== editable) {
      replacements.set(
        existing.field.toLowerCase(),
        buildBlock(
          { field: existing.field, readable, editable },
          existing.indent,
          existing.childIndent,
          eol
        )
      );
    }
  }

  if (removals.length === 0 && replacements.size === 0 && additions.length === 0) {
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
  for (const block of blocks) {
    const replacement = replacements.get(block.field.toLowerCase());
    if (replacement !== undefined && !removalSet.has(block)) {
      edits.push({ start: block.start, end: block.end, text: replacement });
    }
  }

  // Additions are anchored to a neighbouring block so file order is stable.
  for (const addition of additions) {
    const nextBlock = blocks.find(
      (block) =>
        !removalSet.has(block) && block.field.toLowerCase() > addition.field.toLowerCase()
    );
    if (nextBlock) {
      const newBlock = buildBlock(addition, nextBlock.indent, nextBlock.childIndent, eol);
      edits.push({ start: nextBlock.start, end: nextBlock.start, text: `${newBlock}${eol}` });
    } else if (blocks.length > 0) {
      const last = blocks[blocks.length - 1];
      const newBlock = buildBlock(addition, last.indent, last.childIndent, eol);
      edits.push({ start: last.end, end: last.end, text: `${eol}${newBlock}` });
    } else {
      output = insertTopLevelBlock(output, addition, unit, `${unit}${unit}`, eol);
    }
  }

  // Apply edits back-to-front so earlier offsets stay valid.
  edits.sort((a, b) => b.start - a.start);
  for (const edit of edits) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }

  return { xml: output, changed: output !== xml };
}
