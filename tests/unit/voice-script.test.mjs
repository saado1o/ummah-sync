import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareVoiceScript, selectVoiceProfile } from '../../src/services/voiceScript.js';

test('selectVoiceProfile chooses professional English by default and Urdu for Urdu responses', () => {
  const english = selectVoiceProfile('Fasting in Ramadan is obligatory for adult Muslims.');
  assert.equal(english.language, 'en-GB');
  assert.equal(english.persona, 'sophia-en');
  assert.equal(english.voice, 'sophia-en');
  assert.match(english.label, /Sophia/);

  const urdu = selectVoiceProfile('روزہ رمضان میں بالغ مسلمانوں پر فرض ہے۔');
  assert.equal(urdu.language, 'ur-PK');
  assert.equal(urdu.persona, 'zara-urdu');
  assert.match(urdu.label, /Zara/);
});

test('prepareVoiceScript turns Markdown into clean spoken English with natural pauses', () => {
  const markdown = [
    '## Fasting in Ramadan',
    '',
    '**Fasting** is obligatory for adult Muslims, e.g. healthy adults (Surah Al-Baqarah البقرة [2:183]).',
    '',
    '- Refrain from food & drink',
    '- Maintain good character',
    '',
    '> Consult a scholar if you are ill.',
    '',
    'Read more at https://example.com/guide 🙂',
  ].join('\n');

  const profile = selectVoiceProfile(markdown);
  const script = prepareVoiceScript(markdown, { profile });

  assert.equal(profile.language, 'en-GB');
  assert.doesNotMatch(script, /[#*_`>|[\]]/);
  assert.doesNotMatch(script, /https?:\/\//);
  assert.doesNotMatch(script, /البقرة/);
  assert.doesNotMatch(script, /🙂/);
  assert.match(script, /for example/);
  assert.match(script, /\band\b/);
  assert.match(script, /A I|Fasting/);
  assert.match(script, /\.$/);
  assert.ok(script.length <= 1100);
});

test('prepareVoiceScript preserves Urdu script for Urdu voice output and bounds length', () => {
  const profile = selectVoiceProfile('رمضان کے روزے بالغ مسلمانوں پر فرض ہیں۔');
  const script = prepareVoiceScript('## روزے کا حکم\n\n**رمضان** کے روزے بالغ مسلمانوں پر فرض ہیں۔', { profile });
  assert.equal(profile.language, 'ur-PK');
  assert.match(script, /رمضان/);
  assert.doesNotMatch(script, /[#*]/);

  const long = prepareVoiceScript(`**${'This is a clear professional sentence. '.repeat(80)}**`, { profile });
  assert.ok(long.length <= 1100);
  assert.match(long, /\.$/);
});
