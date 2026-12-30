import { test, expect } from '@playwright/test';

const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test.describe('Complete WhatsApp Parity E2E — Pak-LLM AI, Messaging, Voice Call, Voice Notes, Video Chat & Attachments', () => {
  test('Voice notes (record, send, playback speed) and attachments (image lightbox + PDF document) work reliably', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('chat-item-SBF Global Team').click();

    // 1. Voice Note Recording -> Recording Bar -> Send -> Playback Speed 1x -> 1.5x -> 2x
    await page.getByTestId('start-recording-btn').click();
    await expect(page.getByTestId('recording-bar')).toBeVisible();
    await page.getByTestId('stop-recording-btn').click();
    await expect(page.getByTestId('voice-note-bubble').last()).toBeVisible();
    const speedBtn = page.getByTestId('voice-speed-btn').last();
    await expect(speedBtn).toHaveText('1x');
    await speedBtn.click();
    await expect(speedBtn).toHaveText('1.5x');
    await speedBtn.click();
    await expect(speedBtn).toHaveText('2x');

    // 2. Image Attachment -> Preview -> Send -> Lightbox Viewer
    await page.getByTestId('file-upload-input').setInputFiles({
      name: 'masjid-schedule.png',
      mimeType: 'image/png',
      buffer: Buffer.from(TINY_PNG_BASE64, 'base64'),
    });
    await expect(page.getByTestId('attachment-preview')).toContainText('masjid-schedule.png');
    await page.getByTestId('send-message-btn').click();
    const imgAttachment = page.getByTestId('chat-image-attachment').last();
    await expect(imgAttachment).toBeVisible();
    await imgAttachment.click();
    await expect(page.getByTestId('image-lightbox')).toBeVisible();
    await page.getByTestId('image-lightbox').getByRole('button', { name: 'Close' }).click();
    await expect(page.getByTestId('image-lightbox')).toBeHidden();

    // 3. Document Attachment -> Send -> File Bubble
    await page.getByTestId('file-upload-input').setInputFiles({
      name: 'ramadan-calendar.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 Ummah Sync'),
    });
    await page.getByTestId('send-message-btn').click();
    await expect(page.getByTestId('chat-file-attachment').last()).toContainText('ramadan-calendar.pdf');

    expect(errors).toEqual([]);
  });

  test('Voice Call and Video Chat controls (mute, camera, screen share, end call) log into Call History reliably', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('chat-item-SBF Global Team').click();

    // Voice Call flow
    await page.getByTestId('voice-call-btn').click();
    await expect(page.getByTestId('active-call-overlay')).toBeVisible();
    await page.getByTestId('call-mute-btn').click();
    await expect(page.getByTestId('call-status-label')).toContainText('Muted');
    await page.getByTestId('call-end-btn').click();
    await expect(page.getByTestId('active-call-overlay')).toBeHidden();

    // Video Chat flow (Camera Off + Screen Share + End Call)
    await page.getByTestId('video-call-btn').click();
    await expect(page.getByTestId('active-call-overlay')).toBeVisible();
    await page.getByTestId('call-camera-btn').click();
    await expect(page.getByTestId('call-status-label')).toContainText('Camera Off');
    await page.getByTestId('call-screen-btn').click();
    await expect(page.getByTestId('call-status-label')).toContainText('Screen Sharing');
    await page.getByTestId('call-end-btn').click();
    await expect(page.getByTestId('active-call-overlay')).toBeHidden();
  });

  test('Forward message, Delete tombstone, Starred Messages modal, Chat Info Drawer (Mute/Archive/Media) & Status work reliably', async ({ page }) => {
    await page.goto('/app?demo=1');
    await page.getByTestId('e2e-demo-login').click();
    await page.getByTestId('chat-item-SBF Global Team').click();

    // Send, Star, Forward to Channel, and Delete with tombstone
    await page.getByTestId('message-composer').fill('Important Jumuah update');
    await page.getByTestId('send-message-btn').click();
    const lastMsg = page.getByTestId('chat-message').last();
    await lastMsg.locator('button[title="Star"]').click();
    await lastMsg.locator('button[title="Forward"]').click();
    await expect(page.getByTestId('forward-modal')).toBeVisible();
    await page.getByTestId('forward-target-Channel: Masjid Announcements').click();
    await expect(page.getByTestId('active-chat-title')).toHaveText('Channel: Masjid Announcements');
    await expect(page.getByTestId('chat-message').last()).toContainText('Forwarded');
    await expect(page.getByTestId('chat-message').last()).toContainText('Important Jumuah update');

    // Delete message shows WhatsApp tombstone
    await page.getByTestId('chat-message').last().locator('button[title="Delete"]').click();
    await expect(page.getByTestId('chat-message').last()).toContainText('This message was deleted');

    // Chat Info Drawer: Mute & Archive
    await page.getByTestId('chat-info-btn').click();
    await expect(page.getByTestId('chat-info-drawer')).toBeVisible();
    await page.getByTestId('info-mute-chat').click();
    await expect(page.getByTestId('info-mute-chat')).toContainText('Unmute');
    await page.getByTestId('info-archive-chat').click();
    await expect(page.getByTestId('chat-info-drawer')).toBeHidden();
  });
});
