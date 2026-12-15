import { test } from 'node:test';
import assert from 'node:assert/strict';
import { open, readFile, stat } from 'node:fs/promises';

const asset = path => new URL('../social-world/' + path, import.meta.url);

test('the public game has no dependency on a model server or a developer machine', async () => {
  const html = await readFile(asset('index.html'), 'utf8');
  assert.ok(html.includes('content="connect-src https://api.apisfreellm.com/v1/chat/completions;'));
  assert.match(html, /study=social&amp;live=1/);
  assert.doesNotMatch(html, /localhost|127\.0\.0\.1|\/Users\/|file:\/\//);
  assert.match(html, /data:image\/jpeg;base64/);
  assert.match(html, /href="\.\/film\/"/);
  assert.ok((await stat(asset('lantern.jpg'))).size > 0);
});

test('gameplay film includes captions, a transcript, ordered chapters and a streamable MP4', async () => {
  const page = await readFile(asset('film/index.html'), 'utf8');
  const captions = await readFile(asset('film/intro.en.vtt'), 'utf8');
  const script = await readFile(asset('film/intro.txt'), 'utf8');
  const chapters = Array.from(page.matchAll(/data-time="([0-9.]+)"/g), match => Number(match[1]));
  assert.equal(chapters[0], 0);
  assert.ok(chapters.length > 1 && chapters.every((t, i) => t < 120 && (!i || t > chapters[i - 1])));
  assert.match(page, /<track .*src="intro.en.vtt"/);
  assert.match(page, /<source src="intro.mp4"/);
  assert.match(captions, /^WEBVTT/);
  for (const cue of captions.trim().split('\n\n').slice(1)) {
    const [, ...text] = cue.split('\n');
    assert.ok(script.includes(text.join(' ')));
  }
  const film = await open(asset('film/intro.mp4'));
  try {
    const { buffer } = await film.read(Buffer.alloc(128), 0, 128, 0);
    assert.equal(buffer.toString('ascii', 4, 8), 'ftyp');
    assert.ok(buffer.includes('moov'));
  } finally {
    await film.close();
  }
});
