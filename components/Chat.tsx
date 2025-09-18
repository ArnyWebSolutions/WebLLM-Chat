'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';


type WebLLM = typeof import('@mlc-ai/web-llm');

/**
 * WebLLM is loaded dynamically from an ESM CDN at runtime (client-only).
 * We avoid importing at module scope to keep SSR bundles clean.
 */
async function loadWebLLM(): Promise<WebLLM> {
  try {
    // Try local package first -- Runtime fetch from your vendored files under /public
    const mod = await import(
      /* webpackIgnore: true */
      '/vendor/web-llm/lib/index.js'   // adjust if your entry file name differs
    );
  return mod as unknown as WebLLM;
  } catch {
    // Fallback: runtime import from CDN (bypasses webpack)
    const mod = await (0, eval)('import("https://esm.run/@mlc-ai/web-llm")');
    return mod as unknown as WebLLM;
  }
}


type Msg = { role: 'user' | 'assistant' | 'sys', content: string };

const predefined = [
  { name: 'Llama 3.2 1B Instruct', id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', best: 'Lightweight general text' },
  { name: 'Llama 3.2 3B Instruct', id: 'Llama-3.2-3B-Instruct-q4f32_1-MLC', best: 'Balanced browser use' },
  { name: 'Llama 3.1 8B Instruct (1k)', id: 'Llama-3.1-8B-Instruct-q4f32_1-MLC-1k', best: 'Short context strong reasoning' },
  { name: 'Llama 3.1 8B Instruct', id: 'Llama-3.1-8B-Instruct-q4f32_1-MLC', best: 'High‑quality long prompts' },
  { name: 'Phi 3.5 Mini Instruct', id: 'Phi-3.5-mini-instruct-q4f32_1-MLC', best: 'Fast short/medium prompts' },
  { name: 'Mistral 7B Instruct v0.3', id: 'Mistral-7B-Instruct-v0.3-q4f32_1-MLC', best: 'Advanced reasoning & code' },
];

const DEFAULT_MODEL = predefined[0].id;

export default function Chat(){
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'sys', content: 'System: This is a minimal local-only chat using WebLLM. No API keys, no servers.' }
  ]);
  const [modelId, setModelId] = useState<string | null>(null);
  const [modelPill, setModelPill] = useState('Not loaded');
  const [isReady, setIsReady] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [input, setInput] = useState('');
  const [diagOpen, setDiagOpen] = useState(false);
  const [status, setStatus] = useState<{label:string, percent:number, details:string}|null>(null);
  const [files, setFiles] = useState<File[]>([]);

  const engineRef = useRef<any>(null);
  const activeEngineForStop = useRef<any>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Local storage for models list
  const [models, setModels] = useState<Array<{id:string, name:string, best?:string}>>(
    predefined.map(m => ({ id: m.id, name: m.name, best: m.best }))
  );
  const [activeModelEntryId, setActiveModelEntryId] = useState<string | null>(null);
  const activeModelId = useMemo(() => {
    const active = models.find(m => m.id === activeModelEntryId);
    return active?.id || DEFAULT_MODEL;
  }, [models, activeModelEntryId]);

  // Append message utility
  function addMsg(role: Msg['role'], content: string) {
    setMessages(prev => [...prev, { role, content }]);
    setTimeout(() => {
      chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
    }, 0);
  }

  function escapeHtml(s: string){ 
    return (s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'} as any)[c]) 
  }

  async function ensureEngine(mid: string) {
    if (!(navigator as any).gpu) {
      addMsg('sys', 'Error: WebGPU not available in this browser/profile. Try a recent Chrome/Edge.');
      throw new Error('WebGPU not available');
    }
    if (!engineRef.current) {
      setIsReady(false);
      setModelPill('Loading…');
      setStatus({ label: 'Initializing engine', percent: 0, details: '' });

      const webllm = await loadWebLLM();
      const initProgressCallback = (progress: any) => {
        const percent = (progress.progress || 0) * 100;
        const text: string = progress.text || '';
        const match = text.match(/[\(\[]([\d\/]+)[\)\]]/);
        const details = `${match ? match[1] : ''} | ${progress.timeElapsed?.toFixed?.(1) ?? '0.0'}s elapsed`;
        setStatus({ label: text.split('...')[0]?.replace(/(\S)\[/g, '$1 [') || 'Working…', percent, details });
      };
      try {
        engineRef.current = await webllm.CreateMLCEngine(mid, { initProgressCallback });
        setStatus(null);
        setIsReady(true);
        setModelPill(mid);
      } catch (e:any) {
        setStatus(null);
        setIsReady(false);
        setModelPill('Load failed');
        addMsg('sys', `Fatal Error: ${e?.message || e}`);
        throw e;
      }
    } else {
      setIsReady(true);
    }
    return engineRef.current;
  }

  function stopStreaming(){
    try {
      if (activeEngineForStop.current?.interruptGenerate) {
        activeEngineForStop.current.interruptGenerate();
      }
    } catch {}
  }

  async function onSend(){
    if (isStreaming) { stopStreaming(); return; }
    const trimmed = input.trim();
    if (!trimmed && files.length === 0) return;

    // basic manifest + (no base64 to keep it simple)
    const manifest = files.length
      ? 'Attached files:\n' + files.map(f => `- ${f.name} (${Math.ceil(f.size/1024)} KB)`).join('\n') + '\n\n'
      : '';

    addMsg('user', manifest + (trimmed ? `User message:\n${trimmed}` : ''));
    setInput('');
    setFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = '';

    try {
      const engine = await ensureEngine(activeModelId);
      setIsStreaming(true);
      activeEngineForStop.current = engine;
      
      const placeholderIndex = messages.length + 1; // after addMsg
      setMessages(prev => [...prev, { role: 'assistant', content: '…' }]);

      const chunks = await engine.chat.completions.create({ messages: [{ role:'user', content: manifest + trimmed }], stream: true });
      let acc = '';
      try {
        for await (const c of chunks) {
          const delta = c?.choices?.[0]?.delta?.content || '';
          if (delta) {
            acc += delta;
            setMessages(prev => prev.map((m, i) => i === placeholderIndex ? ({ ...m, content: acc }) : m));
            chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
          }
        }
      } finally {
        setIsStreaming(false);
      }
    } catch (e:any) {
      addMsg('sys', 'Error: Could not get a response.');
      setIsStreaming(false);
    }
  }

  function clearChat(){ setMessages([]); }

  // Model sidebar open/close
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <main>
      <div className="bar" style={{borderTop: '1px solid var(--line)'}}>
        <span className="pill">Model: <span>{modelPill}</span></span>
        <button id="btnModels" className={'ghost' + (sidebarOpen ? ' active' : '')} onClick={() => setSidebarOpen(v => !v)} title="Models">
          {/* icon */}
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12h4l2-6 4 12 2-6h4"/>
          </svg>
        </button>
        <button id="btnDiag" className={'ghost ' + (diagOpen ? 'pinned' : '')} onClick={() => setDiagOpen(v=>!v)} title={diagOpen ? 'Unpin & Close' : 'Show Diagnostics'}>
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="16" x2="12" y2="12"/>
            <circle cx="12" cy="8" r="1" fill="currentColor" stroke="none"/>
          </svg>
        </button>
      </div>
      <div className="panel-wrap">
        <div className={'panel log ' + (diagOpen ? 'open' : '')}>
          <div className="rowl">
            <span className="tag ok">OK</span>
            <div>Page ready.</div>
          </div>
        </div>
      </div>

      <div className="chat" ref={chatRef} id="chat">
        {messages.map((m, idx) => (
          <div key={idx} className={'msg ' + (m.role === 'user' ? 'user' : m.role === 'assistant' ? 'assistant' : 'sys')}>
            <strong>{m.role === 'user' ? 'You' : m.role === 'assistant' ? 'Assistant' : 'System'}:</strong> {m.content}
          </div>
        ))}
      </div>

      <div className="composer">
        <div className="composer-row">
          <textarea
            id="input"
            placeholder="Type a message…"
            value={input}
            onChange={(e)=>setInput(e.target.value)}
            disabled={!isReady}
          />
          <button
            id="attach"
            title="Attach file"
            aria-label="Attach file"
            onClick={()=>fileInputRef.current?.click()}
            style={{alignSelf:'stretch', width:44, background:'#374151', borderColor:'#4b5563', color:'#e5e7eb', display:'inline-flex', alignItems:'center', justifyContent:'center', padding:0}}
            disabled={!isReady}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
            </svg>
          </button>
          <input ref={fileInputRef} type="file" multiple hidden onChange={e => setFiles(Array.from(e.target.files || []))} />
          <button id="attachSettings" className="icon-btn" title="Attachment options" aria-label="Attachment options" disabled>
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3"></circle>
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 8 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.4 15a1.65 1.65 0 0 0-1.51-1H2a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 3.4 8a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 8 3.4a1.65 1.65 0 0 0 1-1.51V2a2 2 0 1 1 4 0v.09c0 .65.39 1.24 1 1.51a1.65 1.65 0 0 0 1.82.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 8c.65 0 1.24.39 1.51 1H21a2 2 0 1 1 0 4h-.09c-.65 0-1.24.39-1.51 1z"></path>
            </svg>
          </button>
          <button id="send" className={'primary' + (isStreaming ? ' streaming' : '')} onClick={onSend} disabled={!isReady || (!input.trim() && files.length===0)}>
            {isStreaming ? 'Stop' : 'Send'}
          </button>
          <button id="clear" title="Clear chat" aria-label="Clear chat" onClick={clearChat}>
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 6h18"/>
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
              <path d="M10 11v6"/>
              <path d="M14 11v6"/>
              <path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>

        {files.length > 0 && (
          <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',margin:'4px 0 0 0'}}>
            {files.map((f, i) => (
              <span key={i} style={{border:'1px solid var(--line)', borderRadius:999, padding:'4px 8px', fontSize:12, background:'#0b1222'}}>
                {f.name} ({Math.ceil(f.size/1024)} KB)
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Right Sidebar: Models */}
      <aside className={'sidebar ' + (sidebarOpen ? 'open' : '')} aria-label="Models Sidebar">
        <div className="sidebar-header">
          <div className="sidebar-title">Models</div>
          <div className="grow" />
          <button className="ghost icon-btn" title="Close" aria-label="Close sidebar" onClick={()=>setSidebarOpen(false)}>
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>

        <div className="sidebar-list">
          <div className="sidebar-section active">
            {predefined.map((m) => {
              const active = activeModelId === m.id;
              return (
                <div key={m.id} className={'model-item ' + (active ? 'active' : '')}>
                  <div className="model-main">
                    <div className="model-name" data-tip={m.best ? `Best for: ${m.best}` : undefined}>{m.name}</div>
                    <div className="model-id">{m.id}</div>
                  </div>
                  <div className="model-actions">
                    {active ? (
                      <button className="deactivate-btn" onClick={async () => {
                        // unload engine
                        try {
                          if (engineRef.current?.unload) await engineRef.current.unload();
                          else if (engineRef.current?.dispose) await engineRef.current.dispose();
                        } catch {}
                        engineRef.current = null;
                        setIsReady(false);
                        setModelPill('Not loaded');
                      }}>Deactivate</button>
                    ) : (
                      <button className="primary activate-btn" onClick={async ()=>{
                        // fresh engine for this model
                        engineRef.current = null;
                        addMsg('sys', `Loading model: ${m.id}...`);
                        try {
                          await ensureEngine(m.id);
                          setActiveModelEntryId(m.id);
                          addMsg('sys', `Successfully loaded model: ${m.id}`);
                          setSidebarOpen(false);
                        } catch {
                          addMsg('sys', `Failed to load model.`);
                        }
                      }}>Activate</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="sidebar-footer">
          <button id="btnSidebarSelfTest" className="success" disabled={!isReady} onClick={async ()=>{
            const prompt = 'Say: "WebLLM local is working." Keep it brief.';
            addMsg('user', prompt);
            try {
              const engine = await ensureEngine(activeModelId);
              setIsStreaming(true);
              activeEngineForStop.current = engine;
              const chunks = await engine.chat.completions.create({
                messages: [{ role: 'system', content: 'Be very succinct.' }, { role: 'user', content: prompt }],
                stream: true
              });
              let acc = '';
              addMsg('assistant', '…');
              const idx = messages.length + 1;
              for await (const c of chunks) {
                const delta = c?.choices?.[0]?.delta?.content || '';
                if (delta) {
                  acc += delta;
                  setMessages(prev => prev.map((m, i) => i === idx ? ({ ...m, content: acc }) : m));
                }
              }
            } finally {
              setIsStreaming(false);
            }
          }}>Self‑test</button>
          <button id="btnAddModel" disabled className="primary">Add Model</button>
        </div>
      </aside>

      {/* Status bar */}
      <div className={'status ' + (status ? '' : 'hidden')}>
        <div className="status-text">
          <span className="status-label">{status?.label}</span>
          <span className="status-percent">{status ? status.percent.toFixed(1) + '%' : ''}</span>
        </div>
        <div className="progress-bar">
          <div className="progress-bar-inner" style={{width: status ? `${status.percent}%` : '0%'}} />
        </div>
        <div className="status-subtext">
          <span className="status-details">{status?.details}</span>
        </div>
      </div>
    </main>
  );
}
