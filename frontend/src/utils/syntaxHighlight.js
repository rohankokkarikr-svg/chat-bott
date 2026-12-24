const KEYWORD_SET = new Set([
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'def',
  'default',
  'delete',
  'elif',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'interface',
  'let',
  'new',
  'none',
  'null',
  'return',
  'select',
  'where',
  'insert',
  'into',
  'update',
  'create',
  'table',
  'switch',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'while',
  'with',
  'yield',
]);

const TOKEN_PATTERN =
  /(\/\/[^\n]*|#[^\n]*|--[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

/**
 * Lightweight, XSS-safe code tokenizer producing React-renderable token spans
 * without dangerouslySetInnerHTML or heavy external grammar bundles.
 */
export function tokenizeCode(source = '') {
  if (!source) return [{ type: 'plain', text: '' }];
  const tokens = [];
  let lastIndex = 0;
  TOKEN_PATTERN.lastIndex = 0;

  let match;
  while ((match = TOKEN_PATTERN.exec(source)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', text: source.slice(lastIndex, match.index) });
    }

    const value = match[0];
    let type = 'plain';
    if (
      value.startsWith('//') ||
      value.startsWith('#') ||
      value.startsWith('--') ||
      value.startsWith('/*')
    ) {
      type = 'comment';
    } else if (value.startsWith('"') || value.startsWith("'") || value.startsWith('`')) {
      type = 'string';
    } else if (/^\d/.test(value)) {
      type = 'number';
    } else if (KEYWORD_SET.has(value.toLowerCase())) {
      type = 'keyword';
    }

    tokens.push({ type, text: value });
    lastIndex = TOKEN_PATTERN.lastIndex;
  }

  if (lastIndex < source.length) {
    tokens.push({ type: 'plain', text: source.slice(lastIndex) });
  }

  return tokens;
}
