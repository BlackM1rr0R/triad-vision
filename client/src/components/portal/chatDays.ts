/** Local calendar day of a moment. */
export const localDay = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

export type DayWhen = 'today' | 'yesterday' | 'date';

export const dayWhen = (d: Date, now = new Date()): DayWhen => {
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return localDay(d) === localDay(now) ? 'today' : localDay(d) === localDay(y) ? 'yesterday' : 'date';
};

/** Pure: what stands above each message — the day separator (first message of a day) and the sender (change of side or day). */
export const chatRows = <T extends { id: string; createdAt: string }>(messages: T[], isMine: (m: T) => boolean, now = new Date()) =>
  messages.map((m, i) => {
    const at = new Date(m.createdAt);
    const prev = messages[i - 1];
    const newDay = !prev || localDay(new Date(prev.createdAt)) !== localDay(at);
    const mine = isMine(m);
    return { m, at, mine, day: newDay ? dayWhen(at, now) : null, sender: newDay || isMine(prev!) !== mine };
  });
