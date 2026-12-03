import type { ReactNode } from "react";

type PageDeMessageProps = {
  code?: string;
  titre: string;
  message: string;
  actions: ReactNode;
  aide?: ReactNode;
};

export default function PageDeMessage({
  code,
  titre,
  message,
  actions,
  aide,
}: PageDeMessageProps) {
  // Une page a un seul <h1> : le code s'il y en a un, sinon le titre.
  const Titre = code ? "h2" : "h1";

  return (
    <div className="container-custom min-h-screen flex items-center justify-center">
      <div className="text-center max-w-2xl mx-auto px-4">
        <div className="mb-8">
          {code && (
            <h1 className="text-9xl font-bold text-accent mb-4">{code}</h1>
          )}
          <Titre className="text-3xl md:text-4xl font-bold text-ink mb-4">
            {titre}
          </Titre>
          <p className="text-lg text-ink-soft mb-8">{message}</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {actions}
        </div>

        {aide}
      </div>
    </div>
  );
}
