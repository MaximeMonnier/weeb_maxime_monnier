import SectionTitle from "../../ui/Title/SectionTitle";
import TextCtaLink from "../../ui/Title/TextCtaLink";

type FeatureBlockProps = {
  eyebrow: string;
  titleLine1: React.ReactNode;
  titleLine2?: React.ReactNode;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  imageSrc: string;
  imageAlt: string;
  reverse?: boolean;
};

export default function FeatureBlock({
  eyebrow,
  titleLine1,
  titleLine2,
  description,
  ctaLabel,
  ctaHref,
  imageSrc,
  imageAlt,
  reverse = false,
}: FeatureBlockProps) {
  return (
    <section className="py-12 md:py-16">
      <div className="container-custom">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div className={reverse ? "md:order-2" : undefined}>
            <p className="text-[12px] font-semibold tracking-[0.14em] uppercase">
              {eyebrow}
            </p>

            <div className="mt-3">
              <SectionTitle
                size="lg"
                align="left"
                line1={titleLine1}
                line2={titleLine2}
              />
            </div>

            <p className="mt-4 max-w-prose text-ink-soft text-sm sm:text-base leading-relaxed">
              {description}
            </p>

            <div className="mt-6">
              <TextCtaLink href={ctaHref}>{ctaLabel}</TextCtaLink>
            </div>
          </div>

          <div className={reverse ? "md:order-1" : undefined}>
            <img
              src={imageSrc}
              alt={imageAlt}
              loading="lazy"
              className="w-full rounded-lg h-100 object-cover"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
