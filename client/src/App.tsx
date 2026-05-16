import { useMemo, useRef, useState } from 'react';

type Status = 'idle' | 'streaming' | 'done' | 'error';
type View = 'preview' | 'code';

const EXAMPLES = [
  'A landing page for a specialty coffee subscription service',
  'A SaaS analytics dashboard with a sidebar, KPI cards and a chart area',
  'A pricing page with three tiers and an FAQ section',
  'A portfolio homepage for a freelance illustrator',
];

/** Claude is told not to use code fences, but strip them defensively. */
function stripFences(text: string): string {
  let t = text.trim();
  const opening = /^```(?:html)?[ \t]*\r?\n?/i;
  if (opening.test(t)) {
    t = t.replace(opening, '');
    const lastFence = t.lastIndexOf('```');
    if (lastFence !== -1) t = t.slice(0, lastFence);
  }
  return t.trim();
}

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [html, setHtml] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('preview');
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const cleanHtml = useMemo(() => stripFences(html), [html]);
  const isStreaming = status === 'streaming';

  async function generate() {
    const trimmed = prompt.trim();
    if (!trimmed || isStreaming) return;

    setStatus('streaming');
    setError('');
    setHtml('');
    setView('preview');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: trimmed }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finished = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith('data:')) continue;
          const event = JSON.parse(line.slice(5).trim());

          if (event.type === 'delta') {
            setHtml((prev) => prev + event.text);
          } else if (event.type === 'error') {
            throw new Error(event.message);
          } else if (event.type === 'done') {
            finished = true;
            setStatus('done');
          }
        }
      }

      if (!finished) setStatus('done');
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        setStatus('done');
        return;
      }
      setError((err as Error).message);
      setStatus('error');
    } finally {
      abortRef.current = null;
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      generate();
    }
  }

  async function copyCode() {
    await navigator.clipboard.writeText(cleanHtml);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function download() {
    const blob = new Blob([cleanHtml], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sk-ai-design.html';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">SK</span>
          <div>
            <h1>AI Designer</h1>
            <p>Describe a screen — get a working UI.</p>
          </div>
        </div>
        <span className={`status status-${status}`}>
          {status === 'streaming' && 'Designing…'}
          {status === 'done' && 'Ready'}
          {status === 'error' && 'Error'}
          {status === 'idle' && 'Idle'}
        </span>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <label className="field-label" htmlFor="prompt">
            What should we design?
          </label>
          <textarea
            id="prompt"
            className="prompt-input"
            placeholder="e.g. A landing page for a meal-kit startup with a hero, feature grid, and signup form."
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={onKeyDown}
          />

          <div className="actions">
            {isStreaming ? (
              <button className="btn btn-stop" onClick={stop}>
                Stop
              </button>
            ) : (
              <button className="btn btn-primary" onClick={generate} disabled={!prompt.trim()}>
                Generate design
              </button>
            )}
            <span className="hint">{'⌘/Ctrl + Enter'}</span>
          </div>

          <div className="examples">
            <span className="examples-title">Try an example</span>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                className="example-chip"
                onClick={() => setPrompt(ex)}
                disabled={isStreaming}
              >
                {ex}
              </button>
            ))}
          </div>

          {error && <div className="error-box">{error}</div>}
        </aside>

        <main className="canvas">
          <div className="canvas-toolbar">
            <div className="tabs">
              <button
                className={`tab ${view === 'preview' ? 'tab-active' : ''}`}
                onClick={() => setView('preview')}
              >
                Preview
              </button>
              <button
                className={`tab ${view === 'code' ? 'tab-active' : ''}`}
                onClick={() => setView('code')}
              >
                Code
              </button>
            </div>
            <div className="toolbar-actions">
              <button className="btn btn-ghost" onClick={copyCode} disabled={!cleanHtml}>
                {copied ? 'Copied' : 'Copy HTML'}
              </button>
              <button className="btn btn-ghost" onClick={download} disabled={!cleanHtml}>
                Download
              </button>
            </div>
          </div>

          <div className="canvas-body">
            {!cleanHtml && !isStreaming && (
              <div className="empty-state">
                <div className="empty-icon">{'▢'}</div>
                <p>Your generated design will appear here.</p>
              </div>
            )}

            {cleanHtml && view === 'preview' && (
              <iframe
                className="preview-frame"
                title="Generated design preview"
                srcDoc={cleanHtml}
                sandbox="allow-scripts"
              />
            )}

            {cleanHtml && view === 'code' && <pre className="code-view">{cleanHtml}</pre>}

            {!cleanHtml && isStreaming && (
              <div className="empty-state">
                <div className="spinner" />
                <p>Generating your design{'…'}</p>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
