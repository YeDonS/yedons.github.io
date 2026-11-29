function escape(value) {
  if (typeof value !== 'string') throw new TypeError('Expected a text value.');
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function timelineEntry({ organization, role, dates, detail }) {
  return `<article class="entry">
    <p class="entry-date">${escape(dates)}</p>
    <div class="entry-body">
      <h3>${escape(organization)}</h3>
      <p class="entry-role">${escape(role)}</p>
      ${detail ? `<p class="entry-detail">${escape(detail)}</p>` : ''}
    </div>
  </article>`;
}

function publicationEntry({ title, authors, venue, url }) {
  let heading = escape(title);
  if (url) {
    const destination = new URL(url);
    if (!['https:', 'http:'].includes(destination.protocol)) {
      throw new Error('Publication URLs must start with https:// or http://.');
    }
    heading = `<a href="${escape(destination.href)}">${heading}</a>`;
  }
  return `<article class="publication">
    <h3>${heading}</h3>
    ${authors ? `<p class="authors">${escape(authors)}</p>` : ''}
    <p class="venue">${escape(venue)}</p>
  </article>`;
}

function interestEntry({ title, demo }) {
  return `<li>${demo ? `<a href="${escape(demo)}">${escape(title)}</a>` : escape(title)}</li>`;
}

function projectEntry({ title, stage, action, question, description, demo, scene, sceneLabel, image, filmPair, imageAlt, github, preview, extraLink, extraLabel }) {
  let visual;
  if (filmPair) {
    visual = `<div class="film-diptych" role="img" aria-label="${escape(imageAlt)}">${filmPair.map(src =>
      `<span><img src="${escape(src)}" width="1536" height="1024" alt=""></span>`).join('')}</div>`;
  } else {
    visual = image
    ? `<img src="${escape(image)}" width="1536" height="1024" alt="${escape(imageAlt)}">`
    : `<div class="decision-preview" aria-hidden="true"><strong>${escape(preview.question)}</strong>
      <div class="diagram-voices">${preview.voices.map(voice => `<span>${escape(voice)}</span>`).join('')}</div>
      <span class="diagram-end">${escape(preview.decision)}</span></div>`;
  }
  return `<article class="project">
    <a class="project-visual" href="${escape(demo)}" aria-label="Explore ${escape(title)}">${visual}</a>
    <div>${stage ? `<p class="project-stage">${escape(stage)}</p>` : ''}
    <h3><a href="${escape(demo)}">${escape(title)}</a></h3>
    <p class="question">${escape(question)}</p><p>${escape(description)}</p>
    <div class="actions"><a class="primary" href="${escape(demo)}">${escape(action ?? 'Try the demo')}</a>${scene ? `<a href="${escape(scene)}">${escape(sceneLabel ?? 'Audience network')}</a>` : ''}
    ${extraLink ? `<a href="${escape(extraLink)}">${escape(extraLabel)}</a>` : ''}
    ${github ? `<a href="${escape(github)}">GitHub</a>` : ''}</div></div></article>`;
}

export function renderHome(profile, template) {
  const homepageUrl = new URL(profile.homepageUrl);
  if (homepageUrl.protocol !== 'https:' || homepageUrl.search || homepageUrl.hash) {
    throw new Error('homepageUrl must be a stable HTTPS address without a query or fragment.');
  }

  const values = {
    NAME: escape(profile.name),
    HOMEPAGE_URL: escape(homepageUrl.href),
    INITIALS: escape(profile.initials),
    BIO: escape(profile.bio),
    CONTACT: profile.email
      ? `<a class="contact-link" href="mailto:${escape(profile.email)}">${escape(profile.email)}</a>`
      : '',
  };

  const navigation = [];
  for (const [id, title, render] of [
    ['projects', 'Projects', projectEntry],
    ['interests', 'Research interests', interestEntry],
    ['manuscripts', 'Manuscripts under review', ({title, authors, venue}) => publicationEntry({title, authors, venue})],
    ['experience', 'Experience', timelineEntry],
    ['education', 'Education', timelineEntry],
    ['publications', 'Publications', publicationEntry],
    ['preprints', 'Preprints', publicationEntry],
  ]) {
    const entries = profile[id];
    if (!Array.isArray(entries)) throw new TypeError(`${id} must be a list.`);
    const token = id.toUpperCase();
    values[token] = '';
    if (entries.length === 0) continue;
    const position = template.indexOf(`{{${token}}}`);
    if (position < 0) throw new Error(`Missing {{${token}}} in the template.`);
    const navLabel = {interests: 'Research', manuscripts: 'Manuscripts'}[id] ?? title;
    navigation.push({ position, link: `<a href="#${id}">${navLabel}</a>` });
    const body = entries.map(render).join('\n');
    values[token] = `<section class="cv-section" id="${id}" aria-labelledby="${id}-heading">
    <h2 class="section-heading" id="${id}-heading">${title}</h2>
    ${id === 'interests' ? `<ul class="topic-list">${body}</ul>` : `<div class="entry-list">${body}</div>`}
  </section>`;
  }
  values.NAV = navigation.sort((a, b) => a.position - b.position).map(({ link }) => link).join('\n');
  return template.replace(/{{([A-Z_]+)}}/g, (_match, token) => {
    if (!Object.hasOwn(values, token)) throw new Error(`Unknown template field {{${token}}}.`);
    return values[token];
  }).replace(/^[ \t]+$/gm, '');
}
