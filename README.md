# WebLLM Chat on Vercel

This Next.js app runs WebLLM in a WebGPU-capable browser. The browser runtime is checked in under `public/vendor/web-llm/lib/`. A deployment serves those files directly. The package dependency provides the WebLLM types used by the Next.js project.

## Local development

Install the dependencies with `npm install` and start the app with `npm run dev`. Use a current Chrome or Edge browser with WebGPU enabled. In the browser network panel, check that `/vendor/web-llm/lib/index.js` returns JavaScript from this site before loading a model.

## Deployment

Set the Vercel project root to the directory containing `package.json` and use the existing `npm run build` command. Keep the checked-in browser runtime with the source. When updating WebLLM, update the vendored files and package version together. Verify the deployed module URL and complete a model interaction on a WebGPU-capable device.

A 404 for the runtime means the published files or import path differ from the checked-in `public/vendor/web-llm/lib/index.js`. Load WebLLM only from a client component.
