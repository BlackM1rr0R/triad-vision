import { describe, expect, it } from 'vitest';
import type { MessageDetail } from './types';
import { effectiveSender, replyRecipients } from './utils';

const INFO = 'info@triad-vision.de';

const msg = (over: Partial<MessageDetail>): MessageDetail =>
  ({
    id: 'm1',
    from: { name: 'Triad Vision', address: INFO },
    to: [{ name: '', address: INFO }],
    cc: [],
    bcc: [],
    replyTo: null,
    subject: 'Saytdan mesaj — test testov',
    ...over,
  }) as MessageDetail;

describe('mail reply addressing', () => {
  it('the website message (From our own address, Reply-To the visitor) is answered to the visitor', () => {
    const m = msg({ replyTo: 'visitor@mail.az' });
    expect(replyRecipients(m, INFO, false)).toEqual({ to: [{ name: '', address: 'visitor@mail.az' }], cc: [] });
    expect(replyRecipients(m, INFO, true).to.map((a) => a.address)).toEqual(['visitor@mail.az']);
  });

  it('Reply-To wins over From for outside senders too; without Reply-To the From address is used', () => {
    expect(replyRecipients(msg({ from: { name: 'Ali', address: 'ali@x.az' }, replyTo: 'jobs@x.az' }), INFO, false).to).toEqual([{ name: '', address: 'jobs@x.az' }]);
    expect(replyRecipients(msg({ from: { name: 'Ali', address: 'ali@x.az' } }), INFO, false).to).toEqual([{ name: 'Ali', address: 'ali@x.az' }]);
  });

  it('my own message without Reply-To answers its recipients, not me', () => {
    const m = msg({ to: [{ name: 'Hans', address: 'hans@firma.de' }] });
    expect(replyRecipients(m, INFO, false).to).toEqual([{ name: 'Hans', address: 'hans@firma.de' }]);
  });

  it('the list shows the Reply-To person instead of "Mən" for mail sent on their behalf', () => {
    const mine = new Set([INFO]);
    expect(effectiveSender(msg({ replyTo: 'visitor@mail.az' }), mine)).toEqual({ name: 'visitor@mail.az', address: 'visitor@mail.az' });
    expect(effectiveSender(msg({}), mine)?.address).toBe(INFO);
    expect(effectiveSender(msg({ from: { name: 'Ali', address: 'ali@x.az' }, replyTo: 'jobs@x.az' }), mine)?.address).toBe('ali@x.az');
  });
});
