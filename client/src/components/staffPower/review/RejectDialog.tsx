import { useTranslation } from 'react-i18next';
import { fileUrl } from '@/lib/api';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { MarkEditor } from '@/components/review/MarkEditor'; // marks on the rejected scan (shown to the client)
import type { ReviewMark } from '@/components/review/marks';
import { REJECT_REASONS, RejectFields, useRejectDraft, type RejectReason } from './RejectFields';

export { suggestedReasons } from './RejectFields';

/**
 * Rejection dialog of the phone review (the desktop review has the same fields in its side panel): ready-made reasons
 * (number keys 1–9), the editable note in the client's language and, optionally, marks on the scan (MarkEditor).
 */
export const RejectDialog = ({
  open,
  doc,
  locale,
  suggested,
  onClose,
  onConfirm,
}: {
  open: boolean;
  doc: { id: string; mimeType: string } | null;
  /** The client's language: the note is written in it. */
  locale: string;
  suggested: RejectReason[];
  onClose: () => void;
  onConfirm: (note: string, marks: ReviewMark[]) => void;
}) => {
  const { t } = useTranslation();
  const draft = useRejectDraft(doc?.id, open, locale, suggested);
  const { marks, setMarks, marking, setMarking, note } = draft;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('sp.review.rejectTitle')}
      description={t('sp.review.rejectHint')}
      size={marking ? 'xl' : 'md'}
      zIndex={95}
      as="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (note) onConfirm(note, draft.cleanMarks());
      }}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('admin.common.cancel')}
          </Button>
          <Button type="submit" variant="danger" disabled={!note}>
            {t('sp.review.reject')}
          </Button>
        </>
      }
    >
      <div
        className="space-y-3"
        onKeyDown={(e) => {
          // 1–9 toggle a reason (not while typing).
          const tag = (e.target as HTMLElement).tagName;
          if (tag === 'TEXTAREA' || tag === 'INPUT') return;
          const n = Number(e.key);
          if (n >= 1 && n <= REJECT_REASONS.length) {
            e.preventDefault();
            draft.toggle(REJECT_REASONS[n - 1]);
          }
        }}
      >
        <RejectFields draft={draft} />
        {doc && (
          <div>
            <button type="button" className="text-xs font-semibold text-link hover:underline" onClick={() => setMarking((v) => !v)}>
              {marking ? t('sp.review.hideMarks') : t('sp.review.addMarks')}
              {marks.length > 0 && ` (${marks.length})`}
            </button>
            {marking && <MarkEditor src={fileUrl(doc.id)} mimeType={doc.mimeType} value={marks} onChange={setMarks} className="mt-2" />}
          </div>
        )}
      </div>
    </Modal>
  );
};
