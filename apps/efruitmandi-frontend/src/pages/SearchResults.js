import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FaChartLine, FaEye, FaFileAlt, FaSearch, FaSeedling, FaUserCircle } from "react-icons/fa";
import API, { FILE_BASE_URL } from "../services/api";
import SEO from "../components/SEO";
import GrowerVerificationBadge from "../components/GrowerVerificationBadge";
import SafeProfileImage from "../components/SafeProfileImage";
import { staticPages } from "../data/staticPages";
import { fruitSeoPages } from "../data/fruitSeoPages";
import {
  getSearchContext,
  rankSearchResults,
} from "../../../../packages/shared-config/fruitSearch.mjs";

const SITE_URL = "https://www.efruitmandi.live";
const fruitLandingPath = (slug) => slug === "apple" ? "/fruit-growers/apple" : slug === "avocado" ? "/fruits/avocado" : `/fruit-lots/${slug}`;

const blogCards = [
  {
    title: "Apple Fruit Buyers",
    url: "/blog/fruit-buyers/apple",
    description: "Find apple buyers, traders, commission agents, wholesalers and direct fruit market connections.",
  },
  {
    title: "Apple Growers Guide",
    url: "/blog/fruit-growers/apple",
    description: "Guide for apple growers to list fruit lots, connect with buyers and improve market reach.",
  },
  {
    title: "Apple Marketplace and Public Lots",
    url: "/fruit-growers/apple",
    description: "Explore public Apple lots, associated grower and buyer profiles, and Apple guides on eFruitMandi.",
  },
  {
    title: "Apple Market Price & Trends",
    url: "/blog/market-price/apple",
    description: "Apple market price, mandi bhav, rate discovery, buyer offers and fruit trade trends.",
  },
  {
    title: "Fruit Transport & Logistics",
    url: "/fruit-transport",
    description: "Fruit transport, logistics, dispatch planning, delivery support and road movement information.",
  },
];
const priorityContentCards = [
  {
    type: "Marketplace",
    title: "Live Fruit Lots",
    url: "/auctions",
    description: "View live fruit lots, available fruit listings, grower lots and marketplace fruit supply.",
    keywords: [
      "live fruit lots",
      "fruit lots",
      "fruit lot",
      "available lots",
      "available fruit lots",
      "live lots",
      "marketplace lots",
      "grower lots",
      "fresh fruit lots",
      "fruit listings",
    ],
  },
  {
    type: "Marketplace",
    title: "No Upcoming Fruit Lots Available",
    url: "/auctions",
    description: "No upcoming fruit lots are available right now. You can still check live fruit lots, buyer offers, grower listings and related marketplace information below.",
    keywords: [
      "upcoming lots",
      "upcoming fruit lots",
      "new lots",
      "coming lots",
      "future lots",
      "next fruit lots",
    ],
  },
  {
    type: "Marketplace",
    title: "Fruit Lots for Offers",
    url: "/auctions",
    description: "Check fruit lots open for buyer offers, rate discovery and deal negotiation.",
    keywords: [
      "fruit lots for auctions",
      "fruit auctions",
      "upcoming auctions",
      "auction lots",
      "live auctions",
      "offer lots",
      "offering lots",
      "buyer offer",
      "rate discovery",
    ],
  },
  {
    type: "Profiles",
    title: "Marketplace Profiles",
    url: "/search",
    description: "Search grower, buyer and driver profiles on eFruitMandi.",
    keywords: [
      "profile",
      "profiles",
      "grower profile",
      "buyer profile",
      "driver profile",
      "seller profile",
      "farmer profile",
      "transporter profile",
    ],
  },
];

export default function SearchResults() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const query = searchParams.get("q") || "";
  const cleanQuery = useMemo(
    () => query.trim().replace(/\s+/g, " ").slice(0, 120),
    [query]
  );
  const searchContext = useMemo(() => getSearchContext(cleanQuery), [cleanQuery]);
  const [profiles, setProfiles] = useState([]);
  const [lots, setLots] = useState([]);
  const [mandiRates, setMandiRates] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadSearch = async () => {
      if (!cleanQuery) {
        setProfiles([]);
        setLots([]);
        setMandiRates([]);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const res = await API.get(`/search?q=${encodeURIComponent(cleanQuery)}`);
        setProfiles(Array.isArray(res.data?.profiles) ? res.data.profiles : []);
        setLots(Array.isArray(res.data?.lots) ? res.data.lots : []);
        setMandiRates(Array.isArray(res.data?.mandiRates) ? res.data.mandiRates : []);
      } catch (err) {
        console.error(err);
        setProfiles([]);
        setLots([]);
        setMandiRates([]);
      } finally {
        setLoading(false);
      }
    };

    loadSearch();
  }, [cleanQuery]);

  const words = useMemo(
    () =>
      cleanQuery
        .toLowerCase()
        .split(/\s+/)
        .map((word) => word.trim())
        .filter(Boolean),
    [cleanQuery]
  );

  const contentResults = useMemo(() => {
    if (!words.length) return [];

    const staticItems = Object.values(staticPages || {}).map((page) => ({
      type: "Page",
      title: page.title,
      description: page.description || page.intro,
      url: page.route,
      content: flattenText(page),
    }));

    const fruitItems = [];
    Object.entries(fruitSeoPages || {}).forEach(([type, fruits]) => {
      Object.entries(fruits || {}).forEach(([fruitSlug, page]) => {
        const url =
          type === "buyers"
            ? `/blog/fruit-buyers/${fruitSlug}`
            : type === "growers"
              ? `/blog/fruit-growers/${fruitSlug}`
              : type === "marketPrice"
                ? `/blog/market-price/${fruitSlug}`
                : "/fruit-transport";

        fruitItems.push({
          type: "SEO Resource",
          title: page.h1 || page.title,
          description: page.description || page.intro,
          url,
          content: flattenText(page),
        });
      });
    });

    const blogItems = blogCards.map((card) => ({
      type: "Blog Resource",
      title: card.title,
      description: card.description,
      url: card.url,
      content: flattenText(card),
    }));

    const priorityItems = priorityContentCards
      .filter((card) => {
        const q = cleanQuery.toLowerCase();
        return card.keywords.some((keyword) => q.includes(keyword));
      })
      .map((card) => ({
        type: card.type,
        title: card.title,
        description: card.description,
        url: card.url === "/search" ? `/search?q=${encodeURIComponent(cleanQuery)}` : card.url,
        content: flattenText(card),
        priority: true,
      }));

    const mediaItems = [
      {
        type: "Media",
        title: "Media Center",
        description: "Official Media Center of eFruitMandi with company information, media resources, blogs, fruit market insights, press notes and platform updates.",
        url: "/media",
        content: "media center blogs fruit market technology eFruitMandi updates company information media resources fruit market insights press notes platform updates growers buyers traders commission agents logistics partners orchard growers private limited digital fruit marketplace",
      },
      {
        type: "Press Release",
        title: "Press Release",
        description: "Official press release of eFruitMandi by Orchard Growers Private Limited, India's digital fruit marketplace for growers, buyers, traders and logistics partners.",
        url: "/press-release",
        content: "press release official eFruitMandi orchard growers private limited digital fruit marketplace India fruit growers buyers traders logistics partners transparent accessible organized fruit economy agri tech startup",
      },
      {
        type: "News",
        title: "News & Updates",
        description: "Latest eFruitMandi news, platform updates, fruit trade updates, grower guidance and buyer-focused announcements.",
        url: "/news-updates",
        content: "news updates latest eFruitMandi orchard growers platform improvements fruit trade updates grower guidance buyer announcements digital fruit marketplace fruit market news India",
      },
      {
        type: "Blog",
        title: "Blog",
        description: "eFruitMandi blog hub for horticulture, fruit buyers, growers, apple market price, transport, mandi trends and fruit trading knowledge.",
        url: "/blog",
        content: "blog horticulture fruit buyers growers apple market price trends transport logistics mandi trends fruit trading knowledge orchard management grading packing marketing procurement opportunities",
      },
    ];

    const normalItems = [...blogItems, ...mediaItems, ...fruitItems, ...staticItems].filter((item) => {
      const haystack = flattenText(item).toLowerCase();
      return words.every((word) => haystack.includes(word));
    });

    return rankSearchResults([...priorityItems, ...normalItems], searchContext)
      .filter((item) => item.relevanceScore > 0);
  }, [cleanQuery, searchContext, words]);

  const directMandiRate = useMemo(
    () => mandiRates.find((rate) => rate.isDirectResult) || null,
    [mandiRates]
  );
  const featuredResult = useMemo(() => {
    if (!searchContext.fruit) return null;
    if (searchContext.intent === "mandi_price") {
      return directMandiRate || {
        _id: `mandi-page-${searchContext.fruit.slug}`,
        title: `${searchContext.fruit.name} Mandi Price Today`,
        subtitle: "No live rate available",
        price: "No live rate available",
        date: null,
        url: `/mandi-rates/${searchContext.fruit.slug}`,
        resultType: "mandi_rate",
      };
    }
    if (searchContext.intent === "general") {
      return {
        _id: `fruit-${searchContext.fruit.slug}`,
        title: searchContext.fruit.name,
        subtitle: `Explore ${searchContext.fruit.name} fruit lots, live mandi rates, growers and buyers.`,
        url: fruitLandingPath(searchContext.fruit.slug),
        resultType: "fruit",
      };
    }
    return null;
  }, [directMandiRate, searchContext]);
  const remainingMandiRates = useMemo(
    () =>
      mandiRates.filter(
        (rate) =>
          !(searchContext.intent === "mandi_price" && rate === directMandiRate)
      ),
    [directMandiRate, mandiRates, searchContext.intent]
  );

  const totalResults =
    profiles.length +
    lots.length +
    mandiRates.length +
    contentResults.length +
    (featuredResult && !directMandiRate ? 1 : 0);
  const seoTitle = cleanQuery
    ? `${cleanQuery} Search Results | Fruit Lots, Growers & Buyers | eFruitMandi`
    : "Search eFruitMandi | Fruit Lots, Growers, Buyers & Mandi Rates";
  const seoDescription = cleanQuery
    ? `Search eFruitMandi for ${cleanQuery}. Discover matching fruit lots, growers, buyers, mandi rates, guides and public marketplace pages.`
    : "Search eFruitMandi for public fruit lots, growers, buyers, mandi rates, guides and marketplace information.";
  const canonicalPath = cleanQuery ? `/search?q=${encodeURIComponent(cleanQuery)}` : "/search";
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;
  const schemaItems = useMemo(() => {
    const candidates = [
      ...profiles.map((profile) => ({
        type: "Organization",
        name: profile.title || profile.name || "Marketplace Profile",
        url: getPublicProfileUrl(profile),
        description: profile.location || (profile.profileTypes || []).join(", ") || "Public eFruitMandi marketplace profile.",
      })),
      ...lots.map((product) => ({
        type: "Product",
        name: product.title || product.fruitName || "Fruit Lot",
        url: product._id ? `${SITE_URL}/lots/${product._id}` : "",
        description: [product.fruitName, product.location, product.quantity ? `${product.quantity} box lot` : ""].filter(Boolean).join(" — "),
      })),
      ...mandiRates.map((rate) => ({
        type: "WebPage",
        name: rate.title || `${rate.commodity || cleanQuery} Mandi Rates`,
        url: toAbsolutePublicUrl(`/mandi-rates/${slugify(rate.commodity || cleanQuery)}`),
        description: rate.subtitle || rate.price || "Public mandi-rate information on eFruitMandi.",
      })),
      ...contentResults.map((item) => ({
        type: "WebPage",
        name: item.title,
        url: toAbsolutePublicUrl(item.url),
        description: item.description,
      })),
    ];
    const seen = new Set();
    return candidates
      .filter((item) => item.name && item.url)
      .filter((item) => {
        const key = `${item.type}|${item.url}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [cleanQuery, contentResults, lots, mandiRates, profiles]);
  const itemListId = `${canonicalUrl}#results`;
  const itemListSchema = schemaItems.length
    ? {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "@id": itemListId,
        ...(!loading ? { numberOfItems: schemaItems.length } : {}),
        itemListElement: schemaItems.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": item.type,
            name: item.name,
            url: item.url,
            ...(item.description ? { description: item.description } : {}),
          },
        })),
      }
    : null;
  const searchResultsPageSchema = {
    "@context": "https://schema.org",
    "@type": "SearchResultsPage",
    "@id": `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: seoTitle,
    description: seoDescription,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
    ...(cleanQuery ? { keywords: cleanQuery } : {}),
    ...(itemListSchema ? { mainEntity: { "@id": itemListId } } : {}),
  };

  return (
    <>
    <SEO
      title={seoTitle}
      description={seoDescription}
      canonical={null}
      robots="noindex,follow"
      schema={[searchResultsPageSchema, itemListSchema]}
      schemaId="efruitmandi-search-schema"
    />
    <div className="w-full max-w-full overflow-x-hidden px-4 pb-20 md:px-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-black">Search Results</h2>
          <p className="break-words text-[10px] font-bold text-gray-500">
            {query ? `For "${query}"` : "Search profiles, fruit lots, pages, guides, blogs and mandi information"}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-green-100 px-3 py-1 text-[10px] font-extrabold text-green-800">
          {totalResults} found
        </span>
      </div>

      {loading && <SearchResultsSkeleton />}

      {!loading && featuredResult && (
        <section className="mb-5" aria-labelledby="featured-search-result">
          <h3 id="featured-search-result" className="mb-2 text-xs font-extrabold text-black">
            {featuredResult.resultType === "mandi_rate"
              ? `Mandi rates for ${searchContext.fruit.name}`
              : `${searchContext.fruit.name} discovery`}
          </h3>
          <article className="rounded-md border border-green-200 bg-white p-3 shadow-sm">
            <div className="mb-1 flex items-center gap-2 text-[10px] font-extrabold uppercase text-green-700">
              {featuredResult.resultType === "mandi_rate" ? <FaChartLine /> : <FaSeedling />}
              {featuredResult.resultType === "mandi_rate" ? "Live Mandi Rate" : "Fruit"}
            </div>
            <h3 className="text-sm font-extrabold text-black">{featuredResult.title}</h3>
            <p className="mt-1 text-[11px] font-semibold text-gray-600">
              {featuredResult.subtitle}
            </p>
            {featuredResult.resultType === "mandi_rate" && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-extrabold">
                <span className="rounded bg-green-50 px-2 py-1 text-green-800">
                  {featuredResult.price || "No live rate available"}
                </span>
                <span className="rounded bg-gray-100 px-2 py-1 text-gray-700">
                  {formatDate(featuredResult.date)}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => navigate(featuredResult.url)}
              className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-full bg-green-700 px-3 py-2 text-xs font-bold text-white sm:min-h-0 sm:w-auto sm:py-1 sm:text-[9px]"
            >
              <FaEye />
              {featuredResult.resultType === "mandi_rate" ? "View Rates" : "Explore Fruit"}
            </button>
          </article>
        </section>
      )}

      {!loading && profiles.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-2 text-xs font-extrabold text-black">Profiles</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {profiles.map((profile) => (
              <article
                key={profile._id}
                className="rounded-md border border-green-100 bg-white p-3 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  {["grower", "buyer"].includes(String(profile.type || "").toLowerCase()) ? (
                    <SafeProfileImage
                      src={profile.image}
                      role={profile.type}
                      businessName={profile.title || profile.name || "Marketplace Profile"}
                      className="h-20 w-20 shrink-0 ring-1 ring-green-100 sm:h-24 sm:w-24"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-green-100 text-xl text-green-700">
                      {profile.image ? (
                      <img
                        src={resolveImageUrl(profile.image)}
                        alt={profile.title || "Profile"}
                        width="48"
                        height="48"
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                      ) : (
                        <FaUserCircle />
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase text-green-700">
                      {profile.type || "Profile"}
                    </p>
                    <h3 className="line-clamp-1 text-sm font-extrabold text-black">
                      {profile.title || profile.name || "Marketplace Profile"}
                    </h3>
                    <p className="truncate text-[11px] font-semibold text-gray-600">
                      {profile.location || (profile.profileTypes || []).join(", ") || "eFruitMandi Profile"}
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {String(profile.type || "").toLowerCase() === "grower" && (
                        <GrowerVerificationBadge level={profile.growerVerificationLevel} size="compact" />
                      )}
                      {String(profile.type || "").toLowerCase() !== "grower" && profile.isKycVerified && <Badge text="KYC" />}
                      {String(profile.type || "").toLowerCase() !== "grower" && profile.isOgVerified && <Badge text="OG Verified" />}
                      {String(profile.type || "").toLowerCase() !== "grower" && profile.isTrustedBadge && <Badge text="Trusted" />}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {!loading && lots.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-2 text-xs font-extrabold text-black">Fruit Lots</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {lots.map((product) => (
              <article
                key={product._id}
                className="rounded-md border border-gray-200 bg-white p-3 sm:p-2"
              >
                <div className="mb-2 aspect-[4/3] w-full overflow-hidden rounded-md bg-green-100">
                  {getImageUrl(product) ? (
                    <img
                      src={getImageUrl(product)}
                      alt={product.title || "Fruit Lot"}
                      width="400"
                      height="300"
                      className="h-full w-full object-contain object-center"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-2xl text-green-700">
                      <FaSeedling />
                    </div>
                  )}
                </div>

                <h3 className="line-clamp-1 text-xs font-extrabold text-black">
                  {product.title || product.fruitName || "Fruit Lot"}
                </h3>

                <p className="truncate text-[10px] font-bold text-gray-600">
                  {product.location || "Fruit Mandi"}
                </p>
                <p className="text-[10px] font-bold text-black">
                  {product.quantity || 0} Box Lot
                </p>

                <button
                  type="button"
                  onClick={() => navigate(`/lots/${product._id}`)}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-full bg-gray-200 px-3 py-2 text-xs font-bold text-gray-700 sm:mt-2 sm:min-h-0 sm:w-auto sm:py-1 sm:text-[9px]"
                >
                  <FaEye />
                  View Listing
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {!loading && remainingMandiRates.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-2 text-xs font-extrabold text-black">Mandi Rates</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {remainingMandiRates.map((rate) => (
              <article
                key={rate._id}
                className="rounded-md border border-green-100 bg-white p-3 shadow-sm"
              >
                <div className="mb-1 flex items-center gap-2 text-[10px] font-extrabold uppercase text-green-700">
                  <FaChartLine />
                  {rate.isDirectResult && rate.price === "No live rate available"
                    ? "Mandi Rate"
                    : "Live Mandi Rate"}
                </div>
                <h3 className="line-clamp-2 text-sm font-extrabold text-black">
                  {rate.title}
                </h3>
                <p className="mt-1 text-[11px] font-semibold text-gray-600">
                  {rate.subtitle || "India"}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] font-extrabold">
                  <span className="rounded bg-green-50 px-2 py-1 text-green-800">
                    {rate.price}
                  </span>
                  <span className="rounded bg-gray-100 px-2 py-1 text-gray-700">
                    {formatDate(rate.date)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(rate.url || `/mandi-rates/${slugify(rate.commodity || query)}`)}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-full bg-green-700 px-3 py-2 text-xs font-bold text-white sm:mt-2 sm:min-h-0 sm:w-auto sm:py-1 sm:text-[9px]"
                >
                  <FaEye />
                  View Rates
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {contentResults.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-2 text-xs font-extrabold text-black">Website Content</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {contentResults.map((item) => (
              <article
                key={`${item.type}-${item.url}`}
                className="rounded-md border border-green-100 bg-white p-3 shadow-sm"
              >
                <div className="mb-1 flex items-center gap-2 text-[10px] font-extrabold text-green-700">
                  <FaFileAlt />
                  {item.type}
                </div>
                <h3 className="line-clamp-2 text-sm font-extrabold text-black">
                  {item.title}
                </h3>
                <p className="mt-1 line-clamp-3 text-[11px] font-semibold text-gray-600">
                  {item.description}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(item.url)}
                  className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-1 rounded-full bg-green-700 px-3 py-2 text-xs font-bold text-white sm:mt-2 sm:min-h-0 sm:w-auto sm:py-1 sm:text-[9px]"
                >
                  <FaEye />
                  Open Page
                </button>
              </article>
            ))}
          </div>
        </div>
      )}

      {!loading && !totalResults && <EmptySearch query={query} />}
    </div>
    </>
  );
}

function Badge({ text }) {
  return (
    <span className="rounded-full bg-green-100 px-2 py-0.5 text-[8px] font-extrabold text-green-800">
      {text}
    </span>
  );
}

function SearchResultsSkeleton() {
  return (
    <section className="mb-5" aria-hidden="true">
      <div className="mb-2 h-3 w-20 rounded bg-gray-200" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {[0, 1].map((item) => (
          <div
            key={item}
            className="animate-pulse rounded-md border border-green-100 bg-white p-3 shadow-sm motion-reduce:animate-none"
          >
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 shrink-0 rounded-full bg-green-100" />
              <div className="min-w-0 flex-1">
                <div className="h-2.5 w-16 rounded bg-green-100" />
                <div className="mt-2 h-4 w-3/4 rounded bg-gray-200" />
                <div className="mt-2 h-3 w-1/2 rounded bg-gray-100" />
                <div className="mt-3 h-4 w-20 rounded-full bg-green-50" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function flattenText(value) {
  if (!value) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join(" ");
  if (typeof value === "object") return Object.values(value).map(flattenText).join(" ");
  return "";
}

function slugify(value = "") {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toAbsolutePublicUrl(value = "") {
  const path = String(value || "").trim();
  if (!path) return "";
  try {
    const url = new URL(path, SITE_URL);
    return url.origin === SITE_URL ? url.toString() : "";
  } catch {
    return "";
  }
}

function getPublicProfileUrl(profile = {}) {
  const directUrl = toAbsolutePublicUrl(profile.url || profile.path || profile.profileUrl);
  if (directUrl) return directUrl;

  const slug = String(profile.slug || "").trim().toLowerCase();
  const role = String(profile.role || profile.businessType || profile.type || "").trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return "";
  if (role.includes("grower")) return `${SITE_URL}/growers/${slug}`;
  if (role.includes("buyer")) return `${SITE_URL}/buyers/${slug}`;
  return "";
}

function formatDate(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not available";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function EmptySearch({ query }) {
  return (
    <div className="flex items-center gap-3 rounded-md border border-dashed border-green-200 bg-green-50 px-3 py-4 text-green-800">
      <FaSearch className="text-lg" />
      <p className="text-xs font-bold">
        {query ? "No matching profile, fruit lot, or website content found." : "Speak or type a search from the top bar."}
      </p>
    </div>
  );
}

function resolveImageUrl(image = "") {
  const normalizedImage = image ? String(image).replace(/\\/g, "/") : "";
  if (/^https?:\/\//i.test(normalizedImage)) return normalizedImage;
  return normalizedImage ? `${FILE_BASE_URL}/${normalizedImage}` : "";
}

function getImageUrl(product) {
  const objectImage = Array.isArray(product.imageObjects)
    ? product.imageObjects.find((item) => item?.url)?.url
    : "";
  const gradeImage = Array.isArray(product.gradeLots)
    ? product.gradeLots.find((gradeLot) => gradeLot?.images?.[0])?.images?.[0]
    : "";
  const image = Array.isArray(product.images) && product.images[0]
    ? product.images[0]
    : objectImage || gradeImage;

  return resolveImageUrl(image);
}









