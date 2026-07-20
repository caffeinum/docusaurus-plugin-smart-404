import { expect, test } from 'bun:test';
import { normalize, normalizePath } from '../../src/matcher/index.js';

test('lowercases', () => {
  expect(normalizePath('/Docs/Getting-Started')).toBe('/docs/getting-started');
});

test('url-decodes percent-encoded characters', () => {
  expect(normalizePath('/docs/caf%C3%A9')).toBe('/docs/café');
});

test('keeps malformed percent-encoding literal instead of throwing', () => {
  expect(normalizePath('/docs/%E0%A4%A')).toBe('/docs/%e0%a4%a');
});

test('strips trailing slash', () => {
  expect(normalizePath('/docs/intro/')).toBe('/docs/intro');
});

test('root path stays root', () => {
  expect(normalizePath('/')).toBe('/');
});

test('strips .md, .mdx and .html suffixes', () => {
  expect(normalizePath('/docs/intro.md')).toBe('/docs/intro');
  expect(normalizePath('/docs/intro.mdx')).toBe('/docs/intro');
  expect(normalizePath('/docs/intro.html')).toBe('/docs/intro');
});

test('does not strip unrelated extensions', () => {
  expect(normalizePath('/docs/intro.pdf')).toBe('/docs/intro.pdf');
});

test('collapses duplicate slashes', () => {
  expect(normalizePath('//docs///intro')).toBe('/docs/intro');
});

test('strips /index suffix', () => {
  expect(normalizePath('/docs/index')).toBe('/docs');
  expect(normalizePath('/docs/intro/index.html')).toBe('/docs/intro');
});

test('/index alone normalizes to root', () => {
  expect(normalizePath('/index.html')).toBe('/');
  expect(normalizePath('/index')).toBe('/');
});

test('adds missing leading slash', () => {
  expect(normalizePath('docs/intro')).toBe('/docs/intro');
});

test('combined: encoded, cased, extension, trailing slash', () => {
  expect(normalizePath('/Docs/Caf%C3%A9/Index.HTML'.toLowerCase())).toBe('/docs/café');
  expect(normalizePath('/Docs//Getting-Started.md/')).toBe('/docs/getting-started');
});

test('normalize is an alias of normalizePath', () => {
  expect(normalize).toBe(normalizePath);
});
