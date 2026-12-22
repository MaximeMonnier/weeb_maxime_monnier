import LogoBanner from "./LogoBanner";
import SectionTitle from "../../ui/Title/SectionTitle";
const BrandBanner = () => {
  return (
    <div className="flex flex-col items-center my-30">
      <div className="pb-6">
        <SectionTitle line1="Ils nous font confiance" size="lg" />
      </div>
      <LogoBanner />
    </div>
  );
};

export default BrandBanner;
