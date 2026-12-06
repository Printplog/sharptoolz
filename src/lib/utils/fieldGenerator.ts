/**
 * Generate values based on generation rules
 * 
 * Supports:
 * - (rn[12]) - Random 12 numbers
 * - (rc[6]) - Random 6 letters
 * - FL(rn[12]) - Prefix + random numbers
 * - (rn[6])(rc[6]) - Mixed: numbers + letters
 * - (A[10]) - Duplicate character 10 times
 * - (field_name) - Copy from another field
 * - (dep_FieldName) - Copy from another field (dependency syntax)
 * - (field_name[w1]) - Extract first word
 * - (dep_FieldName[w1]) - Extract first word from dependency
 * - (field_name[ch1-4]) - Extract characters 1-4
 * - (dep_FieldName[ch1-4]) - Extract characters 1-4 from dependency
 * - (<[fill]) - Fill with character to reach max length (requires maxLength parameter)
 */

import type { FormField } from "@/types";
import { buildAutoBarcodeText, isAutoFromSvgBarcode } from "./barcodeAutoContent";

// Random/date parts generated on the current page, keyed by field, part position and
// pattern. Reusing them keeps a field's value stable across preview redraws while parts
// copied from other fields still follow the user's edits. Values saved in a template are
// never in here, so every page load starts with fresh ones.
const randomParts = new Map<string, string>();
const RANDOM_PATTERN = /^(rn|rc|ru|rl)\[\d+\]$|^date\[.+\]$|^env_/;

/** Start over, e.g. when a template loads or after a document is created. */
export function forgetGeneratedValues(): void {
  randomParts.clear();
}

export type GenerateOptions = {
  /** Field id: reuse this field's random parts from earlier on the page */
  keepRandomFor?: string;
  /** Pick new random parts (a "regenerate" click); they're kept from then on */
  fresh?: boolean;
};

export function generateValue(
  generationRule: string,
  allFields?: Record<string, string | number | boolean>,
  maxLength?: number,
  options: GenerateOptions = {}
): string {
  // Support AUTO: prefix – used to mark fields that should be auto-generated.
  // The prefix controls behavior at a higher level (when to generate), not the pattern itself.
  if (!generationRule) return "";
  const rule = generationRule.startsWith("AUTO:")
    ? generationRule.slice(5)
    : generationRule;

  // Extract all generation patterns (text)...(text)
  const patterns = rule.match(/([^()]+|\([^)]+\))/g) || [];

  // First pass: identify fill patterns and process others
  const fillPatterns: Array<{ index: number; char: string; placeholder: string }> = [];
  const parts: Array<{ type: 'static' | 'generated' | 'fill'; value: string; fillChar?: string }> = [];

  for (let i = 0; i < patterns.length; i++) {
    const pattern = patterns[i];
    if (pattern.startsWith('(') && pattern.endsWith(')')) {
      // This is a generation pattern
      const content = pattern.slice(1, -1); // Remove parentheses

      // Check if it's a fill pattern
      const fillMatch = content.match(/^(.+?)\[fill\]$/);
      if (fillMatch && maxLength !== undefined) {
        // Store fill pattern for later processing
        const fillChar = fillMatch[1] || '<'; // Default to '<' if empty
        const placeholder = `__FILL_${i}__`;
        fillPatterns.push({ index: i, char: fillChar, placeholder });
        parts.push({ type: 'fill', value: placeholder, fillChar: fillChar });
      } else {
        const key = options.keepRandomFor;
        const memoKey = key && RANDOM_PATTERN.test(content) ? `${key}\u0000${i}\u0000${content}` : null;
        let generated = memoKey && !options.fresh ? randomParts.get(memoKey) : undefined;
        if (generated === undefined) {
          generated = processGenerationPattern(content, allFields);
          if (memoKey) randomParts.set(memoKey, generated);
        }
        parts.push({ type: 'generated', value: generated });
      }
    } else {
      // This is static text (prefix/suffix). Replace underscores with spaces (DSL code for space).
      parts.push({ type: 'static', value: pattern.replace(/_/g, ' ') });
    }
  }

  // Build result without fill
  const resultWithoutFill = parts
    .filter(p => p.type !== 'fill')
    .map(p => p.value)
    .join('');

  // Calculate fill needed
  let fillNeeded = 0;
  if (fillPatterns.length > 0 && maxLength !== undefined) {
    fillNeeded = Math.max(0, maxLength - resultWithoutFill.length);
  }

  // Build final result with fill
  let result = '';
  for (const part of parts) {
    if (part.type === 'fill') {
      // Apply fill (only the last fill pattern gets all the fill if multiple exist)
      const isLastFill = part === parts.filter(p => p.type === 'fill').pop();
      const fillAmount = isLastFill ? fillNeeded : 0;
      result += (part.fillChar || '<').repeat(fillAmount);
    } else {
      result += part.value;
    }
  }

  // Enforce max length (truncate if needed)
  if (maxLength !== undefined && result.length > maxLength) {
    result = result.substring(0, maxLength);
  }

  // Support escaped newlines (\\n) for multi-line QR codes and text
  const finalResult = result.replace(/\\n/g, '\n');
  
  return finalResult;
}

function processGenerationPattern(pattern: string, allFields?: Record<string, string | number | boolean>): string {
  // Random numbers: rn[12]
  if (pattern.startsWith('rn[') && pattern.endsWith(']')) {
    const count = parseInt(pattern.match(/\d+/)?.[0] || '0');
    return generateRandomNumbers(count);
  }

  // Random characters: rc[6] (mixed), ru[6] (uppercase), rl[6] (lowercase)
  if (pattern.match(/^(rc|ru|rl)\[/) && pattern.endsWith(']')) {
    const match = pattern.match(/^(rc|ru|rl)\[(\d+)\]$/);
    if (match) {
      const kind = match[1] as 'rc' | 'ru' | 'rl';
      const count = parseInt(match[2] || '0');
      return generateRandomChars(count, kind);
    }
  }

  // Current date: (date[YYYY-MM-DD])
  if (pattern.startsWith('date[') && pattern.endsWith(']')) {
    const format = pattern.match(/date\[(.+)\]/)?.[1] || 'YYYY-MM-DD';
    return generateDate(format);
  }

  // Environment/Context Variables: (env_VAR)
  if (pattern.startsWith('env_')) {
    const varName = pattern.replace('env_', '');
    // In a real app, this would come from a context or global config.
    // For now, support some placeholders.
    const ENVS: Record<string, string> = {
      'PLATFORM': 'SharpToolz',
      'YEAR': new Date().getFullYear().toString(),
      'USER_ID': 'U-' + generateRandomNumbers(6)
    };
    return ENVS[varName.toUpperCase()] || '';
  }

  // Random both (numbers + letters): rb[6] with case option
  // This is handled by combining rn and rc/ru/rl patterns

  // Character duplication: A[10]
  const dupMatch = pattern.match(/^(.+)\[(\d+)\]$/);
  if (dupMatch) {
    const char = dupMatch[1];
    const count = parseInt(dupMatch[2]);

    // Check if it's a field reference
    if (allFields && allFields[char]) {
      return String(allFields[char]).repeat(count);
    }

    // Otherwise duplicate the character
    return char.repeat(count);
  }

  // Field reference with extraction: field_name[w1] or field_name[ch1-4]
  if (allFields) {
    return extractFromField(pattern, allFields);
  }

  return '';
}

function generateRandomNumbers(count: number): string {
  let result = '';
  for (let i = 0; i < count; i++) {
    result += Math.floor(Math.random() * 10);
  }
  return result;
}

function generateDate(format: string): string {
  const now = new Date();
  const YYYY = now.getFullYear().toString();
  const MM = String(now.getMonth() + 1).padStart(2, '0');
  const DD = String(now.getDate()).padStart(2, '0');
  const HH = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  return format
    .replace('YYYY', YYYY)
    .replace('MM', MM)
    .replace('DD', DD)
    .replace('HH', HH)
    .replace('mm', min)
    .replace('ss', ss);
}

function generateRandomChars(count: number, kind: 'rc' | 'ru' | 'rl' = 'rc'): string {
  let chars: string;
  if (kind === 'ru') {
    chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  } else if (kind === 'rl') {
    chars = 'abcdefghijklmnopqrstuvwxyz';
  } else {
    // rc - mixed case
    chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  }

  let result = '';
  for (let i = 0; i < count; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function extractFromField(pattern: string, allFields: Record<string, string | number | boolean>): string {
  // Check if pattern contains extraction syntax
  const extractMatch = pattern.match(/^(dep_)?(.+?)(\[(w|ch)(.+)\])?$/);

  if (extractMatch) {
    const hasDep = !!extractMatch[1]; // 'dep_' prefix
    const fieldName = extractMatch[2]; // Field name without dep_ prefix
    const extractType = extractMatch[4]; // 'w' or 'ch'
    const extractPattern = extractMatch[5]; // '1', '1,2,5', '1-4'

    // Get field value (try with and without dep_ prefix)
    let fieldValue = '';
    if (hasDep) {
      // Try exact match first, then try without dep_ prefix
      fieldValue = String(allFields[`dep_${fieldName}`] ?? allFields[fieldName] ?? '');
    } else {
      fieldValue = String(allFields[fieldName] ?? '');
    }

    if (extractType === 'w') {
      // Word extraction
      return extractWord(fieldValue, extractPattern);
    } else if (extractType === 'ch') {
      // Character extraction
      return extractChars(fieldValue, extractPattern);
    }

    // Simple field reference (no extraction)
    return fieldValue;
  }

  // Fallback: try direct field reference
  const fallbackKey = pattern.replace(/^dep_/, '');
  const fallbackValue = String(allFields[pattern] || allFields[fallbackKey] || '');
  return fallbackValue;
}

function extractWord(text: string, pattern: string): string {
  const words = text.trim().split(/\s+/);
  const wordIndex = parseInt(pattern) - 1; // Convert to 0-based index

  return words[wordIndex] || '';
}

function extractChars(text: string, pattern: string): string {
  const characters = Array.from(text);
  // Handle comma-separated: ch1,2,5
  if (pattern.includes(',')) {
    const indices = pattern.split(',').map(i => parseInt(i.trim()) - 1);
    return indices.map(i => characters[i] || '').join('');
  }

  // Handle range: ch1-4
  if (pattern.includes('-')) {
    const [start, end] = pattern.split('-').map(i => parseInt(i.trim()));
    return characters.slice(start - 1, end).join('');
  }

  // Handle single character: ch1
  const index = parseInt(pattern) - 1;
  return characters[index] || '';
}

/**
 * Apply max generation padding
 * Example: value="123", maxGeneration="(A[10])" → "123AAAAAAA"
 */
export function applyMaxGeneration(value: string, maxGeneration: string): string {
  const pattern = maxGeneration.slice(1, -1); // Remove parentheses
  const match = pattern.match(/^(.+)\[(\d+)\]$/);

  if (match) {
    const char = match[1];
    const maxLength = parseInt(match[2]);
    const currentLength = value.length;
    const paddingNeeded = Math.max(0, maxLength - currentLength);

    return value + char.repeat(paddingNeeded);
  }

  return value;
}

/** Resolve generated dependencies before their consumers, preserving unrelated order. */
export function orderGeneratedFields(fields: FormField[]): FormField[] {
  const byId = new Map(fields.map(field => [field.id, field]));
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const ordered: FormField[] = [];
  const visit = (field: FormField) => {
    if (visited.has(field.id)) return;
    if (visiting.has(field.id)) throw new Error(`Circular generation reference: ${field.id}`);
    visiting.add(field.id);
    for (const match of (field.generationRule ?? '').matchAll(/\(dep_([^()[\]]+)/g)) {
      const dependency = byId.get(match[1]);
      if (dependency) visit(dependency);
    }
    visiting.delete(field.id);
    visited.add(field.id);
    ordered.push(field);
  };
  fields.forEach(visit);
  return ordered;
}

/**
 * Generate values for AUTO fields and return fields with generated values.
 * This is used for preview and save operations.
 * @param fields - Array of form fields
 * @param isPurchased - If true, skip generation for purchased docs (use existing values)
 */
function hasAutoRule(field: FormField): boolean {
  return Boolean(
    field.generationRule?.startsWith("AUTO:") ||
    field.generationMode === "auto" ||
    ((field.type === "qrcode" || field.type === "barcode" || field.isTrackingId) && field.generationRule)
  );
}

/** Fields the app fills by itself; a duplicated document regenerates these instead of copying. */
export function isAutoGeneratedField(field: FormField): boolean {
  return hasAutoRule(field) || Boolean(field.isTrackingId) || field.id === "Tracking_ID";
}

export function generateAutoFields(fields: FormField[], isPurchased: boolean = false): FormField[] {
  // For purchased docs, don't regenerate AUTO fields - use existing values
  if (isPurchased) {
    return fields;
  }

  // Build field value map for dependencies
  // For select fields, use the human-readable option text instead of the raw id,
  // so .gen and other dependency-based fields see the actual value.
  const allFieldValues: Record<string, string | number | boolean> = {};
  fields.forEach((f) => {
    if (f.type === "select" && f.options && f.options.length > 0) {
      const selected = f.options.find(
        (opt) => String(opt.value) === String(f.currentValue)
      );
      allFieldValues[f.id] =
        selected?.displayText ?? selected?.label ?? f.currentValue ?? "";
    } else {
      allFieldValues[f.id] = f.currentValue ?? "";
    }
  });

  // Generate AUTO fields — fields whose generationRule starts with "AUTO:"
  // (set via the AUTO toggle in the admin GenRuleBuilder)
  const autoGeneratedValues: Record<string, string> = {};
  
  const autoFields = fields.filter(hasAutoRule);
  const regularAutoFields = autoFields.filter((f) => !isAutoFromSvgBarcode(f));
  const autoSvgBarcodes = autoFields.filter(isAutoFromSvgBarcode);

  orderGeneratedFields(regularAutoFields).forEach((field) => {
      const maxLength = field.max || undefined;
      let generated = generateValue(field.generationRule as string, allFieldValues, maxLength, { keepRandomFor: field.id });

      if (field.maxGeneration) {
        generated = applyMaxGeneration(generated, field.maxGeneration);
      }

      autoGeneratedValues[field.id] = generated;
      // Update allFieldValues to allow chaining dependencies
      allFieldValues[field.id] = generated;
    });

  // Auto-from-SVG barcodes run last so they see freshly generated values from
  // other AUTO fields (e.g. Tracking IDs / DL numbers) in SVG order.
  if (autoSvgBarcodes.length > 0) {
    const fieldsWithGenerated = fields.map((f) =>
      autoGeneratedValues[f.id] !== undefined
        ? { ...f, currentValue: autoGeneratedValues[f.id] }
        : f
    );
    autoSvgBarcodes.forEach((field) => {
      const sym = field.type === "qrcode" ? "qrcode" : field.symbology;
      const generated = buildAutoBarcodeText(fieldsWithGenerated, sym, field.id);
      autoGeneratedValues[field.id] = generated;
      allFieldValues[field.id] = generated;
    });
  }

  // Return fields with AUTO values set
  return fields.map((field) => {
    if (hasAutoRule(field) && autoGeneratedValues[field.id] !== undefined) {
      return {
        ...field,
        currentValue: autoGeneratedValues[field.id],
      };
    }
    return field;
  });
}
