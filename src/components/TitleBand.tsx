export function TitleBand({
  kicker,
  h1,
  lead,
}: {
  kicker?: string;
  h1: string;
  lead: string;
}) {
  return (
    <header className="section-pad fade-up">
      {kicker ? (
        <p className="title-kicker">{kicker}</p>
      ) : null}
      <h1 className="font-display text-4xl font-extrabold leading-none tracking-tight text-foam md:text-5xl">
        {h1}
      </h1>
      <p className="mt-4 max-w-2xl text-base text-ink-muted">{lead}</p>
    </header>
  );
}
