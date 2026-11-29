const runtimeUrl = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';
const revisions = {'0.5B':{
  q4f16_1:'32ff081fe7e4dfe4ffb167b94c66fdf11e02b8ad',
  q4f32_1:'8e6ec5f417c7d0e1414703ef619b8a24686e3ab0',
},'3B':{
  q4f16_1:'7690aaaa46df36b1be0fe93b9c9abac0497eff6c',
  q4f32_1:'dfa91e859b714acfa489a1464297080656c3460d',
}};
let loaded, busy = false;

async function loadModel(signal, onProgress, adapter, size) {
  adapter ??= await navigator.gpu?.requestAdapter();
  if (!adapter) throw Error('No WebGPU adapter is available. You can still explore and share the recorded runs.');
  const variant = adapter.features.has('shader-f16') ? 'q4f16_1' : 'q4f32_1';
  const name = 'Qwen2.5-'+size+'-Instruct-' + variant + '-MLC';
  const {MLCEngine,prebuiltAppConfig} = await import(runtimeUrl);
  signal?.throwIfAborted();
  const source = prebuiltAppConfig.model_list.find(item => item.model_id === name);
  if (!source) throw Error('The browser model could not be found.');
  const digest = revisions[size][variant];
  const spec = {...source,model:source.model+'/resolve/'+digest+'/'};
  const engine = new MLCEngine({appConfig:{...prebuiltAppConfig,model_list:[spec]},
    initProgressCallback:message => onProgress?.(message),logLevel:'WARN'});
  const stop = () => { void engine.unload().catch(()=>{}); };
  signal?.addEventListener('abort',stop,{once:true});
  try {
    await engine.reload(name);
    signal?.throwIfAborted();
    return {engine, size, model:{name,digest}};
  } catch (error) {
    await engine.unload().catch(()=>{});
    throw error;
  } finally { signal?.removeEventListener('abort',stop); }
}

export async function withBrowserModel(task,{signal,onProgress,adapter,size='0.5B'}={}) {
  signal?.throwIfAborted();
  if (busy) throw Error('A model run is already in progress in this tab.');
  busy=true;
  const stop = () => loaded?.engine.interruptGenerate();
  try {
    if (loaded && loaded.size !== size) {
      await loaded.engine.unload(); loaded=undefined;
    }
    loaded ??= await loadModel(signal,onProgress,adapter,size);
    signal?.throwIfAborted();
    signal?.addEventListener('abort',stop,{once:true});
    async function infer({messages,speechMessages,format,inferenceSeed,plainSpeech=false}) {
      signal?.throwIfAborted();
      const plain=plainSpeech || !format;
      const result = await loaded.engine.chat.completions.create({messages:plain ? speechMessages || messages : messages,
        temperature:0,seed:inferenceSeed,max_tokens:plain ? 150 : 220,
        ...(plain ? {} : {response_format:{type:'json_object',schema:JSON.stringify(format)}})});
      signal?.throwIfAborted();
      const answer=result.choices[0]?.message.content;
      if (!answer) throw Error('No statement was returned by the browser model.');
      if (plain) return {line:answer.trim()};
      try { return JSON.parse(answer); }
      catch { throw Error('The browser model returned an incomplete statement. Please retry.'); }
    }
    return await task({model:loaded.model,infer});
  } finally {
    signal?.removeEventListener('abort',stop);
    busy=false;
  }
}
