/** The song's YouTube video, embedded without tracking cookies. */
export function VideoEmbed({ id, title }: { id: string; title: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        <iframe
          className="absolute inset-0 h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`}
          title={`${title} on YouTube`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      </div>
      <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noreferrer" className="self-end text-[13px] text-muted">Open on YouTube</a>
    </div>
  );
}
