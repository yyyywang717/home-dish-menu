/** 平均分保留一位小数；无人评分返回 null，由 UI 显示「暂无评分」而不是 0.0。 */
export function averageScore(scores: readonly number[]): number | null {
  if (scores.length === 0) return null;
  const sum = scores.reduce((acc, score) => acc + score, 0);
  return Math.round((sum / scores.length) * 10) / 10;
}

export function formatScore(avg: number | null): string {
  return avg === null ? '暂无评分' : avg.toFixed(1);
}
