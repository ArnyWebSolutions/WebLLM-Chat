WebLLM Local Chat — Next.js (App Router) + Vercel

A client-only Next.js app that runs WebLLM in the browser via WebGPU.
This project vendors the WebLLM package from a local tarball during install (no external import("https://…") and no npm dependency required).

Quickstart
# 1) Make sure this file exists at the repo root (same folder as package.json):
#    mlc-ai-web-llm-0.2.45.tgz

# 2) Install deps (postinstall will extract the tarball into /public)
npm install

# 3) Run locally
npm run dev
# open http://localhost:3000


Requirements

Node.js ≥ 18.18 (20.x recommended)

A browser with WebGPU (e.g., recent Chrome/Edge). The app checks for navigator.gpu.

How the vendoring works

We keep mlc-ai-web-llm-0.2.45.tgz in the repo root and extract the browser build into public/ during install:

package.json (relevant part)

{
  "scripts": {
    "postinstall": "mkdir -p public/vendor/web-llm && tar -xzf ./mlc-ai-web-llm-0.2.45.tgz -C public/vendor/web-llm --strip-components=1 package/lib",
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  }
}


This creates:

public/vendor/web-llm/lib/
  index.js
  index.js.map
  *.d.ts
  *.d.ts.map
  ...other files from package/lib


Anything in public/ is served statically. We then import at runtime from that path.

Client-only runtime import (no bundling)

In your client component (e.g., components/Chat.tsx):

'use client';

// Typing is optional when vendoring; "any" is fine.
type WebLLM = any;

async function loadWebLLM(): Promise<WebLLM> {
  // Load the vendored ESM from /public (don’t bundle with Webpack)
  const mod = await import(
    /* webpackIgnore: true */
    '/vendor/web-llm/lib/index.js'
  );
  return mod as any;
}


And ensure the component renders only on the client (example from app/page.tsx):

'use client';
import dynamic from 'next/dynamic';

const Chat = dynamic(() => import('../components/Chat'), { ssr: false });

export default function Page() {
  return <Chat />;
}

Verify the vendor files

After npm install, visit:

http://localhost:3000/vendor/web-llm/lib/index.js


If the file loads, the vendoring step is working.

Deploying to Vercel

Push the repo with:

mlc-ai-web-llm-0.2.45.tgz at the repo root

The postinstall script in package.json

Import the repo in Vercel (or push to an existing project).

Build logs should show postinstall running and the files appearing under public/vendor/web-llm/lib/.

Tip: If your Next.js app lives in a subfolder, set that as the project’s Root Directory in Vercel settings.

Updating WebLLM

To bump the version later:

Replace the tarball at repo root, e.g. mlc-ai-web-llm-0.2.46.tgz.

Update the version in the postinstall script path.

Commit & push; Vercel will rebuild and re-extract.

Optionally also extract the upstream LICENSE for clarity:

"postinstall": "mkdir -p public/vendor/web-llm && \
tar -xzf ./mlc-ai-web-llm-0.2.45.tgz -C public/vendor/web-llm --strip-components=1 package/lib && \
tar -xzf ./mlc-ai-web-llm-0.2.45.tgz -C public/vendor/web-llm --strip-components=1 package/LICENSE package/README.md"

Project structure (simplified)
.
├─ app/
│  ├─ page.tsx
│  └─ globals.css
├─ components/
│  └─ Chat.tsx
├─ public/
│  └─ vendor/
│     └─ web-llm/
│        └─ lib/               ← extracted from tarball on install
├─ mlc-ai-web-llm-0.2.45.tgz   ← kept at repo root
├─ package.json
├─ next.config.js
└─ tsconfig.json

Common issues & fixes

404 on /vendor/web-llm/lib/index.js
The tarball wasn’t extracted. Make sure postinstall ran, the tarball filename is correct, and it’s in the repo root. Re-run npm install.

SSR errors / “window is not defined”
Ensure the importing component has 'use client' and is loaded with ssr: false.

WebGPU not available
Use a recent Chrome/Edge and enable WebGPU if necessary. The app won’t run model inference without it.

CSP blocks
This setup avoids eval tricks; the import is a standard ESM fetch. If you use a strict CSP, ensure the app can fetch /vendor/web-llm/lib/index.js.

Switching to npm dependency (optional)

If you later prefer the standard dependency path:

npm i @mlc-ai/web-llm
# Remove the postinstall vendor step from package.json
# Update your import to: await import('@mlc-ai/web-llm')


Both approaches work—the vendored tarball keeps builds deterministic without hitting external CDNs during build.

License

This project vendors files from @mlc-ai/web-llm.
Please retain the upstream LICENSE when vendoring. If you used the optional extraction step above, it will be placed in public/vendor/web-llm/LICENSE.
