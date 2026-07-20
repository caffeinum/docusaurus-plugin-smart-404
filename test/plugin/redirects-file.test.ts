/// <reference types="bun" />
import { test, expect } from 'bun:test';
import { buildRedirectsFile } from '../../src/plugin/redirects-file.js';

test('builds netlify-format lines with trailing newline', () => {
  expect(buildRedirectsFile({ '/old': '/new', '/a/b': '/c' })).toBe('/old /new 301\n/a/b /c 301\n');
});

test('throws on empty aliases map', () => {
  expect(() => buildRedirectsFile({})).toThrow(/aliases map is empty/);
});

test('throws when a path does not start with /', () => {
  expect(() => buildRedirectsFile({ old: '/new' })).toThrow(/must start with "\/"/);
  expect(() => buildRedirectsFile({ '/old': 'new' })).toThrow(/must start with "\/"/);
});

test('throws on whitespace inside a path', () => {
  expect(() => buildRedirectsFile({ '/old page': '/new' })).toThrow(/contains whitespace/);
});

test('throws on empty string path', () => {
  expect(() => buildRedirectsFile({ '/old': '' })).toThrow(/non-empty string/);
});
