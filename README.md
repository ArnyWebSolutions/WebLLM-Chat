WebLLM Next.js (Vercel)

Overview
Run WebLLM fully in the browser (WebGPU) with Next.js. The library is vendored from a local tarball during install, so there’s no external URL import and no npm dependency required.

Prerequisites

Node 18+ (Node 20 recommended)

A WebGPU-capable browser (recent Chrome or Edge)

Files you must have

Place this file at the repository root (same folder as package.json):
mlc-ai-web-llm-0.2.45.tgz

Steps

Add a postinstall script to package.json so the tarball is unpacked into /public:
(merge these into your existing scripts)
"scripts": {
"postinstall": "mkdir -p public/vendor/web-llm && tar -xzf ./mlc-ai-web-llm-0.2.45.tgz -C public/vendor/web-llm --strip-components=1 package/lib",
"dev": "next dev",
"build": "next build",
"start": "next start"
}

Use a client-only runtime import to load the vendored module (for example in components/Chat.tsx):
'use client';
async function loadWebLLM() {
const mod = await import(/* webpackIgnore: true */ '/vendor/web-llm/lib/index.js');
return mod;
}

Install and run locally:
npm install
npm run dev
then open http://localhost:3000

Verify that the vendored files are being served:
http://localhost:3000/vendor/web-llm/lib/index.js

If you see the JS file contents, the vendoring step worked.

Deploy to Vercel:
Commit and push the repo (including the tarball and package.json changes).
Vercel will run npm install, which triggers the postinstall and unpacks the files into public/vendor/web-llm/lib.

Notes

The extracted files live under:
public/vendor/web-llm/lib/...

Ensure any component that uses WebLLM is client-only (use client) and not server-rendered.

If your Next.js app is in a subfolder, set that folder as the Root Directory in Vercel project settings.

Troubleshooting

404 for /vendor/web-llm/lib/index.js:
The tarball path or filename is wrong, or postinstall didn’t run. Check that mlc-ai-web-llm-0.2.45.tgz exists at the repo root and re-run npm install.

“window is not defined” or SSR errors:
Only import and call loadWebLLM in client components. Avoid server usage.

WebGPU not available:
Use a recent Chrome/Edge and ensure WebGPU is enabled on your machine.
