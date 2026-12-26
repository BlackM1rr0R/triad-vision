import { ErrorState } from '@/components/ui/ErrorState';
import NotFound from './NotFound';

/**
 * A detail page without data: "not found" only when the server said so (404 / 410, or an answer without the item).
 * A lost connection, a blocked request or a server error is no missing page: it shows "could not load, try again".
 * Search engines once saw "Page not found" on real pages because of that (soft 404).
 */
export const isMissing = (error: unknown) => {
  if (!error) return true;
  const status = (error as { response?: { status?: number } }).response?.status;
  return status === 404 || status === 410 || status === 400;
};

export default function MissingPage({ error, onRetry }: { error: unknown; onRetry: () => unknown }) {
  if (isMissing(error)) return <NotFound />;
  return (
    <section className="grid min-h-[70vh] place-items-center bg-canvas px-4 pt-28 pb-16">
      <ErrorState className="w-full max-w-xl" onRetry={() => void onRetry()} />
    </section>
  );
}
