import { Link } from "react-router-dom";
import { useCurveTransition } from "../components/Common/CurveTransition";

const VirtualTryOnPage = () => {
  const navigateWithCurve = useCurveTransition();

  return (
    <main className="min-h-[70vh] flex flex-col items-center justify-center text-center px-6 py-24">
      <span className="rounded-full bg-[#E11B22] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white mb-6">
        Coming Soon
      </span>
      <h1 className="text-3xl md:text-5xl font-bold text-[#111111] mb-4">
        Virtual Try-On
      </h1>
      <p className="max-w-md text-sm md:text-base text-gray-500 mb-8">
        See how our pieces look on you before you buy. We're putting the
        finishing touches on this experience — check back soon.
      </p>
      <Link
        to="/collections/all"
        className="rounded-full bg-[#111111] px-6 py-3 text-xs font-bold uppercase tracking-wide text-white hover:bg-[#E11B22] transition-colors duration-300"
        onClick={(event) => {
          event.preventDefault();
          navigateWithCurve("/collections/all");
        }}
      >
        Browse Collection
      </Link>
    </main>
  );
};

export default VirtualTryOnPage;
