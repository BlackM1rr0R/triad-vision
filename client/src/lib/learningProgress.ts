import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getImpersonation } from '@/lib/api';

/**
 * Self-study progress of a client, saved on the server (GET/PUT/DELETE /api/learning-progress/:area[/:itemId]):
 * interview simulator, German course, "Almaniyada həyat kitabçası". Voice recordings and typed answers never leave the
 * browser — only "done" marks and quiz scores are stored. While staff view the cabinet as the client nothing is written.
 */
export type LearningArea = 'interview' | 'german' | 'lifeguide';
export interface LearningItem {
  itemId: string;
  completedAt: string | null;
  score: number | null;
  max: number | null;
  updatedAt: string;
}

export const learningKey = (area: LearningArea) => ['learning-progress', area] as const;

export const useLearningProgress = (area: LearningArea, { enabled = true }: { enabled?: boolean } = {}) => {
  const qc = useQueryClient();
  const readOnly = getImpersonation() !== null;
  const q = useQuery({
    queryKey: learningKey(area),
    queryFn: async () => (await api.get<{ items: LearningItem[] }>(`/learning-progress/${area}`)).data.items,
    enabled,
    staleTime: 60_000,
  });
  const items = useMemo(() => new Map((q.data ?? []).map((i) => [i.itemId, i])), [q.data]);
  const set = (fn: (list: LearningItem[]) => LearningItem[]) => qc.setQueryData<LearningItem[]>(learningKey(area), (old) => fn(old ?? []));

  const done = useMutation({
    mutationFn: async ({ itemId, score, max }: { itemId: string; score?: number; max?: number }) =>
      (await api.put<{ item: LearningItem }>(`/learning-progress/${area}/${encodeURIComponent(itemId)}`, score !== undefined && max !== undefined ? { score, max } : {})).data.item,
    onSuccess: (item) => set((list) => [item, ...list.filter((i) => i.itemId !== item.itemId)]),
  });
  const remove = useMutation({
    mutationFn: async (itemId: string) => {
      await api.delete(`/learning-progress/${area}/${encodeURIComponent(itemId)}`);
      return itemId;
    },
    onSuccess: (itemId) => set((list) => list.filter((i) => i.itemId !== itemId)),
  });
  const { mutateAsync: doneAsync } = done;
  const { mutateAsync: removeAsync } = remove;

  const complete = useCallback(
    async (itemId: string, result: { score?: number; max?: number } = {}) => {
      if (readOnly) return null;
      return doneAsync({ itemId, ...result });
    },
    [readOnly, doneAsync],
  );
  const undo = useCallback(
    async (itemId: string) => {
      if (readOnly) return;
      await removeAsync(itemId);
    },
    [readOnly, removeAsync],
  );
  return { items, isLoading: q.isLoading, complete, undo, readOnly, busy: done.isPending || remove.isPending };
};
