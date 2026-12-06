import assert from 'node:assert/strict';
import test from 'node:test';
import { averageScore, formatScore } from './stats.ts';

test('没人评分返回 null，界面显示「暂无评分」而不是 0.0', () => {
  assert.equal(averageScore([]), null);
  assert.equal(formatScore(null), '暂无评分');
});

test('平均分保留一位小数', () => {
  assert.equal(averageScore([4, 5]), 4.5);
  assert.equal(averageScore([5, 4, 4]), 4.3);
  assert.equal(averageScore([5]), 5);
  assert.equal(formatScore(4.3), '4.3');
});
