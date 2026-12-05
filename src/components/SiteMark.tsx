export function SiteMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/mark.svg"
      alt=""
      width={36}
      height={36}
      className={className}
      aria-hidden="true"
    />
  );
}
