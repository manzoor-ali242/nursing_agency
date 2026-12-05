export function Brand({ href = "/" }: { href?: string }) {
  return <a className="brand" href={href} aria-label="Health Care Station home">
    {/* The supplied brand mark is kept as a local image. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/hcs-logo.webp" width="46" height="46" alt="" />
    <span><strong>Health Care <em>Station</em></strong><small>OUR FOCUS IS YOU</small></span>
  </a>;
}
