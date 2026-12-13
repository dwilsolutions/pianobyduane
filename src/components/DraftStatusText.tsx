import type { DraftStatus } from '@/data/chartService';

/** Live status for a chart draft: memory first, then a web search if needed. */
export function DraftStatusText({ status }: { status: DraftStatus | null }) {
  if (!status) return <>Asking for the chart. This usually takes 15–40 seconds.</>;
  const writing = status.sections.length ? <>Found so far: {status.sections.join(' · ')}</> : status.chars ? <>Writing the chart…</> : null;
  if (status.stage === 'memory') return writing ?? <>Asking for the chart. This usually takes 15–40 seconds.</>;
  return (
    <span className="flex flex-col gap-1">
      <span>Not one the model knows by heart, so it's looking up chord charts online. This can take up to a minute.</span>
      {status.searches.map((q, i) => <span key={i} className="text-muted">Searched: “{q}”</span>)}
      {status.pages > 0 && <span className="text-muted">Reading {status.pages} result{status.pages === 1 ? '' : 's'}…</span>}
      {writing}
    </span>
  );
}
