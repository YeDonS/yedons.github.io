import {normalizeIntervention, simulateIntervention} from './intervention.mjs';
import {lang} from '../lab-ui/language.mjs';

const runtimeUrl = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';
const revisions = {
  q4f16_1: '32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad',
  q4f32_1: '8e6ec5f417c7d0e1414703ef619b8a24686e3ab0',
};
const comparisonCache = new Map();
let engineReady, busy = false, reportDownload;

async function loadEngine() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter is available. You can still explore and share the recorded runs.');
  const variant = adapter.features.has('shader-f16') ? 'q4f16_1' : 'q4f32_1';
  const name = 'Qwen2.5-0.5B-Instruct-' + variant + '-MLC';
  const {CreateMLCEngine, prebuiltAppConfig} = await import(runtimeUrl);
  const source = prebuiltAppConfig.model_list.find(item => item.model_id === name);
  if (!source) throw new Error('The browser model could not be found.');
  const spec = {...source, model: source.model + '/resolve/' + revisions[variant] + '/'};
  const engine = await CreateMLCEngine(name, {
    appConfig: {...prebuiltAppConfig, model_list: [spec]},
    initProgressCallback: progress => reportDownload?.(progress.text),
    logLevel: 'WARN',
  });
  return {engine, model: {name, digest: revisions[variant]}};
}

export async function runBrowserIntervention(replay, input, {onProgress, signal} = {}) {
  const outputLanguage = lang();
  const intervention = normalizeIntervention(replay, input);
  if (busy) throw new Error('A model run is already in progress in this tab.');
  signal?.throwIfAborted();
  busy = true;
  reportDownload = onProgress;
  let currentEngine;
  const stop = () => currentEngine?.interruptGenerate();
  signal?.addEventListener('abort', stop, {once: true});
  try {
    onProgress?.('Preparing the browser model…');
    engineReady ??= loadEngine().catch(error => { engineReady = undefined; throw error; });
    const {engine, model} = await engineReady;
    currentEngine = engine;
    signal?.throwIfAborted();
    async function infer({messages, format, inferenceSeed}) {
      const request = {messages, temperature: 0, seed: inferenceSeed, max_tokens: 220,
        response_format: {type:'json_object', schema:JSON.stringify(format)}};
      const result = await engine.chat.completions.create(request);
      signal?.throwIfAborted();
      const answer = result.choices[0]?.message.content;
      if (!answer) throw new Error('No statement was returned by the browser model.');
      try { return JSON.parse(answer); }
      catch { throw new Error('The browser model returned an incomplete statement. Please retry.'); }
    }
    return await simulateIntervention(replay, intervention, {
      model, infer, signal, comparisonCache, outputLanguage,
      onProgress: ({key,calls}) => onProgress?.('Browser model · decision ' + calls + ' · ' + key),
    });
  } finally {
    signal?.removeEventListener('abort', stop);
    busy = false;
    reportDownload = undefined;
  }
}
