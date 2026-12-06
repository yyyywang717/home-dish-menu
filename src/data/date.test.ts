import assert from 'node:assert/strict';
import test from 'node:test';
import { localDateISO, relativeTime, shortTime } from './date.ts';

test('UTC 15:30 在上海已经是 23:30，仍是同一天', () => {
  assert.equal(localDateISO(new Date('2026-12-01T15:30:00Z')), '2026-12-01');
});

test('UTC 16:30 在上海已经跨到第二天', () => {
  assert.equal(localDateISO(new Date('2026-12-01T16:30:00Z')), '2026-12-02');
});

test('UTC 23:59 在上海是次日 07:59', () => {
  assert.equal(localDateISO(new Date('2026-12-01T23:59:00Z')), '2026-12-02');
});

test('相对时间按分钟、小时、天递进', () => {
  const now = new Date('2026-12-02T12:00:00+08:00');
  assert.equal(relativeTime('2026-12-02T11:59:40+08:00', now), '刚刚');
  assert.equal(relativeTime('2026-12-02T11:30:00+08:00', now), '30 分钟前');
  assert.equal(relativeTime('2026-12-02T09:00:00+08:00', now), '3 小时前');
  assert.equal(relativeTime('2026-11-30T09:00:00+08:00', now), '2 天前');
});

test('短时间格式不依赖运行环境时区', () => {
  assert.equal(shortTime('2026-12-01T15:30:00Z'), '12月1日 23:30');
});
