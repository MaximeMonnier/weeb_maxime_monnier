type TitreDOngletProps = { children: string };

// React 19 hisse ce <title> dans le <head> ; une seule chaîne, sinon React refuse.
export default function TitreDOnglet({ children }: TitreDOngletProps) {
  return <title>{`${children} · Weeb`}</title>;
}
