import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { createRequireAuth } from '../src/middleware/requireAuth.js';
import { AiServiceError } from '../src/services/ai/aiErrors.js';
import { geminiProvider } from '../src/services/ai/providers/geminiProvider.js';
import {
  detectImageMimeFromBytes,
  validateAndPrepareImages,
} from '../src/services/vision/imageValidator.js';
import {
  createVisionService,
  DEFAULT_IMAGE_PROMPT,
} from '../src/services/vision/visionService.js';

function createFakePngBuffer() {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
}

function createFakeJpegBuffer() {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
    0x49, 0x46, 0x00, 0x01,
  ]);
}

function createFakeWebpBuffer() {
  return Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');
}

function parseSseFrames(rawText) {
  return rawText
    .replace(/\r\n/g, '\n')
    .split('\n\n')
    .filter((b) => b.trim())
    .map((b) => {
      let event = 'message';
      let data = '';
      for (const line of b.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        if (line.startsWith('data:')) data = line.slice(5).trim();
      }
      return { event, data: JSON.parse(data) };
    });
}

test('detectImageMimeFromBytes and validateAndPrepareImages validate magic bytes, mime types, count, and size', () => {
  const png = createFakePngBuffer();
  const jpg = createFakeJpegBuffer();
  const webp = createFakeWebpBuffer();
  const gif = Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00\x00', 'latin1');

  assert.equal(detectImageMimeFromBytes(png), 'image/png');
  assert.equal(detectImageMimeFromBytes(jpg), 'image/jpeg');
  assert.equal(detectImageMimeFromBytes(webp), 'image/webp');
  assert.equal(detectImageMimeFromBytes(gif), 'image/gif');

  const prepared = validateAndPrepareImages([
    { buffer: png, originalname: '../diagram.png', mimetype: 'image/png' },
  ]);
  assert.equal(prepared.length, 1);
  assert.equal(prepared[0].fileName, 'diagram.png');
  assert.equal(prepared[0].mimeType, 'image/png');
  assert.equal(prepared[0].base64Data, png.toString('base64'));

  // Reject SVG XSS risk
  assert.throws(
    () =>
      validateAndPrepareImages([
        {
          buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
          originalname: 'icon.svg',
          mimetype: 'image/svg+xml',
        },
      ]),
    (err) => err.code === 'IMAGE_INVALID_TYPE'
  );

  // Reject spoofed non-PNG disguised with image/png mime
  assert.throws(
    () =>
      validateAndPrepareImages([
        {
          buffer: Buffer.from('MZ executable content pretending to be png'),
          originalname: 'fake.png',
          mimetype: 'image/png',
        },
      ]),
    (err) => err.code === 'IMAGE_INVALID_SIGNATURE'
  );

  // Reject oversized image
  assert.throws(
    () =>
      validateAndPrepareImages(
        [{ buffer: png, originalname: 'big.png', mimetype: 'image/png' }],
        { maxBytes: 8 }
      ),
    (err) => err.code === 'IMAGE_TOO_LARGE' && err.statusCode === 413
  );

  // Reject >4 images
  assert.throws(
    () =>
      validateAndPrepareImages([
        { buffer: png, originalname: '1.png', mimetype: 'image/png' },
        { buffer: png, originalname: '2.png', mimetype: 'image/png' },
        { buffer: png, originalname: '3.png', mimetype: 'image/png' },
        { buffer: png, originalname: '4.png', mimetype: 'image/png' },
        { buffer: png, originalname: '5.png', mimetype: 'image/png' },
      ]),
    (err) => err.code === 'TOO_MANY_IMAGES'
  );
});

test('verifyVisionCapability rejects missing and known non-vision models before calling generation', async () => {
  const unconfiguredVision = createVisionService(
    { getStatus: () => ({ configuredModel: '' }) },
    { getDefaultModel: () => '' }
  );
  await assert.rejects(
    () => unconfiguredVision.resolveVerifiedVisionModel(),
    (err) => err.code === 'VISION_MODEL_MISSING'
  );

  await assert.rejects(
    () => geminiProvider.verifyVisionCapability('gemini-embedding-001'),
    (err) => err.code === 'VISION_NOT_SUPPORTED'
  );

  await assert.rejects(
    () => geminiProvider.verifyVisionCapability('imagen-3.0-generate-001'),
    (err) => err.code === 'VISION_NOT_SUPPORTED'
  );
});

test('POST /api/chat/stream supports multipart image upload, vision streaming, attachment saving, and usage logs', async () => {
  const savedMessages = [];
  const usageEntries = [];
  let receivedImages = [];
  let receivedPrompt = '';
  let seq = 1;

  const mockAi = {
    getStatus: () => ({ provider: 'mock-gemini', configuredModel: 'gemini-vision-test' }),
    async verifyVisionCapability(model) {
      assert.equal(model, 'gemini-vision-test');
      return true;
    },
    async *generateStream({ prompt, images, model }) {
      receivedPrompt = prompt;
      receivedImages = images || [];
      yield {
        provider: 'mock-gemini',
        model,
        text: 'This diagram shows a client-server flow.',
      };
      yield {
        provider: 'mock-gemini',
        model,
        text: '',
        done: true,
        usage: { promptTokens: 45, completionTokens: 15, totalTokens: 60 },
      };
    },
  };

  const vision = createVisionService(mockAi, { getDefaultModel: () => '' });
  const authMiddleware = createRequireAuth(async (token) => {
    if (token !== 'token-a') {
      throw new AiServiceError('Unauthorized', { statusCode: 401, code: 'UNAUTHORIZED' });
    }
    return { id: 'user-a', email: 'a@nexa.local' };
  });

  const conversations = {
    async createConversation({ userId, title }) {
      return {
        id: `55555555-0000-4000-8000-${String(seq++).padStart(12, '0')}`,
        user_id: userId,
        title,
      };
    },
    async saveMessage(entry) {
      const msg = {
        id: `66666666-0000-4000-8000-${String(seq++).padStart(12, '0')}`,
        ...entry,
        created_at: new Date().toISOString(),
      };
      savedMessages.push(msg);
      return msg;
    },
  };

  const app = createApp({
    ai: mockAi,
    authMiddleware,
    conversations,
    vision,
    memories: {
      async getActiveMemoriesForPrompt() {
        return { memoryEnabled: false, memories: [] };
      },
    },
    settings: {
      async getSettings() {
        return null;
      },
    },
    usageLogs: {
      async recordUsage(entry) {
        usageEntries.push(entry);
      },
    },
  });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    // 1. Valid image + question
    const form1 = new FormData();
    form1.append('message', 'Explain this architecture diagram');
    form1.append('images', new Blob([createFakePngBuffer()], { type: 'image/png' }), 'arch.png');

    const res1 = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-a' },
      body: form1,
    });
    assert.equal(res1.status, 200);
    const frames1 = parseSseFrames(await res1.text());
    assert.equal(frames1.find((f) => f.event === 'meta')?.data?.mode, 'vision');
    assert.equal(receivedImages.length, 1);
    assert.equal(receivedImages[0].mimeType, 'image/png');
    assert.equal(receivedPrompt, 'Explain this architecture diagram');
    assert.equal(savedMessages[0].attachments[0].name, 'arch.png');
    assert.equal(savedMessages[1].mode, 'vision');
    assert.equal(usageEntries[0].feature, 'vision');

    // 2. Image-only upload (empty text) uses DEFAULT_IMAGE_PROMPT cleanly
    const form2 = new FormData();
    form2.append('message', '');
    form2.append('images', new Blob([createFakeJpegBuffer()], { type: 'image/jpeg' }), 'photo.jpg');

    const res2 = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-a' },
      body: form2,
    });
    assert.equal(res2.status, 200);
    await res2.text();
    assert.equal(receivedPrompt, DEFAULT_IMAGE_PROMPT);
    assert.equal(receivedImages[0].mimeType, 'image/jpeg');

    // 3. Reject spoofed image content
    const formBad = new FormData();
    formBad.append('message', 'Check this');
    formBad.append('images', new Blob([Buffer.from('plain text fake png')], { type: 'image/png' }), 'bad.png');

    const resBad = await fetch(`${baseUrl}/api/chat/stream`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-a' },
      body: formBad,
    });
    assert.equal(resBad.status, 400);
    assert.equal((await resBad.json()).code, 'IMAGE_INVALID_SIGNATURE');
  } finally {
    await new Promise((done) => server.close(done));
  }
});
