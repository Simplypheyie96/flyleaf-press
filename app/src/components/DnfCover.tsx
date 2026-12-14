/* A cover in the app's own lists; a book you didn't finish carries the same
   red stamp it carries on every printed card. */
export function DnfCover({ src, dnf, className, lazy }: { src?: string; dnf?: boolean; className?: string; lazy?: boolean }) {
  const art = src
    ? <img className={className} src={src} alt="" loading={lazy ? 'lazy' : undefined} decoding="async" />
    : <span className="lib-cover-miss">No cover</span>
  if (!dnf) return art
  return <span className="app-dnf">{art}<span className="app-dnf-stamp" aria-label="Didn't finish">DNF</span></span>
}
