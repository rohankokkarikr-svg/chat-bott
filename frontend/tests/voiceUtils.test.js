import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatSpeechRecognitionError,
  getSpeechLangTag,
  getVoiceCapabilities,
  stripMarkdownForSpeech,
} from '../src/utils/voiceUtils.js';

test('getSpeechLangTag maps supported languages and falls back cleanly', () => {
  assert.equal(getSpeechLangTag('English'), 'en-US');
  assert.equal(getSpeechLangTag('Hindi'), 'hi-IN');
  assert.equal(getSpeechLangTag('Spanish'), 'es-ES');
  assert.equal(getSpeechLangTag('UnknownLang'), 'en-US');
});

test('stripMarkdownForSpeech strips markdown syntax and replaces fenced code blocks', () => {
  const md = `# Heading

Here is **bold** text and [a link](https://example.com) with \`inlineCode\`.

\`\`\`javascript
console.log('secret');
\`\`\`

- Item one
- Item two`;

  const spoken = stripMarkdownForSpeech(md);
  assert.ok(!spoken.includes('**'));
  assert.ok(!spoken.includes('```'));
  assert.ok(spoken.includes('Heading'));
  assert.ok(spoken.includes('a link'));
  assert.ok(spoken.includes('inlineCode'));
  assert.ok(spoken.includes('Code snippet omitted.'));
});

test('formatSpeechRecognitionError maps permission and browser errors clearly', () => {
  assert.match(formatSpeechRecognitionError('not-allowed'), /permission was denied/i);
  assert.match(formatSpeechRecognitionError('audio-capture'), /No microphone/i);
  assert.equal(formatSpeechRecognitionError('aborted'), '');
});

test('getVoiceCapabilities safely returns booleans outside browser DOM', () => {
  const caps = getVoiceCapabilities();
  assert.equal(caps.speechRecognitionSupported, false);
  assert.equal(caps.speechSynthesisSupported, false);
});
