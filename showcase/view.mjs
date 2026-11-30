import {createElement as h, useState} from 'react';

function Controls({data, onChange}) {
  const groupName = 'pv-' + data.type;
  return h('fieldset', {className: 'pv-controls'},
    h('legend', {className: 'pv-sr'}, data.type === 'drama' ? 'Choose a cut of Last Bus' : 'Choose when the advisor nods'),
    h('span', {className:'pv-invite', 'aria-hidden':'true'}, data.type === 'drama' ? 'Switch the cut' : 'Move the nod'),
    data.variants.map((variant, index) => h('label', {key: variant.id},
      h('input', {type: 'radio', name: groupName, value: variant.id, defaultChecked: index === 0, onChange: () => onChange(variant.id)}),
      h('span', null, variant.label)
    )));
}

function Film({data, choice, Evidence}) {
  return h('div', {className: 'pv-film-frame'},
    h('div', {className: 'pv-face-original', 'aria-hidden': 'true'}),
    h('div', {className: 'pv-face-alternate', 'aria-hidden': 'true'}),
    h('div', {className: 'pv-film-shade'}),
    data.variants.map(variant => h('div', {key: variant.id, className: 'pv-cut', 'data-version': variant.id},
      h('div', {className: 'pv-topline'}, h('i', null, data.title), h('span', null, variant.comparison)),
      h('div', {className: 'pv-caption'},
        h('span', {className: 'pv-speaker'}, 'Aya'),
        h(Evidence, {active: choice.id === variant.id && (choice.prior === 'rewrite' || choice.id === 'rewrite')},
          h('p', null, '“' + variant.line + '”'))
      ),
      h('span', {className: 'pv-sr'}, variant.alternateFace ? 'A different actor’s face at the bus window.' : 'Aya at the bus window.')
    )));
}

function Nod({data, choice, Evidence}) {
  return h('div', {className:'pv-nod-frame'},
    h('div', {className:'pv-nod-photo'},
      h('img', {src:'/advice/media/advisor.webp', width:680, height:680, alt:'A fictional advisor listening.'}),
      h('video', {className:'pv-nod-motion', muted:true, playsInline:true, preload:'none', 'aria-hidden':true}),
      h('span', {className:'pv-avatar-label'}, 'Simulated advisor')),
    h('div', {className:'pv-nod-copy'},
      h('div', {className:'pv-topline'}, h('i', null, data.title)),
      h('span', {className:'pv-speaker'}, 'The student'),
      h('ol', {className:'pv-claims'}, data.claims.map((line, index) =>
        h('li', {key:line, 'data-clause':index === 0 ? 'first' : 'second'}, line))),
      h('div', {className:'pv-fixed-reply'},
        h('span', {className:'pv-speaker'}, 'Fixed reply'),
        h('p', null, '“' + data.reply + '”')),
      h('div', {className:'pv-cue-readout', 'aria-live':'polite', 'aria-atomic':'true'}, data.variants.map(variant =>
        h('span', {key:variant.id, 'data-version':variant.id},
          h(Evidence, {active:variant.id === choice.id && !!choice.prior},
            variant.insight))))));
}

function PlainFrame({children}) {
  return h('div', {className: 'pv-stage'}, children);
}

function PlainEvidence({children}) {
  return h('div', null, children);
}

export function Preview({data, Motion = PlainFrame, Evidence = PlainEvidence}) {
  const [choice, setChoice] = useState({id: data.variants[0].id, prior: null});
  const choose = id => setChoice(current => id === current.id ? current : {id, prior: current.id});
  return h('div', {className: 'pv pv-' + data.type},
    h(Motion, {type: data.type, selected: choice.id}, h(data.type === 'drama' ? Film : Nod, {data, choice, Evidence})),
    h(Controls, {data, onChange: choose})
  );
}
