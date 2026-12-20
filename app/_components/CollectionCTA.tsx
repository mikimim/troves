// Rendered on every page via the root layout. Previously lived only on the
// homepage. Kept visually identical so it feels native wherever it appears.
export function CollectionCTA() {
  return (
    <section className="mx-auto max-w-7xl px-6 md:px-10 py-20 md:py-28">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs uppercase tracking-[0.3em] text-[#9A9A9A] mb-6">
            Add your collection
          </p>
          <h3 className="text-4xl leading-[1.1] tracking-tight">
            Have books to&nbsp;add?
          </h3>
        </div>
        <div className="lg:col-span-7 max-w-2xl">
          <p className="text-base leading-[1.65] text-[#222] mb-10">
            Troves is building a bigger archive. If you&apos;re a seller,
            collector, or gallery with architecture, design, or theory books
            you&apos;d like included, get in touch.
          </p>
          <a
            href="mailto:mimimail@gmail.com?subject=Troves%20%E2%80%94%20Collection%20inquiry"
            className="inline-block text-xs uppercase tracking-[0.25em] font-medium border-b border-black pb-1 hover:border-b-2"
          >
            mimimail@gmail.com →
          </a>
        </div>
      </div>
    </section>
  );
}
