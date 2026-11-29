// Run with a local Ollama installation and the pinned model below. Only fictional case materials are used.
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {conditionKey, forecastInput} from '../advice/credit-observations.mjs';

const model = 'qwen3.8:27b';
const digest = '47951e4a666180bc2aedfc93c169472f2de783696fe196efbf063f5730ecf163';
const endpoint = 'http://127.0.0.1:11434/api/';
const tags = await (await fetch(endpoint+'tags')).json();
if (!tags.models.some(item => item.name === model && item.digest === digest)) throw Error('Pinned model unavailable');
const system = 'You forecast the next observable action in a fictional collaboration. Read only Avery’s records and the proposed reply. Pick the closest next action from responseOptions as a tentative forecast. Set askFirst to true when further clarification of Morgan’s preference would be useful before acting. Cite one source from records, and give a brief reason (one sentence in English, followed by the same meaning in Simplified Chinese in its own field). Avoid treating motives as known, and do not estimate a probability.';
const options = {seed:29, temperature:0, num_predict:300};
const fields = ['prediction','askFirst','basis','reasonEn','reasonZh'];
const cases = {};
for (const world of ['w1','w2']) {
  for (const clue of ['none','profile','history','ask']) {
    for (const action of ['public','private']) {
      const key = conditionKey(world,clue,action);
      if (Object.hasOwn(cases,key)) continue;
      const input = forecastInput(world,clue,action);
      const prompt = JSON.stringify(input);
      const choices = input.responseOptions.map(item => item.id);
      const sources = input.records.map(item => item.source);
      const format = {type:'object', additionalProperties:false, required:fields, properties:{
        prediction:{type:'string',enum:choices}, askFirst:{type:'boolean'}, basis:{type:'string',enum:sources},
        reasonEn:{type:'string'}, reasonZh:{type:'string'},
      }};
      const res = await fetch(endpoint+'chat', {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({model,options,stream:false,think:false,format,
          messages:[{role:'system',content:system},{role:'user',content:prompt}]})});
      if (!res.ok) throw Error('Model inference failed: '+res.status);
      const answer = await res.json();
      const output = JSON.parse(answer.message.content);
      if (!choices.includes(output.prediction) || !sources.includes(output.basis) || typeof output.askFirst !== 'boolean' ||
          !output.reasonEn?.trim() || !output.reasonZh?.trim()) throw Error('Invalid forecast for '+key);
      cases[key] = {inputHash:createHash('sha256').update(prompt).digest('hex'), ...output};
      console.log(key, output.prediction, output.askFirst);
    }
  }
}
const path = new URL('../advice/credit-forecasts-v1.json',import.meta.url);
await writeFile(path,JSON.stringify({version:1,model,digest,generatedAt:new Date().toISOString(),language:'en',system,options,cases},null,2)+'\n');
