import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import Anthropic from '@anthropic-ai/sdk';
import { SYSTEM_PROMPT } from './prompt.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

const client = new Anthropic();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, configured: Boolean(process.env.ANTHROPIC_API_KEY) });
});

app.post('/api/generate', async (req, res) => {
  const prompt = (req.body?.prompt ?? '').toString().trim();

  if (!prompt) {
    res.status(400).json({ error: 'A description of the UI you want is required.' });
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    res.status(500).json({
      error: 'ANTHROPIC_API_KEY is not configured. Copy server/.env.example to server/.env and add your key.',
    });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const send = (event) => res.write(`data: ${JSON.stringify(event)}\n\n`);

  // Stop streaming if the client disconnects.
  const controller = new AbortController();
  res.on('close', () => controller.abort());

  try {
    const stream = client.messages.stream(
      {
        model: 'claude-opus-4-7',
        max_tokens: 64000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'high' },
        system: [
          { type: 'text', text: SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
        ],
        messages: [
          {
            role: 'user',
            content: `Design a web UI/layout for the following request:\n\n${prompt}`,
          },
        ],
      },
      { signal: controller.signal },
    );

    stream.on('text', (text) => send({ type: 'delta', text }));

    const final = await stream.finalMessage();

    if (final.stop_reason === 'refusal') {
      send({ type: 'error', message: 'The request was declined. Try a different description.' });
    } else {
      send({ type: 'done' });
    }
  } catch (err) {
    if (controller.signal.aborted) {
      // Client went away — nothing to report.
    } else {
      const message =
        err instanceof Anthropic.APIError
          ? `API error: ${err.message}`
          : 'Failed to generate the design. Check the server logs.';
      console.error('Generation failed:', err);
      send({ type: 'error', message });
    }
  } finally {
    res.end();
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`SK AI Designer API listening on http://localhost:${PORT}`);
});
