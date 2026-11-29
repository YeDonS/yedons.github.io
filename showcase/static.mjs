import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
import {getContinuityCase} from '../drama/continuity-model.mjs';
import {cases, acknowledgment} from '../advice/ack-model.mjs';
import {Preview} from './view.mjs';

const film = getContinuityCase('en');
const previews = {
  drama: {
    type: 'drama', title: film.title,
    variants: film.variants.map(({id, title, line, face}) => ({
      id, label: title, line, alternateFace: face !== film.variants[0].face,
      comparison: id === 'original' ? 'Original face & line' : (line === film.variants[0].line ? 'New face · Same line' : 'Same face · New line'),
    })),
  },
  advice: {
    type: 'advice', title: 'The advisor’s nod',
    claims: cases[0].claims.map(claim => claim.en), reply: acknowledgment.en,
    variants: [
      {id: 'none', label: 'No nod'},
      {id: 'first', label: 'Nod on claim 1'},
      {id: 'second', label: 'Nod on claim 2'},
    ],
  },
};

export function renderPreview(type) {
  const data = previews[type];
  if (!data) throw new Error('Unknown project preview: ' + type);
  const markup = renderToString(createElement(Preview, {data}));
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return '<div class="pv-root" data-project-preview><div data-preview-mount>' + markup +
    '</div><script type="application/json">' + json + '</script></div>';
}
