
'use client';
import './globals.css';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

// Load Chat component only on the client
const Chat = dynamic(() => import('../components/Chat'), { ssr: false });

export default function Page() {
  // Gate on WebGPU to avoid flashing errors
  const [canRun, setCanRun] = useState(false);
  useEffect(() => {
    setCanRun(typeof navigator !== 'undefined' && 'gpu' in navigator);
  }, []);

  return (
    <div>
      <header>
        <div className="bar">
          <div className="brand">WebLLM Local Chat</div>
          <div className="grow" />
          <span className="pill">GPU: <span>{canRun ? 'WebGPU available' : 'WebGPU NOT available'}</span></span>
          {/* Model pill is inside the Chat component */}
        </div>
      </header>
      <Chat />
    </div>
  );
}
