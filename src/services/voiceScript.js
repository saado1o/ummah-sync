/**
 * Voice response preparation for Zara Voice AI (Pak-LLM Voice of Awam).
 * Chooses a polished English or Urdu voice profile and converts Markdown
 * model output into clear, fluent spoken script (no symbols or formatting).
 */

export function selectVoiceProfile(text = '') {
  const source = String(text || '');
  const arabicCount = (source.match(/[\u0600-\u06FF]/g) || []).length;
  const latinCount = (source.match(/[A-Za-z]/g) || []).length;
  const urduDominant = arabicCount > 0 && arabicCount >= Math.max(12, latinCount * 0.45);
  if (urduDominant) {
    return {
      language: 'ur-PK',
      persona: 'zara-urdu',
      voice: 'zara-urdu',
      speed: 1,
      label: 'Zara · Urdu (Professional)',
    };
  }
  return {
    language: 'en-GB',
    persona: 'sophia-en',
    voice: 'sophia-en',
    speed: 0.98,
    label: 'Sophia · Professional English (UK)',
  };
}

export function prepareVoiceScript(text = '', options = {}) {
  const maxChars = Math.max(120, Number(options.maxChars) || 1100);
  const profile = options.profile || selectVoiceProfile(text);
  let script = String(text || '');

  // Remove fenced code and convert Markdown links/emphasis into spoken words.
  script = script.replace(/```[\s\S]*?```/g, ' ');
  script = script.replace(/`([^`]*)`/g, '$1');
  script = script.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ');
  script = script.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  script = script.replace(/^#{1,6}\s+/gm, '');
  script = script.replace(/^\s*[-*+]\s+/gm, '');
  script = script.replace(/^\s*\d+[.)]\s+/gm, '');
  script = script.replace(/^>\s?/gm, '');
  script = script.replace(/\*\*|__|~~|`/g, '');
  script = script.replace(/[*_|]/g, ' ');
  script = script.replace(/https?:\/\/\S+/g, ' a link ');
  script = script.replace(/\[\d+(?::\d+)?\]/g, ' ');

  // For English voice output, drop non-Latin script fragments (e.g. Arabic
  // parentheticals) so the English voice reads fluently without language flips.
  if (String(profile.language).toLowerCase().startsWith('en')) {
    script = script.replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+/g, ' ');
  }

  // Spoken-form normalization for clearer pronunciation and natural pauses.
  script = script
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\bi\.e\./gi, 'that is')
    .replace(/\bvs\.?(?=\s|$)/gi, 'versus')
    .replace(/\betc\.?(?=\s|$)/gi, 'and so on')
    .replace(/&/g, ' and ')
    .replace(/%/g, ' percent ')
    .replace(/\bAI\b/g, 'A I')
    .replace(/\bQuran\b/g, "Qur'an")
    .replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF]/gu, ' ');

  // Turn line breaks into sentence pauses without doubling punctuation.
  script = script.replace(/([.!?])\s*\n+\s*/g, '$1 ');
  script = script.replace(/\s*\n+\s*/g, '. ');
  script = script.replace(/\s+/g, ' ').trim();
  script = script.replace(/\s+([,.;:!?])/g, '$1');
  script = script.replace(/\.(\s*\.)+/g, '.');
  if (!script) return '';
  if (!/[.!?]$/.test(script)) script += '.';
  if (script.length > maxChars) {
    script = script.slice(0, maxChars).replace(/\s+\S*$/, '');
    if (!/[.!?]$/.test(script)) script += '.';
  }
  return script;
}
