const regexPrefixPunctuation = new Set([
  '(', '[', '{', ',', ';', ':', '=', '==', '===', '!=', '!==', '!', '?',
  '&&', '||', '??', '=>', '+', '-', '*', '**', '%', '&', '|', '^', '~',
  '<', '>', '<=', '>=', '/', '/=', 'control-close'
]);
const regexPrefixKeywords = new Set([
  'case', 'delete', 'do', 'else', 'in', 'instanceof', 'of', 'return',
  'throw', 'typeof', 'void', 'await', 'yield'
]);
const controlParenthesisKeywords = new Set(['catch', 'for', 'if', 'switch', 'while', 'with']);
const operators = [
  '>>>=', '===', '!==', '**=', '>>>', '<<=', '>>=', '=>', '==', '!=', '<=', '>=',
  '&&', '||', '??', '?.', '++', '--', '**', '+=', '-=', '*=', '/=', '%=',
  '&=', '|=', '^=', '<<', '>>'
];

// Mask JavaScript strings, comments, common regex literals and template text
// while keeping executable template interpolations and line positions intact.
export function maskJavaScriptNonCode(source) {
  const text = String(source);
  const output = text.split('');
  let index = 0;

  const mask = (start, end) => {
    for (let i = start; i < end; i++) {
      if (text[i] !== '\n' && text[i] !== '\r') output[i] = ' ';
    }
  };

  const scanString = quote => {
    const start = index++;
    while (index < text.length) {
      const char = text[index];
      if (char === '\\') {
        index += 2;
      } else if (char === quote) {
        index++;
        mask(start, index);
        return true;
      } else if ((char === '\n' || char === '\r') && quote !== '`') {
        return false;
      } else {
        index++;
      }
    }
    return false;
  };

  const regexEnd = start => {
    let inCharacterClass = false;
    for (let i = start + 1; i < text.length; i++) {
      const char = text[i];
      if (char === '\n' || char === '\r') return -1;
      if (char === '\\') {
        i++;
      } else if (char === '[' && !inCharacterClass) {
        inCharacterClass = true;
      } else if (char === ']' && inCharacterClass) {
        inCharacterClass = false;
      } else if (char === '/' && !inCharacterClass) {
        let end = i + 1;
        while (/[A-Za-z]/.test(text[end] || '')) end++;
        return end;
      }
    }
    return -1;
  };

  function scanTemplate() {
    let literalStart = index++;
    while (index < text.length) {
      const char = text[index];
      if (char === '\\') {
        index += 2;
      } else if (char === '`') {
        index++;
        mask(literalStart, index);
        return true;
      } else if (char === '$' && text[index + 1] === '{') {
        mask(literalStart, index + 2);
        index += 2;
        if (!scanCode(true)) return false;
        literalStart = index;
      } else {
        index++;
      }
    }
    return false;
  }

  function scanCode(templateExpression = false) {
    let braceDepth = templateExpression ? 1 : 0;
    let previous = null;
    const parentheses = [];

    while (index < text.length) {
      const char = text[index];
      const next = text[index + 1];

      if (char === '/' && next === '/') {
        const start = index;
        while (index < text.length && text[index] !== '\n' && text[index] !== '\r') index++;
        mask(start, index);
        continue;
      }
      if (char === '/' && next === '*') {
        const start = index;
        const end = text.indexOf('*/', index + 2);
        index = end < 0 ? text.length : end + 2;
        mask(start, index);
        continue;
      }
      if (char === '\'' || char === '"') {
        scanString(char);
        previous = { kind: 'value' };
        continue;
      }
      if (char === '`') {
        scanTemplate();
        previous = { kind: 'value' };
        continue;
      }
      if (char === '/' && (
        !previous ||
        (previous.kind === 'keyword' && regexPrefixKeywords.has(previous.value)) ||
        (previous.kind === 'punctuation' && regexPrefixPunctuation.has(previous.value))
      )) {
        const end = regexEnd(index);
        if (end >= 0) {
          mask(index, end);
          index = end;
          previous = { kind: 'value' };
          continue;
        }
      }
      if (templateExpression && char === '{') {
        braceDepth++;
        previous = { kind: 'punctuation', value: '{' };
        index++;
        continue;
      }
      if (templateExpression && char === '}') {
        braceDepth--;
        if (braceDepth === 0) {
          mask(index, index + 1);
          index++;
          return true;
        }
        previous = { kind: 'punctuation', value: '}' };
        index++;
        continue;
      }
      if (char === '(') {
        parentheses.push(controlParenthesisKeywords.has(previous?.value));
        previous = { kind: 'punctuation', value: '(' };
        index++;
        continue;
      }
      if (char === ')') {
        previous = { kind: 'punctuation', value: parentheses.pop() ? 'control-close' : ')' };
        index++;
        continue;
      }
      if (/\s/.test(char)) {
        index++;
        continue;
      }
      if (/[A-Za-z_$]/.test(char)) {
        const start = index++;
        while (index < text.length && /[A-Za-z0-9_$]/.test(text[index])) index++;
        const word = text.slice(start, index);
        previous = regexPrefixKeywords.has(word)
          ? { kind: 'keyword', value: word }
          : { kind: 'value', value: word };
        continue;
      }
      if (/[0-9]/.test(char)) {
        index++;
        while (index < text.length && /[A-Za-z0-9_.]/.test(text[index])) index++;
        previous = { kind: 'value' };
        continue;
      }

      const operator = operators.find(value => text.startsWith(value, index)) || char;
      previous = { kind: 'punctuation', value: operator };
      index += operator.length;
    }

    return !templateExpression;
  }

  scanCode();
  return output.join('');
}
