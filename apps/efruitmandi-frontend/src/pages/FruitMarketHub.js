import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SEO, { getInitialRobotsDirective } from "../components/SEO";
import { API_BASE_URL } from "../services/api";
import { fruitLotsContent } from "../data/fruitLotsContent";
import { fruitSeoPages } from "../data/fruitSeoPages";
import { buildBreadcrumbSchema, buildCollectionPageSchema, buildItemListSchema } from "../utils/schemaGenerators";
import { FRUIT_ENTITIES, findFruitByCommodityName, normalizeSearchText } from "../../../../packages/shared-config/fruitSearch.mjs";

const SITE_URL = "https://www.efruitmandi.live";
const APPLE_PATH = "/fruit-growers/apple";
const AVOCADO_PATH = "/fruits/avocado";
const publicJson = async (url) => {
  const response = await fetch(url, { headers: { Accept: "application/json" }, credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`Public data request failed (${response.status})`);
  return response.json();
};

function matchesFruitName(value, fruit) {
  if (!fruit) return false;
  const normalized = normalizeSearchText(String(value || "").replace(/\s+fruit$/i, ""));
  return Boolean(normalized && fruit.aliases.includes(normalized));
}

const formatStatus = (product) => {
  if (product?.historical) return "Ended";
  const status = String(product?.status || "").trim().toUpperCase();
  return ({ AVAILABLE: "Available", SCHEDULED: "Scheduled", IN_AUCTION: "In auction" })[status] || (status ? status.replace(/_/g, " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase()) : "Status unavailable");
};

function publicProfileName(profile) {
  return profile.companyName || profile.orchardName || profile.businessName || profile.name ||
    (profile.role === "grower" ? "Public grower profile" : "Public buyer profile");
}

function profileLabel(profile) {
  if (profile.role === "grower") return "Grower";
  return /trader/i.test(String(profile.businessType || "")) ? "Trader (buyer profile)" : "Buyer";
}

function editorialItems(fruitSlug) {
  const prefixes = { buyers: "/blog/fruit-buyers", growers: "/blog/fruit-growers", marketPrice: "/blog/market-price" };
  return Object.entries(fruitSeoPages).flatMap(([type, pages]) => {
    const page = pages?.[fruitSlug];
    return page && prefixes[type] ? [{ ...page, path: `${prefixes[type]}/${fruitSlug}` }] : [];
  });
}

function EmptyOrError({ source, label, searchPath, status }) {
  return <p className="mt-3 text-sm text-gray-600">
    {status === "loading" ? `Loading public ${label}…` : status === "error"
      ? `Public ${label} could not be loaded right now.`
      : `No public ${label} are available at this time.`}
    {source === "lots" && <> <Link className="font-bold text-green-800" to={searchPath}>Search this fruit</Link></>}
  </p>;
}

export default function FruitMarketHub({ fruitSlug }) {
  const fruit = FRUIT_ENTITIES.find((item) => item.slug === fruitSlug);
  const content = fruitLotsContent[fruitSlug];
  const path = fruitSlug === "apple" ? APPLE_PATH : AVOCADO_PATH;
  const [sources, setSources] = useState({
    lots: { status: "loading", data: [] },
    discovery: { status: "loading", data: null },
    rates: { status: "loading", data: [] },
  });
  const [initialRobots] = useState(() => getInitialRobotsDirective(path, "noindex,nofollow"));

  useEffect(() => {
    let active = true;
    const query = encodeURIComponent(fruit?.name || "");
    Promise.allSettled([
      publicJson(`${API_BASE_URL}/products?platform=efruitmandi`),
      publicJson(`${API_BASE_URL}/user/public-fruit-discovery`),
      publicJson(`${API_BASE_URL}/mandi-rates?commodity=${query}`),
    ]).then(([lotsResult, discoveryResult, ratesResult]) => {
      if (!active) return;
      setSources({
        lots: lotsResult.status === "fulfilled" && Array.isArray(lotsResult.value)
          ? { status: "ready", data: lotsResult.value }
          : { status: "error", data: [] },
        discovery: discoveryResult.status === "fulfilled" && Array.isArray(discoveryResult.value?.fruits)
          ? { status: "ready", data: discoveryResult.value }
          : { status: "error", data: null },
        rates: ratesResult.status === "fulfilled" && Array.isArray(ratesResult.value?.records)
          ? { status: "ready", data: ratesResult.value.records }
          : { status: "error", data: [] },
      });
    });
    return () => { active = false; };
  }, [fruit?.name]);

  const lots = useMemo(() => (sources.lots.data || []).filter((item) =>
    item?.createdSource !== "admin-panel" && matchesFruitName(item?.fruitName, fruit)
  ), [fruit, sources.lots.data]);
  const discoveryFruit = sources.discovery.data?.fruits?.find((item) =>
    item.slug === fruitSlug || matchesFruitName(item.name, fruit)
  );
  const profiles = useMemo(() => {
    const all = [
      ...(discoveryFruit?.growers || []).map((profile) => ({ ...profile, role: "grower" })),
      ...(discoveryFruit?.buyers || []).map((profile) => ({ ...profile, role: "buyer" })),
    ];
    const seen = new Set();
    return all.filter((profile) => {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(profile.slug || "")) || !["grower", "buyer"].includes(profile.role)) return false;
      const key = `${profile.role}:${profile.slug}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [discoveryFruit]);
  const rates = useMemo(() => (sources.rates.data || []).filter((record) =>
    findFruitByCommodityName(record.commodity || record.fruit)?.slug === fruitSlug
  ), [fruitSlug, sources.rates.data]);
  const articles = useMemo(() => editorialItems(fruitSlug), [fruitSlug]);
  const loaded = Object.values(sources).every((source) => source.status !== "loading");
  const allSourcesAvailable = Object.values(sources).every((source) => source.status === "ready");
  const hasContent = Boolean(lots.length || profiles.length || rates.length || articles.length);
  const indexable = loaded && hasContent;
  const title = fruitSlug === "apple"
    ? "Apple Growers, Public Lots and Guides in India | eFruitMandi"
    : "Avocado Lots, Public Profiles and Mandi Rates | eFruitMandi";
  const description = fruitSlug === "apple"
    ? "Explore public Apple fruit lots, eligible grower and associated buyer profiles, and published Apple guides on eFruitMandi."
    : "Explore publicly available Avocado lots, associated public profiles, APMC arrival-rate records and published Avocado content when available.";
  const heading = fruitSlug === "apple" ? "Apple Growers, Public Lots and Guides" : content.h1;
  const currentLots = lots.filter((item) => !item.historical);
  const endedLots = lots.filter((item) => item.historical);
  const searchPath = `/search?q=${encodeURIComponent(fruit?.name || "")}`;
  const schemas = useMemo(() => indexable ? [
    buildCollectionPageSchema({ name: heading || `${fruit?.name} marketplace`, description, url: `${SITE_URL}${path}` }),
    buildBreadcrumbSchema([{ name: "Home", url: `${SITE_URL}/` }, { name: "Fruits", url: `${SITE_URL}/fruits` }, { name: fruit?.name || "Fruit", url: `${SITE_URL}${path}` }]),
    buildItemListSchema([
      ...lots.filter((item) => item._id || item.id).map((item) => ({ name: item.title || `${fruit?.name} lot`, url: `${SITE_URL}/lots/${item._id || item.id}` })),
      ...profiles.map((profile) => ({ name: publicProfileName(profile), url: `${SITE_URL}/${profile.role === "grower" ? "growers" : "buyers"}/${profile.slug}` })),
      ...articles.map((article) => ({ name: article.h1 || article.title, url: `${SITE_URL}${article.path}` })),
    ]),
  ].filter(Boolean) : undefined, [articles, description, fruit?.name, heading, indexable, lots, path, profiles]);

  if (!fruit || !content) return null;

  return <>
    <SEO title={title} description={description} canonical={path} loading={!loaded} robots={loaded ? (indexable ? "index,follow" : "noindex,nofollow") : initialRobots} schema={schemas} />
    <main className="mx-auto min-h-[65vh] max-w-7xl px-4 py-10">
      <h1 className="text-2xl font-extrabold text-gray-950 sm:text-3xl">{heading}</h1>
      <p className="mt-3 max-w-3xl text-sm font-semibold text-gray-600">{description}</p>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-gray-700">{content.intro}</p>
      <p className="mt-4 flex flex-wrap gap-4 text-sm font-bold text-green-800">
        <Link to={searchPath}>Search {fruit.name} lots and marketplace results</Link>
        <Link to="/auctions">Browse public lots</Link>
        <Link to="/mandi-rates">Browse mandi rates</Link>
      </p>

      <HubSection title="Public lots and consignments">
        {currentLots.length ? <LotList lots={currentLots} fruit={fruit} /> : endedLots.length
          ? <p className="mt-3 text-sm text-gray-600">No current public listings are available. Ended listings are shown below.</p>
          : <EmptyOrError source="lots" label={`${fruit.name} lots`} searchPath={searchPath} status={sources.lots.status} />}
      </HubSection>
      {endedLots.length > 0 && <HubSection title="Public ended lots"><LotList lots={endedLots} fruit={fruit} /></HubSection>}

      <HubSection title="Associated public growers and buyers">
        {profiles.length ? <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{profiles.map((profile) => <li key={`${profile.role}-${profile.slug}`} className="rounded-xl border border-gray-200 bg-white p-4">
          <Link className="font-bold text-green-900" to={`/${profile.role === "grower" ? "growers" : "buyers"}/${profile.slug}`}>{publicProfileName(profile)}</Link>
          <p className="mt-1 text-sm text-gray-600">{profileLabel(profile)}{profile.state ? ` · ${profile.state}` : ""}</p>
        </li>)}</ul> : <EmptyOrError label={`${fruit.name} associated profiles`} status={sources.discovery.status} />}
      </HubSection>

      <HubSection title={`${fruit.name} mandi arrival rates`}>
        {rates.length ? <ul className="mt-3 space-y-2">{rates.slice(0, 30).map((rate, index) => <li key={rate.id || `${rate.market}-${rate.arrivalDate}-${index}`} className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
          <strong>{rate.market || rate.mandi || "Market not specified"}</strong>
          <span>{[rate.district, rate.state].filter(Boolean).join(", ")}</span>
          {rate.arrivalDate && <span> · Arrival {formatArrivalDate(rate.arrivalDate)}</span>}
          <span className="block">Modal: {formatRate(rate.modalPriceKg ?? (rate.modalPrice == null ? null : Number(rate.modalPrice) / 100))} per kg</span>
        </li>)}</ul> : <EmptyOrError label={`${fruit.name} mandi-rate records`} status={sources.rates.status} />}
      </HubSection>

      <HubSection title={`Published ${fruit.name} content`}>
        {articles.length ? <ul className="mt-3 grid gap-3 sm:grid-cols-2">{articles.map((article) => <li key={article.path} className="rounded-xl border border-gray-200 bg-white p-4">
          <Link className="font-bold text-green-900" to={article.path}>{article.h1 || article.title}</Link>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">{article.intro}</p>
        </li>)}</ul> : <p className="mt-3 text-sm text-gray-600">No published Avocado-specific blog content is currently available.</p>}
      </HubSection>

      {!hasContent && allSourcesAvailable && <p className="mt-6 rounded-lg bg-green-50 p-4 text-sm text-gray-700">There are no matching public Avocado records or published Avocado articles right now. <Link className="font-bold text-green-800" to={searchPath}>Search Avocado listings</Link> or <Link className="font-bold text-green-800" to="/auctions">browse public lots</Link>.</p>}
    </main>
  </>;
}

function HubSection({ title, children }) {
  return <section className="mt-8"><h2 className="text-lg font-extrabold text-gray-950">{title}</h2>{children}</section>;
}

function LotList({ lots, fruit }) {
  return <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{lots.map((lot, index) => <li key={lot._id || lot.id || `${lot.title}-${index}`} className="rounded-xl border border-gray-200 bg-white p-4">
    {lot._id || lot.id ? <Link className="font-bold text-green-900" to={`/lots/${encodeURIComponent(lot._id || lot.id)}`}>{lot.title || `${fruit.name} lot`}</Link> : <strong>{lot.title || `${fruit.name} lot`}</strong>}
    <p className="mt-1 text-sm text-gray-600">{[lot.variety, lot.location].filter(Boolean).join(" · ") || fruit.name}</p>
    <p className="mt-2 text-xs font-bold uppercase text-gray-500">{formatStatus(lot)}</p>
  </li>)}</ul>;
}

function formatArrivalDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatRate(value) {
  if (value === null || value === undefined || value === "") return "Not provided";
  const number = Number(value);
  return Number.isFinite(number) ? `₹${number.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "Not provided";
}
