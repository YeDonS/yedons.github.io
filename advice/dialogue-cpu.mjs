import {getModelFile} from './dialogue-weights.mjs';

const library = 'https://cdn.jsdelivr.net/npm/@wllama/wllama@2.3.7/esm/';
const revision = '7dabda4d13d513e3e842b20f0d435c732f172cbe';
const weights = 'https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/resolve/'+revision+'/qwen2.5-3b-instruct-q4_0.gguf';
const model = {name:'Qwen2.5-3B-Instruct-Q4_0 (CPU)',digest:revision};
const modelBytes = 1997879712;
let loaded;

export async function withCpuModel(task, {signal,onProgress}={}) {
  signal?.throwIfAborted();
  if (!loaded) {
    const {Wllama} = await import(library+'index.min.js');
    signal?.throwIfAborted();
    const instance = new Wllama({'single-thread/wllama.wasm':library+'single-thread/wllama.wasm'},
      {suppressNativeLog:true,allowOffline:true});
    try {
      onProgress?.({phase:'weights'});
      const file=await getModelFile(weights,modelBytes,{signal,onProgress:progress=>
        onProgress?.({phase:'weights',progress,loadedBytes:Math.round(progress*modelBytes),totalBytes:modelBytes})});
      signal?.throwIfAborted();
      onProgress?.({phase:'device'});
      await instance.loadModel([file],{n_threads:1,n_ctx:3072,n_batch:192,seed:73});
      signal?.throwIfAborted();
      loaded=instance;
    } catch (error) {
      await instance.exit().catch(()=>{});
      throw error;
    }
  }
  async function complete(messages,limit,grammar) {
    signal?.throwIfAborted();
    const output = await loaded.createChatCompletion(messages,{
      nPredict:limit,useCache:true,abortSignal:signal,
      sampling:{temp:0,top_k:1,...(grammar ? {grammar} : {})},
    });
    signal?.throwIfAborted();
    return output.trim();
  }
  async function infer({messages,format}) {
    if (!format) return {line:await complete(messages,150)};
    // The browser CPU decoder can reliably constrain a single token. Map its
    // choice back onto the same action vocabulary used by the GPU decoder.
    const [[field,{enum:actions}]]=Object.entries(format.properties);
    const letters=actions.map((_,i)=>String.fromCharCode(65+i));
    const choices=actions.map((action,i)=>letters[i]+' = '+action).join('. ');
    const [system,...dialogue]=messages;
    const prompt=actions.every((action,i)=>action===letters[i]) ? messages :
      [{...system,content:system.content+' Answer with one letter. '+choices},...dialogue];
    const grammar='root ::= '+letters.map(letter=>JSON.stringify(letter)).join(' | ');
    const label=await complete(prompt,1,grammar);
    return {[field]:actions[letters.indexOf(label)]};
  }
  return task({model,infer});
}
