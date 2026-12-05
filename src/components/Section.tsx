import type { ReactNode } from "react";

export function Section({
  id,
  title,
  children,
}: {
  id?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="section-pad fade-up">
      <h2 className="section-title">{title}</h2>
      <div className="mt-4 space-y-4 text-base leading-relaxed text-ink">
        {children}
      </div>
    </section>
  );
}
