import { test, expect } from '@playwright/test';

const SILENT_WAV_BASE64 =
  'UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

test.describe('Zara Voice AI × Pak-LLM AI voice notes', () => {
  test('mic button in Pak-LLM AI chat records a voice note and Zara replies with voice output', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.addInitScript(() => {
      const transcript = 'What is the ruling on fasting in Ramadan?';
      class MockSpeechRecognition {
        constructor() {
          this.continuous = false;
          this.interimResults = false;
          this.lang = 'en-US';
          this.onresult = null;
          this.onend = null;
          this.onerror = null;
        }
        start() {
          setTimeout(() => {
            if (!this.onresult) return;
            const result = [{ transcript }];
            result.isFinal = true;
            this.onresult({ results: [result] });
          }, 60);
        }
        stop() {
          setTimeout(() => { if (this.onend) this.onend(); }, 20);
        }
        abort() {
          if (this.onend) this.onend();
        }
      }
      window.SpeechRecognition = MockSpeechRecognition;
      window.webkitSpeechRecognition = MockSpeechRecognition;
    });

    const voiceRequests = [];
    await page.route('**/api/ai/voice', async (route) => {
      const body = route.request().postDataJSON?.() || {};
      voiceRequests.push(body);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          audio_base64: SILENT_WAV_BASE64,
          format: 'audio/wav',
          duration_s: 1,
          text: 'Zara voice reply',
          persona: 'zara-urdu',
        }),
      });
    });

    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('pak-llm-fab').click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Pak-LLM AI');

    await page.getByTestId('start-recording-btn').click();
    await expect(page.getByTestId('recording-bar')).toBeVisible();
    await page.waitForTimeout(150);
    await page.getByTestId('stop-recording-btn').click();

    // User voice note carries the live transcript and playable audio.
    const userVoice = page.getByTestId('chat-message').filter({
      hasText: 'What is the ruling on fasting in Ramadan?',
    }).last();
    await expect(userVoice).toBeVisible();
    await expect(userVoice.getByTestId('voice-note-bubble')).toBeVisible();

    // Zara Voice AI replies in the Pak-LLM AI chat with text + voice output.
    const voiceAi = page.getByTestId('voice-ai-message').last();
    await expect(voiceAi).toBeVisible();
    await expect(voiceAi).toContainText(/Pak-LLM|Assalamu|Ramadan|fasting|Zara/i);
    await expect(voiceAi.getByTestId('voice-note-bubble')).toBeVisible();
    await expect(voiceAi.getByTestId('voice-ai-profile')).toContainText('Sophia');
    const audioSrc = await voiceAi.locator('audio').getAttribute('src');
    expect(audioSrc).toMatch(/^data:audio\//);

    // The frontend asked the server-side Zara voice proxy to synthesize a clean,
    // professional English script using the improved English voice profile.
    const synth = voiceRequests.find((r) => r.action === 'synthesize');
    expect(synth).toBeTruthy();
    expect(synth.text.length).toBeGreaterThan(0);
    expect(synth.text).not.toContain('**');
    expect(synth.language).toBe('en-GB');
    expect(synth.persona).toBe('sophia-en');
    expect(synth.voice).toBe('sophia-en');
    expect(errors).toEqual([]);
  });

  test('regular chat voice note still records and sends without unsolicited AI replies', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('chat-item-SBF Global Team').click();
    await page.getByTestId('start-recording-btn').click();
    await page.getByTestId('stop-recording-btn').click();
    await expect(page.getByTestId('voice-note-bubble').last()).toBeVisible();
    await expect(page.getByTestId('voice-ai-message')).toHaveCount(0);
  });
});
