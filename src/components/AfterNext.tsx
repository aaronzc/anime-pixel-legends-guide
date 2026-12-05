import Link from "next/link";

export function AfterNext({
  links,
  heading,
}: {
  links: readonly { href: string; label: string }[];
  heading: string;
}) {
  return (
    <section className="section-pad fade-up">
      <h2 className="section-title">{heading}</h2>
      <ul className="after-next mt-4 flex flex-wrap gap-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="inline-flex min-h-11 items-center rounded border border-line bg-panel px-4 py-2 text-sm font-semibold text-foam hover:border-cyan/50 hover:text-cyan"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
