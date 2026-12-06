const DAY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 本地日期（Asia/Shanghai）YYYY-MM-DD。绝不用 toISOString，避免 UTC 跨日拆成两天。 */
export function localDateISO(date: Date = new Date()): string {
  return DAY_FORMATTER.format(date);
}

const TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** 列表里展示的短时间：12月1日 23:30（自己拼，不依赖某个 ICU 版本的分隔符） */
export function shortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = TIME_FORMATTER.formatToParts(d);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  const hour = get('hour').padStart(2, '0');
  const minute = get('minute').padStart(2, '0');
  const month = String(Number(get('month')));
  const day = String(Number(get('day')));
  return `${month}月${day}日 ${hour}:${minute}`;
}

/** 相对时间：刚刚 / 5 分钟前 / 3 小时前 / 2 天前 / 具体日期 */
export function relativeTime(iso: string, now: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diff = now.getTime() - t;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return shortTime(iso);
}
