export type FaqItem = { question: string; answer: string };

export function FaqBlock({
  items,
  heading,
}: {
  items: readonly FaqItem[];
  heading: string;
}) {
  return (
    <section className="section-pad fade-up">
      <h2 className="section-title">{heading}</h2>
      <dl className="mt-4 space-y-5">
        {items.map((item) => (
          <div key={item.question}>
            <dt className="font-display text-lg font-bold text-foam">
              {item.question}
            </dt>
            <dd className="mt-2 text-base leading-relaxed text-ink-muted">
              {item.answer}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
