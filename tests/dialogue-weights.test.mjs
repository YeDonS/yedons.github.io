import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getModelFile} from '../advice/dialogue-weights.mjs';

test('model ranges assemble in byte order and an interrupted download reuses completed ranges',async t=>{
  const chunk=8*1024*1024, size=chunk+8, cache=new Map();
  t.mock.method(globalThis,'fetch',async(_url,{headers})=>{
    const [,s,e]=/^bytes=(\d+)-(\d+)$/.exec(headers.Range);
    if (+s!==0 && failLast) throw Error('Disconnected');
    fetched.push(+s);
    return new Response(new Uint8Array(+e-Number(s)+1).fill(+s===0 ? 17 : 42),{
      status:206,headers:{'Content-Range':'bytes '+s+'-'+e+'/'+size},
    });
  });
  const saved=Object.getOwnPropertyDescriptor(globalThis,'caches');
  Object.defineProperty(globalThis,'caches',{configurable:true,value:{open:async()=>({
    match:async key=>cache.get(key.href)?.clone(),put:async(key,response)=>cache.set(key.href,response),
  })}});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'caches',saved);else delete globalThis.caches;});
  let failLast=true;
  const url='https://model.test/revision/weights.gguf',fetched=[];
  await assert.rejects(getModelFile(url,size),/Disconnected/);
  assert.equal(cache.size,1);
  failLast=false;
  const progress=[];
  const model=await getModelFile(url,size,{onProgress:value=>progress.push(value)});
  assert.equal(model.size,size);
  assert.deepEqual(fetched,[0,chunk]);
  assert.deepEqual([...new Uint8Array(await model.slice(chunk-2,chunk+2).arrayBuffer())],[17,17,42,42]);
  assert.equal(progress.at(-1),1);
  const stop=new AbortController();stop.abort();
  await assert.rejects(getModelFile(url,size,{signal:stop.signal}),{name:'AbortError'});
});
