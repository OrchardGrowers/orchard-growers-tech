import { Link } from "react-router-dom";
import { FaTimes } from "react-icons/fa";

const logoUrl = `${process.env.PUBLIC_URL || ""}/logo-240.webp`;

export default function PostRegistrationWelcomeNotice({ role, onClose }) {
  const profilePath = `/profile-dashboard?mode=${role}`;
  const isLogisticsPartner = role === "driver";

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center overflow-y-auto bg-gray-950/60 p-2 sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="post-registration-welcome-title"
        className="relative my-auto max-h-[calc(100dvh-1rem)] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:max-h-[calc(100dvh-2.5rem)]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close welcome notice"
          className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm transition hover:bg-gray-100 hover:text-gray-950 focus:outline-none focus:ring-2 focus:ring-green-700 focus:ring-offset-2 sm:right-4 sm:top-4"
        >
          <FaTimes aria-hidden="true" />
        </button>

        <header className="bg-gradient-to-br from-green-50 via-white to-orange-50 px-5 pb-5 pt-8 text-center sm:px-9 sm:pb-7 sm:pt-9">
          <img
            src={logoUrl}
            alt="eFruitMandi"
            width="240"
            height="160"
            className="mx-auto h-14 w-auto object-contain sm:h-16"
          />
          <p className="mx-auto mt-3 inline-flex rounded-full bg-green-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-green-800">
            Platform update · प्लेटफ़ॉर्म सूचना
          </p>
          <h2
            id="post-registration-welcome-title"
            className="mt-3 text-2xl font-black leading-tight text-gray-950 sm:text-3xl"
          >
            Welcome to eFruitMandi!
          </h2>
          <p className="mt-1 text-base font-bold text-green-800 sm:text-lg" lang="hi">
            eFruitMandi में आपका स्वागत है!
          </p>
        </header>

        <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:gap-4 sm:px-7 sm:py-6">
          <section lang="en" className="rounded-xl border border-green-100 bg-green-50/70 p-4 sm:p-5">
            <p className="text-xs font-black uppercase tracking-wider text-green-800">English</p>
            <p className="mt-2 text-sm font-extrabold leading-6 text-green-900 sm:text-base sm:leading-7">
              Welcome to eFruitMandi! Your KYC review may take approximately 24 hours.
            </p>
            <p className="mt-2 text-sm leading-6 text-gray-800 sm:text-base sm:leading-7">
              Public live trading for the general public has not launched yet. We’ll notify you when it becomes available. Until then, explore price discovery, market prices and APMC rates, and complete your profile.
            </p>
            <ul className="mt-3 space-y-2.5 text-sm leading-6 text-gray-700">
              {isLogisticsPartner ? (
                <li><strong className="text-gray-950">Logistics partners:</strong> Complete your service details, coverage area, and contact information.</li>
              ) : (
                <li><strong className="text-gray-950">Growers and buyers:</strong> Add a suitable business logo and banner so other members can recognize your profile.</li>
              )}
            </ul>
          </section>

          <section lang="hi" className="rounded-xl border border-orange-100 bg-orange-50/60 p-4 sm:p-5">
            <p className="text-xs font-black uppercase tracking-wider text-orange-800">हिन्दी</p>
            <p className="mt-2 text-sm font-extrabold leading-6 text-orange-900 sm:text-base sm:leading-7">
              eFruitMandi में आपका स्वागत है! आपकी KYC की जाँच पूरी होने में लगभग 24 घंटे लग सकते हैं।
            </p>
            <p className="mt-2 text-sm leading-6 text-gray-800 sm:text-base sm:leading-7">
              आम जनता के लिए लाइव फल व्यापार अभी शुरू नहीं हुआ है। शुरू होते ही हम आपको सूचना देंगे। तब तक मूल्य खोज, बाज़ार भाव और APMC मंडी दरें देखें और अपनी प्रोफ़ाइल पूरी करें।
            </p>
            <ul className="mt-3 space-y-2.5 text-sm leading-6 text-gray-700">
              {isLogisticsPartner ? (
                <li><strong className="text-gray-950">लॉजिस्टिक्स पार्टनर:</strong> सेवा का विवरण, कवरेज क्षेत्र और संपर्क जानकारी पूरी करें।</li>
              ) : (
                <li><strong className="text-gray-950">उत्पादक और खरीदार:</strong> अन्य सदस्यों को अपनी प्रोफ़ाइल पहचानने में मदद के लिए उपयुक्त व्यवसाय लोगो और बैनर जोड़ें।</li>
              )}
            </ul>
          </section>
        </div>

        <footer className="flex flex-col gap-2 border-t border-gray-100 px-4 py-4 sm:flex-row sm:flex-wrap sm:justify-center sm:px-7">
          <Link
            to="/search"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#15883f] px-5 py-2.5 text-center text-sm font-extrabold text-white transition hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-700 focus:ring-offset-2"
          >
            Explore price discovery · मूल्य खोज देखें
          </Link>
          <Link
            to="/mandi-rates"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-green-700 bg-white px-5 py-2.5 text-center text-sm font-extrabold text-green-800 transition hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-green-700 focus:ring-offset-2"
          >
            Explore APMC Rates · APMC मंडी दरें देखें
          </Link>
          <Link
            to={profilePath}
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-green-700 bg-white px-5 py-2.5 text-center text-sm font-extrabold text-green-800 transition hover:bg-green-50 focus:outline-none focus:ring-2 focus:ring-green-700 focus:ring-offset-2"
          >
            Complete your profile · अपनी प्रोफ़ाइल पूरी करें
          </Link>
        </footer>
      </section>
    </div>
  );
}
