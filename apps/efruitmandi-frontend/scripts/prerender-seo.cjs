const fs = require("fs");
const path = require("path");

const SITE_URL = "https://www.efruitmandi.live";
const WEBSITE_ID = `${SITE_URL}/#website`;
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const HOMEPAGE_SCHEMA_ID = "efruitmandi-home-schema";
const PUBLIC_LOCATION_MIN_PROFILES = 2;

function buildHomepageSchema() {
  const homepageUrl = `${SITE_URL}/`;
  const title = "eFruitMandi - Fruit Buyers & Growers Marketplace in India";
  const description = "Connect directly with verified fruit growers, buyers, commission agents, wholesalers, exporters and logistics partners across India.";

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORGANIZATION_ID,
        name: "eFruitMandi",
        legalName: "Orchard Growers Private Limited",
        url: homepageUrl,
        logo: `${homepageUrl}logo.png`,
        description: "eFruitMandi is a digital fruit marketplace operated by Orchard Growers Private Limited for public discovery of Fruit Lots, fruit growers, fruit buyers, market information, and related marketplace services in India.",
        areaServed: {
          "@type": "Country",
          name: "India",
        },
        knowsAbout: [
          "Fruit Lots",
          "Fruit Growers",
          "Fruit Buyers",
          "Wholesale Fruit Trading",
          "Online Fruit Marketplace",
          "Fruit Grading",
          "Fruit Packaging",
          "Fruit Logistics",
          "Mandi Rates",
          "Fresh Fruit Supply",
        ],
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        name: "eFruitMandi",
        url: homepageUrl,
        publisher: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: homepageUrl,
        name: title,
        description,
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": ORGANIZATION_ID },
        publisher: { "@id": ORGANIZATION_ID },
      },
    ],
  };
}

function buildCollectionPageSchema(url, name, description) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#webpage`,
    name,
    description,
    url,
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORGANIZATION_ID },
  };
}
const normalizeApiBaseUrl = (value = "") => {
  const normalized = String(value).trim().replace(/\/+$/, "");
  if (!normalized) return "https://api.efruitmandi.live/api";
  return /\/api$/i.test(normalized) ? normalized : `${normalized}/api`;
};

const API_BASE_URL = normalizeApiBaseUrl(
  process.env.VITE_API_BASE_URL ||
    process.env.VITE_API_URL ||
    process.env.REACT_APP_API_BASE_URL ||
    "https://api.efruitmandi.live"
);
const appRoot = path.resolve(__dirname, "..");
const buildDir = path.join(appRoot, "build");
const indexPath = path.join(buildDir, "index.html");
const fruitLotsContentPath = path.join(appRoot, "src", "data", "fruitLotsContent.js");

function readFruitLotCategories() {
  const source = fs.readFileSync(fruitLotsContentPath, "utf8");
  const contentMatch = source.match(/export\s+const\s+fruitLotsContent\s*=\s*\{([\s\S]*?)\n\};/);
  if (!contentMatch) {
    throw new Error("Could not parse fruitLotsContent from src/data/fruitLotsContent.js");
  }

  const categories = [];
  const seenSlugs = new Set();
  const entryPattern = /^\s*([a-z0-9-]+)\s*:\s*buildFruit\s*\(\s*\{\s*name\s*:\s*("(?:\\.|[^"\\])*")/gm;
  let match;
  while ((match = entryPattern.exec(contentMatch[1])) !== null) {
    const slug = match[1];
    const name = JSON.parse(match[2]);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`Invalid fruit category slug: ${slug}`);
    }
    if (seenSlugs.has(slug)) {
      throw new Error(`Duplicate fruit category slug: ${slug}`);
    }
    if (!String(name).trim()) {
      throw new Error(`Missing fruit category name for slug: ${slug}`);
    }
    seenSlugs.add(slug);
    categories.push({ slug, name: String(name).trim() });
  }

  if (!categories.length) {
    throw new Error("No fruit categories found in src/data/fruitLotsContent.js");
  }
  return categories;
}

let fruitLotCategories;
function getFruitLotCategories() {
  return fruitLotCategories ||= readFruitLotCategories();
}

async function getMandiFruit(slug) {
  const { FRUIT_ENTITIES } = await import("../../../packages/shared-config/fruitSearch.mjs");
  return FRUIT_ENTITIES.find((fruit) => fruit.slug === slug);
}
const getFruitLotRoutes = () => getFruitLotCategories().map(({ slug, name }) => {
  const routePath = `/fruit-lots/${slug}`;
  const canonical = `${SITE_URL}${routePath}`;
  const description = `Discover ${name.toLowerCase()} fruit lots from verified growers. Explore Fruit Lot No., Lot Size, grade, packing details, orchard location and buyer offer options on eFruitMandi.`;
  const h1 = `${name} Fruit Lots for Bulk Buyers`;
  return {
    path: routePath,
    canonical,
    title: `${name} Fruit Lots for Bulk Buyers | eFruitMandi`,
    description,
    h1,
    body: `eFruitMandi helps ${name.toLowerCase()} growers list their ${name} Fruit Lots online and connect with bulk fruit buyers across India.`,
    schemas: [
      buildCollectionPageSchema(canonical, h1, description),
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Fruit Lots", item: `${SITE_URL}/auctions` },
          { "@type": "ListItem", position: 3, name, item: canonical },
        ],
      },
    ],
  };
});

const publicFruitLandingPath = (slug) => slug === "apple" ? "/fruit-growers/apple" : slug === "avocado" ? "/fruits/avocado" : `/fruit-lots/${slug}`;

const getPublicLinks = (categories) => [
  { href: "/auctions", label: "Fruit Lots Marketplace" },
  ...categories.map(({ slug, name }) => ({ href: publicFruitLandingPath(slug), label: `${name} Fruit Lots` })),
  { href: "/mandi-rates", label: "Mandi Rates" },
  { href: "/buyer-guide", label: "Buyer Guide" },
  { href: "/grower-guide", label: "Grower Guide" },
  { href: "/why-efruitmandi", label: "Why eFruitMandi" },
  { href: "/contact-us", label: "Contact" },
];

const staticRoutes = [
  {
    path: "/auctions",
    title: "Fruit Lots Marketplace | Live Deals on eFruitMandi",
    description: "Browse Fruit Lots, Live Deals, Active Deals and Completed Deals on eFruitMandi, India's fresh fruit marketplace for growers and buyers.",
    h1: "Fruit Lots Marketplace",
    body: "Explore Live Deals, Active Deals, Completed Deals, Fruit Lots, Buy Lots and Sell Lots from verified growers and marketplace participants.",
  },
  {
    path: "/fruits",
    title: "Fruits Traded on eFruitMandi | eFruitMandi",
    description: "Explore fruits publicly listed on eFruitMandi and discover related fruit lots, growers and buyers across India.",
    h1: "Fruits Traded on eFruitMandi",
    body: "Explore public fruit marketplace categories and discover related fruit lots, growers and buyers on eFruitMandi.",
    noIndex: true,
    robots: "noindex,nofollow",
  },
  {
    path: "/search",
    title: "Search eFruitMandi | Fruit Lots, Growers, Buyers & Mandi Rates",
    description: "Search eFruitMandi for public fruit lots, growers, buyers, mandi rates, guides and marketplace information.",
    h1: "Search eFruitMandi",
    body: "Search public fruit lots, growers, buyers, mandi rates, guides and marketplace information on eFruitMandi.",
    noIndex: true,
    noCanonical: true,
    robots: "noindex,follow",
  },
  {
    path: "/grower-guide",
    title: "Grower Guide | Sell Fruit Lots on eFruitMandi",
    description: "Learn how growers can list Fruit Lots, manage Sell Lots, receive buyer offers and use eFruitMandi marketplace tools.",
    h1: "Grower Guide",
    body: "The Grower Guide explains how to sell fruit lots, prepare lot details, add grade and packing information, and participate in the marketplace.",
  },
  {
    path: "/buyer-guide",
    title: "Buyer Guide | Buy Fruit Lots on eFruitMandi",
    description: "Learn how buyers can discover Fruit Lots, compare Live Deals, submit offers and source fresh fruit through eFruitMandi.",
    h1: "Buyer Guide",
    body: "The Buyer Guide helps fruit buyers understand Buy Lots, Live Deals, lot details, grower profiles and marketplace sourcing workflows.",
  },
  {
    path: "/blog",
    title: "Fruit Trade Blog | eFruitMandi Marketplace",
    description: "Read fruit marketplace guides, market price insights, grower-buyer information and fresh fruit trade updates from eFruitMandi.",
    h1: "Fruit Trade Blog",
    body: "The eFruitMandi blog covers Fruit Lots, market prices, grower guidance, buyer sourcing, packing, grading and marketplace updates.",
  },
  {
    path: "/blog/market-price/apple",
    title: "Apple Market Price Guide | Apple Mandi Rates | eFruitMandi",
    description: "Read apple market price guidance, mandi rate context and buyer sourcing information for Apple Fruit Lots on eFruitMandi.",
    h1: "Apple Market Price Guide",
    body: "This apple market price guide helps visitors understand apple mandi rates, grade context, regional sourcing and Apple Fruit Lots marketplace information.",
  },
  {
    path: "/about",
    title: "About eFruitMandi | Fresh Fruit Marketplace",
    description: "Learn about eFruitMandi, a fresh fruit marketplace by Orchard Growers Private Limited for growers, buyers and logistics partners.",
    h1: "About eFruitMandi",
    body: "eFruitMandi supports India's fruit trade with Fruit Lots, marketplace records, verified profiles, grower-buyer discovery and logistics coordination.",
  },
  {
    path: "/our-story",
    title: "Our Story | eFruitMandi",
    description: "Read the story behind eFruitMandi and its mission to support growers, buyers and fresh fruit marketplace transparency.",
    h1: "Our Story",
    body: "eFruitMandi was built from practical fruit industry experience and research into grower needs, buyer discovery, marketplace records and trusted fruit trade.",
  },
  {
    path: "/vision-mission",
    title: "Vision and Mission | eFruitMandi",
    description: "Learn about eFruitMandi's vision and mission for transparent fruit trade, grower-buyer discovery and digital horticulture commerce.",
    h1: "Vision and Mission",
    body: "eFruitMandi aims to support transparent, trusted and accessible fruit marketplace workflows for growers, buyers and logistics partners.",
  },
  {
    path: "/contact-us",
    title: "Contact eFruitMandi | Fruit Marketplace Support",
    description: "Contact eFruitMandi for marketplace support, Fruit Lots, buyer questions, grower help, logistics support and platform information.",
    h1: "Contact eFruitMandi",
    body: "Use the official contact page for eFruitMandi marketplace questions, Fruit Lots support, grower help, buyer guidance and logistics coordination.",
  },
  {
    path: "/why-efruitmandi",
    title: "Why eFruitMandi | Fruit Marketplace for Growers and Buyers",
    description: "Discover why eFruitMandi supports Live Deals, Active Deals, Completed Deals, Fruit Lots, Buy Lots and Sell Lots.",
    h1: "Why eFruitMandi",
    body: "eFruitMandi helps growers and buyers use structured Fruit Lots, marketplace records, verified profiles and transparent fresh fruit trade workflows.",
  },
  {
    path: "/faqs",
    title: "eFruitMandi FAQs | Fruit Marketplace Questions",
    description: "Find answers about eFruitMandi, Fruit Lots, Buy Lots, Sell Lots, marketplace profiles, KYC, logistics and support workflows.",
    h1: "eFruitMandi FAQs",
    body: "Frequently asked questions explain Fruit Lots, Buy Lots, Sell Lots, marketplace access, grower-buyer workflows and platform support.",
  },
  {
    path: "/privacy-policy",
    title: "Privacy Policy | eFruitMandi",
    description: "Read the eFruitMandi privacy policy for marketplace users, growers, buyers, logistics partners and public visitors.",
    h1: "Privacy Policy",
    body: "The privacy policy explains how eFruitMandi handles marketplace user information, public pages, support records and platform data.",
  },
  {
    path: "/terms-of-service",
    title: "Terms of Service | eFruitMandi",
    description: "Read eFruitMandi terms for marketplace use, Fruit Lots, buyer and grower workflows, logistics records and platform support.",
    h1: "Terms of Service",
    body: "The terms of service describe marketplace responsibilities, Fruit Lots information, buyer and grower workflows, support records and platform use.",
  },
  {
    path: "/refund-cancellation-policy",
    title: "Refund and Cancellation Policy | eFruitMandi",
    description: "Read the eFruitMandi refund and cancellation policy for marketplace transactions, services and support requests.",
    h1: "Refund and Cancellation Policy",
    body: "Review refund, cancellation and support conditions that apply to eFruitMandi marketplace workflows.",
  },
  {
    path: "/payment-escrow-policy",
    title: "Payment and Escrow Policy | eFruitMandi",
    description: "Read how payment references, escrow workflows and settlement support are handled on eFruitMandi.",
    h1: "Payment and Escrow Policy",
    body: "Review payment, escrow and settlement responsibilities for eFruitMandi marketplace participants.",
  },
  {
    path: "/kyc-verification-policy",
    title: "KYC Verification Policy | eFruitMandi",
    description: "Read the eFruitMandi KYC verification policy for growers, buyers and logistics partners.",
    h1: "KYC Verification Policy",
    body: "Review identity, business and role-verification requirements for eFruitMandi marketplace accounts.",
  },
  {
    path: "/og-verified-policy",
    title: "OG Verified Policy | eFruitMandi",
    description: "Read the eligibility, review and marketplace conditions for the eFruitMandi OG Verified program.",
    h1: "OG Verified Policy",
    body: "Review OG Verified eligibility, verification and participant responsibilities on eFruitMandi.",
  },
  {
    path: "/commission-fee-policy",
    title: "Commission and Fee Policy | eFruitMandi",
    description: "Read the eFruitMandi commission and fee policy for applicable marketplace services and transactions.",
    h1: "Commission and Fee Policy",
    body: "Review commission, fee and marketplace service conditions on eFruitMandi.",
  },
  {
    path: "/shipping-logistics-policy",
    title: "Shipping and Logistics Policy | eFruitMandi",
    description: "Read shipping, delivery and logistics responsibilities for eFruitMandi marketplace participants.",
    h1: "Shipping and Logistics Policy",
    body: "Review shipping, handling, delivery and logistics responsibilities for fruit consignments.",
  },
  {
    path: "/community-guidelines",
    title: "Community Guidelines | eFruitMandi",
    description: "Read the eFruitMandi community guidelines for safe, accurate and respectful marketplace participation.",
    h1: "Community Guidelines",
    body: "Review conduct, safety and information-quality expectations for eFruitMandi users.",
  },
  {
    path: "/logistics-partner-guide",
    title: "Logistics Partner Guide | eFruitMandi",
    description: "Learn how logistics partners support fruit delivery, tracking and marketplace records on eFruitMandi.",
    h1: "Logistics Partner Guide",
    body: "The Logistics Partner Guide explains delivery, tracking and consignment workflows on eFruitMandi.",
  },
  {
    path: "/fruit-grading-packing-guidelines",
    title: "Fruit Grading and Packing Guidelines | eFruitMandi",
    description: "Review fruit grading, packing and handling guidance for marketplace fruit lots on eFruitMandi.",
    h1: "Fruit Grading and Packing Guidelines",
    body: "Review practical grading, packing and handling guidance for fruit marketplace participants.",
  },
  {
    path: "/report-problem",
    title: "Report a Problem | eFruitMandi",
    description: "Report account, listing, transaction, delivery or marketplace support problems to eFruitMandi.",
    h1: "Report a Problem",
    body: "Use eFruitMandi's official support process to report marketplace problems with relevant details.",
  },
  {
    path: "/user-data-deletion",
    title: "User Data Deletion | eFruitMandi",
    description: "Learn how to request deletion of eligible eFruitMandi account and personal data.",
    h1: "User Data Deletion",
    body: "Review the process and applicable conditions for requesting deletion of eFruitMandi user data.",
  },
  {
    path: "/mandi-rates",
    title: "Live Mandi Price Today in India | eFruitMandi",
    description: "Find latest available fruit mandi prices in India from AGMARKNET. Filter by fruit, state, district or market and compare min, modal and max rates per kg.",
    h1: "Live Mandi Prices for Fruits in India",
    body: "Check the latest available fruit mandi prices and mandi bhav from AGMARKNET. Filter records by fruit, state, district or market, and compare minimum, modal and maximum prices per kg.",
    sections: [
      {
        heading: "Compare fruit mandi prices across India",
        body: "Browse available records by fruit, state, district and market. Each record shows the commodity, variety, market arrival date and minimum, modal and maximum price in rupees per kg.",
      },
      {
        heading: "How to read live mandi price data",
        body: "The modal price is the commonly reported market price for the record; minimum and maximum show its reported range. The date is the market arrival date supplied with the record.",
      },
      {
        heading: "Are live mandi prices real-time?",
        body: "These are the latest available AGMARKNET-reported market records, not guaranteed second-by-second auction quotes. Reporting and feed update times vary by mandi. Confirm the current rate with your local mandi or commission agent before trading.",
      },
    ],
    hideMarketplaceCopy: true,
    schemas: [
      buildCollectionPageSchema(
        `${SITE_URL}/mandi-rates`,
        "Live Mandi Prices for Fruits in India",
        "Latest available AGMARKNET fruit mandi prices by market, with arrival dates and min, modal and max rates per kg."
      ),
    ],
  },
];

const getMandiRoutes = (categories) => categories.map(({ slug: commodity, name }) => {
    return {
      path: `/mandi-rates/${commodity}`,
      title: `${name} Mandi Rates | eFruitMandi`,
      description: `Check available ${name.toLowerCase()} mandi-rate information and related fruit marketplace pages on eFruitMandi.`,
      h1: `${name} Mandi Rates`,
      body: `No live ${name.toLowerCase()} mandi rate is currently available. Explore related fruit lots and marketplace pages while eFruitMandi waits for a verified market record.`,
      mandiFruit: true,
      fruitSlug: commodity,
      fruitName: name,
      noIndex: true,
      robots: "noindex,follow",
    };
  });

async function getEditorialRoutes() {
  // Load the existing browser ESM data without relying on require(ESM) support.
  const source = fs.readFileSync(path.join(appRoot, "src/data/fruitSeoPages.js"), "utf8");
  const { fruitSeoPages } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
  const prefixes = { buyers: "/blog/fruit-buyers", growers: "/blog/fruit-growers", marketPrice: "/blog/market-price", transport: "/blog/fruit-transport" };
  return Object.entries(fruitSeoPages).flatMap(([type, pages]) =>
    Object.entries(pages).map(([slug, page]) => ({
      path: prefixes[type] + (type === "transport" ? "" : "/" + slug),
      title: page.title, description: page.description, h1: page.h1,
      body: page.intro, sections: page.sections,
    }))
  );
}
function getRoutes() {
  const routes = [...staticRoutes, ...getMandiRoutes(getFruitLotCategories()), ...getFruitLotRoutes()];
  const paths = new Set();
  for (const route of routes) {
    if (paths.has(route.path)) throw new Error('Duplicate prerender route: ' + route.path);
    paths.add(route.path);
  }
  return routes;
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function absoluteUrl(routePath) {
  return `${SITE_URL}${routePath === "/" ? "/" : routePath}`;
}

function replaceUnique(html, regex, replacement) {
  replacement = replacement.replace(/^<(meta|link)\b(?![^>]*data-rh=)/, '<$1 data-rh="true"');
  let found = false;
  const nextHtml = html.replace(regex, () => {
    if (found) return "";
    found = true;
    return replacement;
  });

  if (found) return nextHtml;
  return nextHtml.replace(/<\/head>/i, `    ${replacement}\n  </head>`);
}

function synchronizeHomepageSchema(html) {
  const schema = JSON.stringify(buildHomepageSchema()).replace(/</g, "\\u003c");
  const markup = `<script id="${HOMEPAGE_SCHEMA_ID}" type="application/ld+json" data-rh="true">${schema}</script>`;
  return replaceUnique(
    html,
    /<script\s+(?=[^>]*\bid=["']efruitmandi-home-schema["'])[^>]*>[\s\S]*?<\/script>\s*/gi,
    markup
  );
}

function replaceHeadTags(html, meta) {
  const canonical = absoluteUrl(meta.path);
  const robots =
    meta.robots ||
    (meta.noIndex ? "noindex,nofollow" : "index,follow");
  let nextHtml = html.replace(/<script\s+(?=[^>]*\bid=["']efruitmandi-home-schema["'])[^>]*>[\s\S]*?<\/script>\s*/gi, "");
  nextHtml = replaceUnique(nextHtml, /<title\b[^>]*>[\s\S]*?<\/title>/gi, `<title>${escapeHtml(meta.title)}</title>`);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bname=["']description["'])[^>]*>\s*/gi, `<meta name="description" content="${escapeHtml(meta.description)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<link\s+(?=[^>]*\brel=["']canonical["'])[^>]*>\s*/gi, `<link rel="canonical" href="${escapeHtml(canonical)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bproperty=["']og:title["'])[^>]*>\s*/gi, `<meta property="og:title" content="${escapeHtml(meta.title)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bproperty=["']og:description["'])[^>]*>\s*/gi, `<meta property="og:description" content="${escapeHtml(meta.description)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bproperty=["']og:url["'])[^>]*>\s*/gi, `<meta property="og:url" content="${escapeHtml(canonical)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bname=["']twitter:title["'])[^>]*>\s*/gi, `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bname=["']twitter:description["'])[^>]*>\s*/gi, `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bname=["']robots["'])[^>]*>\s*/gi, `<meta name="robots" content="${escapeHtml(robots)}" />\n    `);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bname=["']googlebot["'])[^>]*>\s*/gi, `<meta name="googlebot" content="${escapeHtml(robots)}" />\n    `);
  if (meta.noCanonical) {
    nextHtml = removeHeadTag(nextHtml, /<link\s+(?=[^>]*\brel=["']canonical["'])[^>]*>\s*/gi);
    nextHtml = removeHeadTag(nextHtml, /<meta\s+(?=[^>]*\bproperty=["']og:url["'])[^>]*>\s*/gi);
  }
  return nextHtml;
}

function removeHeadTag(html, regex) {
  return html.replace(regex, "");
}

function appendToHead(html, markup) {
  markup = markup.replace(/<(meta|link|script)\b(?![^>]*data-rh=)/g, '<$1 data-rh="true"');
  return html.replace(/<\/head>/i, `    ${markup}\n  </head>`);
}

function replaceProfileHeadTags(html, meta) {
  let nextHtml = replaceHeadTags(html, meta);
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bproperty=["']og:type["'])[^>]*>\s*/gi, '<meta property="og:type" content="website" />\n    ');
  nextHtml = replaceUnique(nextHtml, /<meta\s+(?=[^>]*\bname=["']twitter:card["'])[^>]*>\s*/gi, `<meta name="twitter:card" content="${meta.image ? "summary_large_image" : "summary"}" />\n    `);

  nextHtml = removeHeadTag(nextHtml, /<meta\s+(?=[^>]*\bproperty=["']og:image["'])[^>]*>\s*/gi);
  nextHtml = removeHeadTag(nextHtml, /<meta\s+(?=[^>]*\bname=["']twitter:image["'])[^>]*>\s*/gi);
  if (meta.image) {
    nextHtml = appendToHead(
      nextHtml,
      `<meta property="og:image" content="${escapeHtml(meta.image)}" />\n    <meta name="twitter:image" content="${escapeHtml(meta.image)}" />`
    );
  }

  const schemas = (meta.schemas || [meta.profilePageSchema, meta.businessSchema, meta.breadcrumbSchema])
    .filter(Boolean)
    .map((schema) => `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`)
    .join("\n    ");
  return appendToHead(nextHtml, schemas);
}

function renderFallback(meta, categories = fruitLotCategories || []) {
  const links = getPublicLinks(categories)
    .map((link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`)
    .join(" | ");
  const marketplaceCopy = meta.hideMarketplaceCopy
    ? ""
    : `<h2>eFruitMandi Marketplace</h2>
        <p>Public eFruitMandi pages support Live Deals, Active Deals, Completed Deals, Fruit Lots, Buy Lots, Sell Lots and Marketplace discovery for fresh fruit trade.</p>`;

  return `      <main style="background:#f7fff4;color:#123;padding:32px;font-family:Arial,sans-serif;line-height:1.6">
        <h1>${escapeHtml(meta.h1)}</h1>
        <p>${escapeHtml(meta.description)}</p>
        ${meta.hideMarketplaceCopy ? "" : "<h2>About this page</h2>"}
        <p>${escapeHtml(meta.body)}</p>
        ${marketplaceCopy}
        <nav aria-label="Important eFruitMandi pages">${links}</nav>
      </main>`;
}

function renderPublicProfileFallback(meta) {
  const location = meta.location
    ? `<p><strong>Public location:</strong> ${escapeHtml(meta.location)}</p>`
    : "";
  const profileSummary = meta.role === "grower"
    ? "This is a public fruit grower profile on eFruitMandi."
    : "This is a public fruit buyer profile on eFruitMandi.";

  return `      <main style="background:#f7fff4;color:#123;padding:32px;font-family:Arial,sans-serif;line-height:1.6">
        <article>
          <p>${meta.role === "grower" ? "Public Fruit Grower Profile" : "Public Fruit Buyer Profile"}</p>
          <h1>${escapeHtml(meta.name)}</h1>
          ${location}
          <p>${escapeHtml(profileSummary)}</p>
          <p><a href="/">Visit eFruitMandi</a></p>
        </article>
      </main>`;
}

function renderPublicLotFallback(meta) {
  return `      <main style="background:#f7fff4;color:#123;padding:32px;font-family:Arial,sans-serif;line-height:1.6">
        <article>
          <p>Public Fruit Lot</p>
          <h1>${escapeHtml(meta.h1)}</h1>
          <p>${escapeHtml(meta.description)}</p>
          <p><strong>Status:</strong> ${escapeHtml(meta.status)}</p>
          <p><a href="/auctions">Browse public fruit lots</a></p>
        </article>
      </main>`;
}

// The same metadata writer serves build pages and current public HTTP responses.
// Availability comes from the public records API, never a default noindex shell.
async function getPublicMandiMeta(slug, records) {
  const fruit = await getMandiFruit(slug);
  if (!fruit || !Array.isArray(records) || !records.length) return null;
  const rows = records.filter((record) => record && typeof record === "object" &&
    (record.market || record.mandi) && (record.commodity || record.fruit));
  if (!rows.length) return null;
  return {
    path: `/mandi-rates/${slug}`,
    title: `${fruit.name} Mandi Rates Today | eFruitMandi`,
    description: `Check latest ${fruit.name.toLowerCase()} mandi rates from AGMARKNET markets across India with min, modal and max price per kg.`,
    h1: `${fruit.name} Mandi Rates`,
    fruitName: fruit.name,
    fruitSlug: slug,
    records: rows,
    robots: "index,follow",
  };
}

function renderPublicMandiFallback(meta) {
  const price = (record, key) => {
    const value = record[`${key}Kg`] ?? (record[key] == null ? null : Number(record[key]) / 100);
    return value !== null && Number.isFinite(Number(value)) ? `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "Unavailable";
  };
  const rows = meta.records.slice(0, 50).map((record) => {
    const date = new Date(record.arrivalDate);
    const values = [record.market || record.mandi, record.district, record.state, record.variety || "—",
      Number.isNaN(date.getTime()) ? "Unavailable" : date.toISOString().slice(0, 10),
      price(record, "minPrice"), price(record, "modalPrice"), price(record, "maxPrice")];
    return `<tr>${values.map((value) => `<td>${escapeHtml(value || "—")}</td>`).join("")}</tr>`;
  }).join("\n");
  return `<main style="padding:32px;font-family:Arial,sans-serif;line-height:1.6">
    <h1>${escapeHtml(meta.h1)}</h1><p>${escapeHtml(meta.description)}</p>
    <table><caption>Latest available ${escapeHtml(meta.fruitName)} market records. Prices in INR per kg; dates show market arrivals.</caption>
      <thead><tr><th>Market</th><th>District</th><th>State</th><th>Variety</th><th>Arrival date</th><th>Minimum</th><th>Modal</th><th>Maximum</th></tr></thead>
      <tbody>${rows}</tbody>
    </table><p>Source: AGMARKNET via data.gov.in.</p>
    <nav><a href="/mandi-rates">All mandi rates</a> | <a href="${publicFruitLandingPath(meta.fruitSlug)}">${escapeHtml(meta.fruitName)} fruit lots</a></nav>
  </main>`;
}

const FRUIT_HUBS = {
  apple: {
    path: "/fruit-growers/apple",
    title: "Apple Growers, Public Lots and Guides in India | eFruitMandi",
    description: "Explore public Apple fruit lots, eligible grower and associated buyer profiles, and published Apple guides on eFruitMandi.",
    h1: "Apple Growers, Public Lots and Guides",
    intro: "eFruitMandi helps apple growers list their Apple Fruit Lots online and connect with bulk fruit buyers across India.",
  },
  avocado: {
    path: "/fruits/avocado",
    title: "Avocado Lots, Public Profiles and Mandi Rates | eFruitMandi",
    description: "Explore publicly available Avocado lots, associated public profiles, APMC arrival-rate records and published Avocado content when available.",
    h1: "Avocado on eFruitMandi",
    intro: "Browse public Avocado marketplace information and data-backed listings on eFruitMandi.",
  },
};

async function getPublicFruitHubData(slug, fetchImpl = fetch) {
  const config = FRUIT_HUBS[slug];
  if (!config) return null;
  const { FRUIT_ENTITIES, findFruitByCommodityName, normalizeSearchText } = await import("../../../packages/shared-config/fruitSearch.mjs");
  const fruit = FRUIT_ENTITIES.find((item) => item.slug === slug);
  if (!fruit) return null;
  const readPublicJson = async (url) => {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/json" }, cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Public data request returned ${response.status}`);
    return response.json();
  };
  const [lotsResult, discoveryResult, ratesResult, editorialResult] = await Promise.allSettled([
    readPublicJson(`${API_BASE_URL}/products?platform=efruitmandi`),
    readPublicJson(`${API_BASE_URL}/user/public-fruit-discovery`),
    readPublicJson(`${API_BASE_URL}/mandi-rates?commodity=${encodeURIComponent(fruit.name)}`),
    getEditorialRoutes(),
  ]);
  const normalizedFruit = (value) => normalizeSearchText(String(value || "").replace(/\s+fruit$/i, ""));
  const validSource = (result, check) => result.status === "fulfilled" && check(result.value);
  const lotsReady = validSource(lotsResult, Array.isArray);
  const discoveryReady = validSource(discoveryResult, (value) => Array.isArray(value?.fruits));
  const ratesReady = validSource(ratesResult, (value) => Array.isArray(value?.records));
  const lots = lotsReady ? lotsResult.value.filter((item) =>
    item?.createdSource !== "admin-panel" && fruit.aliases.includes(normalizedFruit(item?.fruitName))
  ) : [];
  const discoveryFruit = discoveryReady
    ? discoveryResult.value.fruits.find((item) => item.slug === slug || fruit.aliases.includes(normalizedFruit(item.name))) || null
    : null;
  const rates = ratesReady ? ratesResult.value.records.filter((record) =>
    findFruitByCommodityName(record.commodity || record.fruit)?.slug === slug
  ) : [];
  const articles = editorialResult.status === "fulfilled"
    ? editorialResult.value.filter((item) => item.path.endsWith(`/${slug}`) && item.path.startsWith("/blog/"))
    : [];
  const profiles = [
    ...(discoveryFruit?.growers || []),
    ...(discoveryFruit?.buyers || []),
  ].filter((profile) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(profile.slug || "")));
  return {
    lots: { status: lotsReady ? "ready" : "error", data: lots },
    discovery: { status: discoveryReady ? "ready" : "error", data: discoveryFruit },
    rates: { status: ratesReady ? "ready" : "error", data: rates },
    articles: { status: editorialResult.status === "fulfilled" ? "ready" : "error", data: articles },
    hasContent: Boolean(lots.length || profiles.length || rates.length || articles.length),
    allPublicDataSourcesFailed: !lotsReady && !discoveryReady && !ratesReady,
    allSourcesReady: lotsReady && discoveryReady && ratesReady && editorialResult.status === "fulfilled",
  };
}

async function getPublicFruitHubMeta(slug, data) {
  const config = FRUIT_HUBS[slug];
  if (!config || !data) return null;
  const indexable = data.hasContent;
  return { ...config, robots: indexable ? "index,follow" : "noindex,follow" };
}

function renderPublicFruitHubFallback(meta, data) {
  const fruitName = meta.path.endsWith("/apple") ? "Apple" : "Avocado";
  const searchPath = `/search?q=${encodeURIComponent(fruitName)}`;
  const empty = (source, label) => data[source].status === "error"
    ? `<p>Public ${label} could not be loaded right now.</p>`
    : `<p>No public ${label} are available at this time.</p>`;
  const products = data.lots.data;
  const renderLots = (items) => items.length ? `<ul>${items.map((item) => {
    const id = String(item._id || item.id || "");
    const rawStatus = String(item.status || "").trim().toUpperCase();
    const status = item.historical ? "Ended" : ({ AVAILABLE: "Available", SCHEDULED: "Scheduled", IN_AUCTION: "In auction" })[rawStatus] || rawStatus.replace(/_/g, " ") || "Status unavailable";
    const details = [item.variety, item.location].filter(Boolean).map(escapeHtml).join(" · ");
    const title = escapeHtml(item.title || `${fruitName} lot`);
    const titleMarkup = id ? `<a href="/lots/${encodeURIComponent(id)}">${title}</a>` : `<strong>${title}</strong>`;
    return `<li>${titleMarkup}${details ? `<p>${details}</p>` : ""}<p>Status: ${escapeHtml(status)}</p></li>`;
  }).join("")}</ul>` : empty("lots", `${fruitName} lots`);
  const profiles = [
    ...(data.discovery.data?.growers || []).map((profile) => ({ ...profile, role: "grower" })),
    ...(data.discovery.data?.buyers || []).map((profile) => ({ ...profile, role: "buyer" })),
  ].filter((profile) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(profile.slug || "")));
  const profileContent = profiles.length ? `<ul>${profiles.map((profile) => {
    const rolePath = profile.role === "grower" ? "growers" : "buyers";
    const name = profile.companyName || profile.orchardName || profile.businessName || profile.name || `Public ${profile.role} profile`;
    const label = profile.role === "grower" ? "Grower" : /trader/i.test(String(profile.businessType || "")) ? "Trader (buyer profile)" : "Buyer";
    return `<li><a href="/${rolePath}/${encodeURIComponent(profile.slug)}">${escapeHtml(name)}</a> — ${escapeHtml(label)}${profile.state ? ` · ${escapeHtml(profile.state)}` : ""}</li>`;
  }).join("")}</ul>` : data.discovery.status === "error"
    ? "<p>Public associated profiles could not be loaded right now.</p>"
    : `<p>No eligible public growers or associated buyers are available for ${fruitName} right now.</p>`;
  const ratesContent = data.rates.data.length ? `<ul>${data.rates.data.slice(0, 30).map((record) => {
    const modal = record.modalPriceKg ?? (record.modalPrice == null ? null : Number(record.modalPrice) / 100);
    const price = modal !== null && modal !== undefined && modal !== "" && Number.isFinite(Number(modal)) ? `₹${Number(modal).toLocaleString("en-IN", { maximumFractionDigits: 2 })} per kg` : "Price not provided";
    const date = record.arrivalDate && !Number.isNaN(new Date(record.arrivalDate).getTime()) ? new Date(record.arrivalDate).toISOString().slice(0, 10) : "Date unavailable";
    return `<li>${escapeHtml([record.market || record.mandi, record.district, record.state].filter(Boolean).join(", ") || "Market not specified")} · Arrival ${escapeHtml(date)} · Modal ${escapeHtml(price)}</li>`;
  }).join("")}</ul>` : empty("rates", `${fruitName} mandi-rate records`);
  const articleContent = data.articles.data.length ? `<ul>${data.articles.data.map((article) => `<li><a href="${escapeHtml(article.path)}">${escapeHtml(article.h1 || article.title)}</a><p>${escapeHtml(article.body || article.description)}</p></li>`).join("")}</ul>`
    : data.articles.status === "error" ? "<p>Published fruit guides could not be loaded right now.</p>" : `<p>No published ${fruitName}-specific blog content is currently available.</p>`;
  const currentProducts = products.filter((item) => !item.historical);
  const endedProducts = products.filter((item) => item.historical);
  const lotContent = products.length
    ? `${currentProducts.length ? renderLots(currentProducts) : endedProducts.length ? "<p>No current public listings are available. Ended listings are shown below.</p>" : ""}${endedProducts.length ? `<h3>Public ended lots</h3>${renderLots(endedProducts)}` : ""}`
    : renderLots([]);
  return `<main style="padding:32px;font-family:Arial,sans-serif;line-height:1.6">
    <h1>${escapeHtml(meta.h1)}</h1><p>${escapeHtml(meta.description)}</p><p>${escapeHtml(meta.intro)}</p>
    <nav><a href="${searchPath}">Search ${fruitName} lots and marketplace results</a> · <a href="/auctions">Browse public lots</a> · <a href="/mandi-rates">Browse mandi rates</a></nav>
    <section><h2>Public lots and consignments</h2>${lotContent}</section>
    <section><h2>Associated public growers and buyers</h2>${profileContent}</section>
    <section><h2>${fruitName} mandi arrival rates</h2>${ratesContent}</section>
    <section><h2>Published ${fruitName} content</h2>${articleContent}</section>
    ${!data.hasContent && data.allSourcesReady ? `<p>No matching public ${fruitName} records or published ${fruitName} articles are available right now. <a href="${searchPath}">Search ${fruitName} listings</a>.</p>` : ""}
  </main>`;
}

function renderPublicDirectoryFallback(meta) {
  const links = meta.profiles.length
    ? `<ul>${meta.profiles.map((profile) => `<li><a href="${escapeHtml(profile.path)}">${escapeHtml(profile.name)}</a>${profile.location ? ` — ${escapeHtml(profile.location)}` : ""}</li>`).join("")}</ul>`
    : `<p>No eligible public ${meta.role === "grower" ? "grower" : "buyer"} profiles are available right now.</p>`;

  const locationLinks = (meta.locationLinks || []).map((link) => `<a href="${escapeHtml(link.path)}">${escapeHtml(link.name)}</a>`).join(" | ");
  return `      <main style="background:#f7fff4;color:#123;padding:32px;font-family:Arial,sans-serif;line-height:1.6">
        <h1>${escapeHtml(meta.h1)}</h1>
        <p>${escapeHtml(meta.introduction)}</p>
        ${meta.parentLink ? `<p><a href="${escapeHtml(meta.parentLink.path)}">${escapeHtml(meta.parentLink.name)}</a></p>` : ""}
        ${locationLinks ? `<nav aria-label="Public profile locations">${locationLinks}</nav>` : ""}
        <nav aria-label="${escapeHtml(meta.h1)} directory">${links}</nav>
      </main>`;
}

function replaceRootContent(html, fallbackHtml) {
  const openMatch = /<div\s+id=["']root["'][^>]*>/i.exec(html);
  if (!openMatch) {
    throw new Error("Could not find <div id=\"root\"> in build/index.html");
  }

  const contentStart = openMatch.index + openMatch[0].length;
  const tagRegex = /<\/?div\b[^>]*>/gi;
  tagRegex.lastIndex = contentStart;
  let depth = 1;
  let match;

  while ((match = tagRegex.exec(html))) {
    depth += match[0].startsWith("</") ? -1 : 1;
    if (depth === 0) {
      return `${html.slice(0, contentStart)}\n${fallbackHtml}\n    ${html.slice(match.index)}`;
    }
  }

  throw new Error("Could not find closing </div> for React root in build/index.html");
}

function outputPathForRoute(routePath) {
  const parts = routePath.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  return path.join(buildDir, ...parts, "index.html");
}

function prerenderRoute(baseHtml, meta) {
  const withHead = meta.schemas ? replaceProfileHeadTags(baseHtml, meta) : replaceHeadTags(baseHtml, meta);
  const sectionMarkup = Array.isArray(meta.sections)
    ? meta.sections.map((section) => {
        const heading = section.heading || section.title || "";
        const paragraphs = Array.isArray(section.body) ? section.body : [section.body];
        const bodyMarkup = paragraphs.map((paragraph) => "<p>" + escapeHtml(paragraph) + "</p>").join("");
        return "<section><h2>" + escapeHtml(heading) + "</h2>" + bodyMarkup + "</section>";
      }).join("")
    : "";
  const fallback = sectionMarkup
    ? renderFallback(meta).replace("</main>", sectionMarkup + "</main>")
    : renderFallback(meta);
  const withFallback = replaceRootContent(withHead, fallback);
  const outputPath = outputPathForRoute(meta.path);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, withFallback, "utf8");
  console.log(`prerender-seo: generated ${path.relative(buildDir, outputPath).replace(/\\/g, "/")}`);
}

function normalizePublicImage(value = "") {
  const image = String(value || "").trim().replace(/\\/g, "/");
  if (!image || /^(data:|blob:)/i.test(image)) return "";
  if (/^https?:\/\//i.test(image)) {
    try {
      return new URL(image).toString();
    } catch {
      return "";
    }
  }
  if (image.startsWith("/uploads/")) return `${API_BASE_URL}${image}`;
  if (image.startsWith("/")) return `${SITE_URL}${image}`;
  return "";
}

function buildProfileShareImage(bannerUrl = "", logoUrl = "") {
  if (!bannerUrl) return logoUrl;
  if (!logoUrl) return bannerUrl;

  const cloudinaryBanner = bannerUrl.match(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i);
  if (!cloudinaryBanner) return bannerUrl;

  // Cloudinary's fetch overlay lets the static profile HTML advertise one
  // standard social-card image containing both uploaded business assets.
  const encodedLogo = Buffer.from(logoUrl, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `${cloudinaryBanner[1]}c_fill,w_1200,h_630,g_auto,q_auto,f_jpg/l_fetch:${encodedLogo},w_180,h_180,c_fit,g_south_west,x_42,y_42,r_16,fl_layer_apply/${cloudinaryBanner[2]}`;
}

function getPublicProfileMeta(profile, role) {
  if (!profile || typeof profile !== "object" || !["grower", "buyer"].includes(role)) return null;
  const slug = String(profile.slug || "").trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.includes("..")) return null;

  const name = String(
    role === "grower"
      ? profile.orchardName || profile.companyName || ""
      : profile.businessName || profile.companyName || profile.buyerContactPerson || ""
  ).trim();
  if (!name) return null;

  const location = String(profile.mainLocation || "").trim();
  const buyerRoleLabels = {
    buyer: "Fruit Buyer",
    exporter: "Fruit Exporter",
    "commission-agent": "Fruit Commission Agent",
    commission_agent: "Fruit Commission Agent",
    "cold-storage": "Cold Storage Business",
    cold_storage: "Cold Storage Business",
  };
  const roleLabel = role === "grower"
    ? "Fruit Grower"
    : buyerRoleLabels[String(profile.businessType || "").toLowerCase()] || "Fruit Buyer";
  const routePath = `/${role === "grower" ? "growers" : "buyers"}/${slug}`;
  const canonical = `${SITE_URL}${routePath}`;
  const title = `${name} – ${roleLabel}${location ? ` in ${location}` : ""} | eFruitMandi`;
  const description = role === "grower"
    ? `View the public fruit grower profile for ${name}${location ? ` in ${location}` : ""} on eFruitMandi.`
    : `View the public ${roleLabel.toLowerCase()} profile for ${name}${location ? ` in ${location}` : ""} on eFruitMandi.`;
  const logoImage = normalizePublicImage(
    profile.logoUrl || profile.profileImage || profile.profilePic || profile.avatar || profile.avatarUrl || profile.photoURL
  );
  const bannerImage = normalizePublicImage(profile.bannerUrl);
  const image = buildProfileShareImage(bannerImage, logoImage);
  const address = profile.district || profile.state
    ? {
        "@type": "PostalAddress",
        ...(profile.district ? { addressLocality: profile.district } : {}),
        ...(profile.state ? { addressRegion: profile.state } : {}),
      }
    : null;

  return {
    path: routePath,
    slug,
    role,
    name,
    location,
    title,
    description,
    image,
    profilePageSchema: {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      "@id": `${canonical}#webpage`,
      url: canonical,
      name: title,
      description,
      isPartOf: { "@id": WEBSITE_ID },
      publisher: { "@id": ORGANIZATION_ID },
      mainEntity: { "@id": `${canonical}#${role === "grower" ? "business" : "organization"}` },
    },
    businessSchema: {
      "@context": "https://schema.org",
      "@type": role === "grower" ? "LocalBusiness" : "Organization",
      "@id": `${canonical}#${role === "grower" ? "business" : "organization"}`,
      name,
      url: canonical,
      description,
      mainEntityOfPage: { "@id": `${canonical}#webpage` },
      ...(image ? { image } : {}),
      ...(address ? { address } : {}),
      ...(location ? { areaServed: location } : {}),
    },
    breadcrumbSchema: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        {
          "@type": "ListItem",
          position: 2,
          name: role === "grower" ? "Growers" : "Buyers",
          item: `${SITE_URL}/${role === "grower" ? "growers" : "buyers"}`,
        },
        { "@type": "ListItem", position: 3, name, item: canonical },
      ],
    },
  };
}

function cleanMetadataText(value = "", maxLength = 180) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function getPublicLotStatus(lot = {}) {
  if (lot.completedDeal || lot.marketplaceLifecycle?.status === "completed") return "Completed";
  const status = cleanMetadataText(lot.status, 40).toUpperCase();
  if (status === "SOLD") return "Sold";
  if (status === "EXPIRED") return "Expired";
  if (["ACTIVE", "IN_AUCTION"].includes(status)) return "Active";
  if (["QUOTE_ACCEPTED", "DEAL_CONFIRMED", "ENDED", "COMPLETED"].includes(status)) return "Completed";
  return status ? status.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Available";
}

function getPublicLotQuantity(lot = {}) {
  const quantity = Number(lot.quantity);
  if (Number.isFinite(quantity) && quantity > 0) {
    return `${quantity.toLocaleString("en-IN")} ${cleanMetadataText(lot.unit, 30) || "boxes"}`;
  }
  const weight = Number(lot.totalWeightKg);
  return Number.isFinite(weight) && weight > 0 ? `${weight.toLocaleString("en-IN")} kg` : "";
}

function getPublicLotMeta(lot) {
  if (!lot || typeof lot !== "object") return null;
  const id = String(lot._id || lot.id || "").toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(id)) return null;

  const fruitName = cleanMetadataText(lot.fruitName || lot.name || lot.title || lot.category, 80);
  if (!fruitName) return null;
  const variety = cleanMetadataText(lot.variety || lot.fruitVariety, 80);
  const displayName = variety && !fruitName.toLowerCase().includes(variety.toLowerCase())
    ? `${variety} ${fruitName}`
    : fruitName;
  const location = cleanMetadataText(
    [lot.district, lot.state].filter(Boolean).join(", ") ||
      (typeof lot.location === "string" ? lot.location : [lot.location?.district, lot.location?.state].filter(Boolean).join(", ")),
    120
  );
  const quantity = getPublicLotQuantity(lot);
  const status = getPublicLotStatus(lot);
  const path = `/lots/${id}`;
  const h1 = `${displayName} Fruit Lot${location ? ` in ${location}` : ""}`;
  const qualifiers = [location, quantity].filter(Boolean).join(" - ");
  const title = `${displayName} Lot${qualifiers ? ` - ${qualifiers}` : ""} | eFruitMandi`;
  const description = [
    `${displayName} fruit lot${location ? ` in ${location}` : ""}.`,
    quantity ? `Quantity: ${quantity}.` : "",
    status ? `Status: ${status}.` : "",
  ].filter(Boolean).join(" ");
  const image = normalizePublicImage(
    lot.imageUrl || lot.productImage || lot.images?.[0] || lot.productImages?.[0]
  );
  return { path, h1, title, description, status, image };
}

function prerenderPublicProfile(baseHtml, meta) {
  const withHead = replaceProfileHeadTags(baseHtml, meta);
  const withFallback = replaceRootContent(withHead, renderPublicProfileFallback(meta));
  const outputPath = outputPathForRoute(meta.path);
  const resolvedOutputPath = path.resolve(outputPath);
  const resolvedBuildDir = `${path.resolve(buildDir)}${path.sep}`;
  if (!resolvedOutputPath.startsWith(resolvedBuildDir)) {
    throw new Error("Unsafe public profile output path");
  }
  fs.mkdirSync(path.dirname(resolvedOutputPath), { recursive: true });
  fs.writeFileSync(resolvedOutputPath, withFallback, "utf8");
  console.log(`prerender-seo: generated ${path.relative(buildDir, resolvedOutputPath).replace(/\\/g, "/")}`);
}

function getPublicDirectoryEntry(profile, role) {
  if (!profile || typeof profile !== "object") return null;
  const name = String(
    role === "grower"
      ? profile.orchardName || profile.companyName || ""
      : profile.businessName || profile.companyName || profile.buyerContactPerson || ""
  ).trim();
  if (!name) return null;

  const slug = String(profile.slug || "").trim().toLowerCase();
  const id = String(profile._id || profile.id || profile.userId || "").trim();
  const hasSafeSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !slug.includes("..");
  const path = hasSafeSlug
    ? `/${role === "grower" ? "growers" : "buyers"}/${slug}`
    : /^[a-f0-9]{24}$/i.test(id)
      ? `/profiles/${role}/${id}`
      : "";
  if (!path) return null;

  return { name, path, location: String(profile.mainLocation || "").trim() };
}

function getPublicDirectoryMeta(profiles, role) {
  const isGrower = role === "grower";
  const path = isGrower ? "/growers" : "/buyers";
  const h1 = isGrower ? "Fruit Growers and Orchards" : "Fruit Buyers and Traders";
  const title = isGrower
    ? "Fruit Growers and Orchards in India | eFruitMandi"
    : "Fruit Buyers and Traders in India | eFruitMandi";
  const description = isGrower
    ? "Discover public fruit growers, orchards and farms listed on eFruitMandi. Explore grower profiles, locations and available fruit lots across India."
    : "Discover public fruit buyers, traders and sourcing businesses listed on eFruitMandi. Explore buyer profiles and fruit sourcing activity across India.";
  const introduction = isGrower
    ? "Explore public orchard and grower profiles listed on eFruitMandi, including their public locations and marketplace activity."
    : "Explore public buyer, trader and sourcing-business profiles listed on eFruitMandi.";
  const seen = new Set();
  const entries = profiles.map((profile) => getPublicDirectoryEntry(profile, role)).filter((entry) => {
    if (!entry || seen.has(entry.path)) return false;
    seen.add(entry.path);
    return true;
  });
  const canonical = `${SITE_URL}${path}`;
  const schemas = [
    buildCollectionPageSchema(canonical, h1, description),
    ...(entries.length
      ? [{
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: entries.map((entry, index) => ({
            "@type": "ListItem",
            position: index + 1,
            url: `${SITE_URL}${entry.path}`,
            name: entry.name,
          })),
        }]
      : []),
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: isGrower ? "Growers" : "Buyers", item: canonical },
      ],
    },
  ];

  return { path, role, h1, title, description, introduction, profiles: entries, schemas, noIndex: entries.length === 0, image: "" };
}

function prerenderPublicDirectory(baseHtml, profiles, role) {
  const meta = getPublicDirectoryMeta(profiles, role);
  prerenderPublicDirectoryMeta(baseHtml, meta);
}

function prerenderPublicDirectoryMeta(baseHtml, meta) {
  const withHead = replaceProfileHeadTags(baseHtml, meta);
  const withFallback = replaceRootContent(withHead, renderPublicDirectoryFallback(meta));
  const outputPath = outputPathForRoute(meta.path);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, withFallback, "utf8");
  console.log(`prerender-seo: generated ${path.relative(buildDir, outputPath).replace(/\\/g, "/")}`);
}

function slugifyPublicLocation(value = "") {
  return String(value || "").trim().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

function getPublicLocationMetas(profiles, role) {
  const basePath = role === "grower" ? "/growers" : "/buyers";
  const roleHeading = role === "grower" ? "Fruit Growers and Orchards" : "Fruit Buyers and Traders";
  const states = new Map();
  profiles.forEach((profile) => {
    const stateName = String(profile.state || "").trim();
    const districtName = String(profile.district || "").trim();
    const stateSlug = slugifyPublicLocation(stateName);
    if (!stateSlug) return;
    const stateIdentity = stateName.toLocaleLowerCase("en-IN").replace(/\s+/g, " ");
    const state = states.get(stateSlug) || { name: stateName, identity: stateIdentity, slug: stateSlug, profiles: [], districts: new Map(), ambiguous: false };
    if (state.identity !== stateIdentity) state.ambiguous = true;
    state.profiles.push(profile);
    if (districtName) {
      const districtSlug = slugifyPublicLocation(districtName);
      if (districtSlug) {
        const districtIdentity = districtName.toLocaleLowerCase("en-IN").replace(/\s+/g, " ");
        const district = state.districts.get(districtSlug) || { name: districtName, identity: districtIdentity, slug: districtSlug, profiles: [], ambiguous: false };
        if (district.identity !== districtIdentity) district.ambiguous = true;
        district.profiles.push(profile);
        state.districts.set(districtSlug, district);
      }
    }
    states.set(stateSlug, state);
  });

  const metas = [];
  states.forEach((state) => {
    if (state.ambiguous || state.profiles.length < PUBLIC_LOCATION_MIN_PROFILES) return;
    const statePath = `${basePath}/state/${state.slug}`;
    const eligibleDistricts = Array.from(state.districts.values()).filter((district) => !district.ambiguous && district.profiles.length >= PUBLIC_LOCATION_MIN_PROFILES);
    metas.push(buildPublicLocationMeta(state.profiles, role, statePath, state.name, roleHeading, [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: role === "grower" ? "Growers" : "Buyers", item: `${SITE_URL}${basePath}` },
      { "@type": "ListItem", position: 3, name: state.name, item: `${SITE_URL}${statePath}` },
    ], eligibleDistricts.map((district) => ({ name: district.name, path: `${statePath}/district/${district.slug}` }))));

    eligibleDistricts.forEach((district) => {
      const districtPath = `${statePath}/district/${district.slug}`;
      metas.push(buildPublicLocationMeta(district.profiles, role, districtPath, `${district.name}, ${state.name}`, roleHeading, [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: role === "grower" ? "Growers" : "Buyers", item: `${SITE_URL}${basePath}` },
        { "@type": "ListItem", position: 3, name: state.name, item: `${SITE_URL}${statePath}` },
        { "@type": "ListItem", position: 4, name: district.name, item: `${SITE_URL}${districtPath}` },
      ], [], { name: `View all profiles in ${state.name}`, path: statePath }));
    });
  });
  return metas;
}

function buildPublicLocationMeta(profiles, role, routePath, locationName, roleHeading, breadcrumbs, locationLinks = [], parentLink = null) {
  const entries = profiles.map((profile) => getPublicDirectoryEntry(profile, role)).filter(Boolean);
  const description = role === "grower"
    ? `Discover public fruit grower, orchard and farm profiles listed on eFruitMandi in ${locationName}.`
    : `Discover public fruit buyer, trader and sourcing-business profiles listed on eFruitMandi in ${locationName}.`;
  const canonical = `${SITE_URL}${routePath}`;
  return {
    path: routePath, role, h1: `${roleHeading} in ${locationName}`, title: `${roleHeading} in ${locationName} | eFruitMandi`, description,
    introduction: description, profiles: entries, locationLinks, parentLink, image: "", noIndex: false,
    schemas: [
      buildCollectionPageSchema(canonical, `${roleHeading} in ${locationName}`, description),
      { "@context": "https://schema.org", "@type": "ItemList", itemListElement: entries.map((entry, index) => ({ "@type": "ListItem", position: index + 1, name: entry.name, url: `${SITE_URL}${entry.path}` })) },
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: breadcrumbs },
    ],
  };
}

async function fetchPublicProfiles(role) {
  const endpoint = `${API_BASE_URL}/user/public-profiles?role=${role}&limit=all`;
  const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload?.profiles)) throw new Error("Invalid public profiles response");
  return payload.profiles;
}

async function fetchPublicFruitDiscovery() {
  const response = await fetch(`${API_BASE_URL}/user/public-fruit-discovery`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload?.fruits)) throw new Error("Invalid public fruit discovery response");
  return payload;
}

async function fetchAvailableMandiSlugs() {
  const response = await fetch(`${API_BASE_URL}/mandi-rates/available-fruits`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload?.slugs)) throw new Error("Invalid mandi availability response");
  return payload.slugs;
}

function getFruitPrerenderMetas(discovery) {
  const metas = [];
  const makeMeta = (path, h1, description, links) => ({
    path, h1, title: `${h1} | eFruitMandi`, description, introduction: description, image: "", noIndex: false,
    profiles: links.map((link) => ({ name: link.name, path: link.path, location: "" })),
    schemas: [
      buildCollectionPageSchema(`${SITE_URL}${path}`, h1, description),
      ...(links.length ? [{ "@context": "https://schema.org", "@type": "ItemList", itemListElement: links.map((link, index) => ({ "@type": "ListItem", position: index + 1, name: link.name, url: `${SITE_URL}${link.path}` })) }] : []),
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` }, { "@type": "ListItem", position: 2, name: "Fruits", item: `${SITE_URL}/fruits` }] },
    ],
  });
  const safeSlug = (slug) => typeof slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  const fruits = (Array.isArray(discovery?.fruits) ? discovery.fruits : []).filter((fruit) => safeSlug(fruit?.slug));
  const replacements = fruits.filter((fruit) => fruit.slug === "avocado" || getFruitLotCategories().some((entry) => entry.slug === fruit.slug));
  if (replacements.length) metas.push(makeMeta("/fruits", "Fruits Traded on eFruitMandi", "Explore fruits publicly listed on eFruitMandi. Discover fruit lots, eligible growers, orchards, buyers and traders across India.", replacements.map((fruit) => ({ name: fruit.name, path: publicFruitLandingPath(fruit.slug) }))));
  fruits.forEach((fruit) => {
    [["grower", "Growers and Orchards"], ["buyer", "Buyers and Traders"]].forEach(([role, label]) => {
      const profiles = fruit[`${role}s`] || [];
      if (profiles.length >= 2) metas.push(makeMeta(`/fruits/${fruit.slug}/${role}s`, `${fruit.name} ${label}`, `Explore eligible public ${fruit.name} ${role}s on eFruitMandi.`, profiles.map((profile) => ({ name: profile.companyName, path: getPublicDirectoryEntry(profile, role)?.path })).filter((item) => item.path)));
      const locationGroups = new Map();
      profiles.forEach((profile) => {
        const stateSlug = slugifyPublicLocation(profile.state);
        const districtSlug = slugifyPublicLocation(profile.district);
        if (!stateSlug) return;
        const statePath = `/fruits/${fruit.slug}/${role}s/state/${stateSlug}`;
        const state = locationGroups.get(statePath) || { name: profile.state, profiles: [] };
        state.profiles.push(profile); locationGroups.set(statePath, state);
        if (districtSlug) {
          const districtPath = `${statePath}/district/${districtSlug}`;
          const district = locationGroups.get(districtPath) || { name: `${profile.district}, ${profile.state}`, profiles: [] };
          district.profiles.push(profile); locationGroups.set(districtPath, district);
        }
      });
      locationGroups.forEach((group, routePath) => {
        if (group.profiles.length >= 2) metas.push(makeMeta(routePath, `${fruit.name} ${label} in ${group.name}`, `Explore eligible public ${fruit.name} ${role}s in ${group.name} on eFruitMandi.`, group.profiles.map((profile) => ({ name: profile.companyName, path: getPublicDirectoryEntry(profile, role)?.path })).filter((item) => item.path)));
      });
    });
    (fruit.varieties || []).filter((variety) => safeSlug(variety?.slug)).forEach((variety) => {
      if (variety.lotCount >= 2) metas.push(makeMeta(`/fruits/${fruit.slug}/varieties/${variety.slug}`, `${variety.name} ${fruit.name}`, `Explore public ${variety.name} ${fruit.name} marketplace activity on eFruitMandi.`, []));
      [["grower", "Growers"], ["buyer", "Buyers"]].forEach(([role, label]) => {
        const profiles = variety[`${role}s`] || [];
        if (profiles.length >= 2) metas.push(makeMeta(`/fruits/${fruit.slug}/varieties/${variety.slug}/${role}s`, `${variety.name} ${fruit.name} ${label}`, `Explore eligible public ${variety.name} ${fruit.name} ${role}s on eFruitMandi.`, profiles.map((profile) => ({ name: profile.companyName, path: getPublicDirectoryEntry(profile, role)?.path })).filter((item) => item.path)));
      });
    });
  });
  return metas;
}

async function prerenderPublicProfiles(baseHtml) {
  const writtenRoutes = new Set();
  for (const role of ["grower", "buyer"]) {
    let profiles;
    try {
      profiles = await fetchPublicProfiles(role);
    } catch (error) {
      throw new Error(`Could not prerender ${role} profiles: ${error.message || "public API unavailable"}`);
    }

    try {
      prerenderPublicDirectory(baseHtml, profiles, role);
    } catch (error) {
      throw new Error(`Could not write /${role === "grower" ? "growers" : "buyers"}: ${error.message || "write failed"}`);
    }

    getPublicLocationMetas(profiles, role).forEach((meta) => {
      try {
        prerenderPublicDirectoryMeta(baseHtml, meta);
      } catch (error) {
        throw new Error(`Could not write ${meta.path}: ${error.message || "write failed"}`);
      }
    });

    for (const profile of profiles) {
      const meta = getPublicProfileMeta(profile, role);
      if (!meta) {
        console.warn(`prerender-seo: skipped invalid ${role} profile`);
        continue;
      }
      if (writtenRoutes.has(meta.path)) {
        console.warn(`prerender-seo: skipped duplicate route ${meta.path}`);
        continue;
      }

      try {
        // Individual profiles use the existing renderer at request time so new
        // or removed public profiles do not wait for a frontend rebuild.
        writtenRoutes.add(meta.path);
      } catch (error) {
        throw new Error(`Could not write ${meta.path}: ${error.message || "write failed"}`);
      }
    }
  }
  const discovery = await fetchPublicFruitDiscovery();
  getFruitPrerenderMetas(discovery).forEach((meta) => prerenderPublicDirectoryMeta(baseHtml, meta));
}

function renderNotFoundPage(baseHtml, { lot = false, temporary = false } = {}) {
  const heading = temporary ? (lot ? "Fruit Lot Temporarily Unavailable" : "Page Temporarily Unavailable") : lot ? "Fruit Lot Not Found" : "Page Not Found";
  const description = temporary
    ? "Public page details are temporarily unavailable. Please try again shortly."
    : lot ? "The requested eFruitMandi fruit lot could not be found or is no longer available."
      : "The requested eFruitMandi page could not be found or is no longer publicly available.";
  let html = replaceHeadTags(baseHtml, {
    path: "/404",
    title: `${heading} | eFruitMandi`,
    description,
    robots: "noindex,follow",
  });
  html = removeHeadTag(html, /<link\s+(?=[^>]*\brel=["']canonical["'])[^>]*>\s*/gi);
  html = removeHeadTag(html, /<meta\s+(?=[^>]*\bproperty=["']og:url["'])[^>]*>\s*/gi);
  const errorContent = `      <main style="background:#f7fff4;color:#123;padding:32px;font-family:Arial,sans-serif;line-height:1.6;text-align:center">
        <h1>${heading}</h1>
        <p>${description}</p>
        <p><a href="/auctions">Browse public fruit lots</a> | <a href="/growers">Browse growers</a> | <a href="/buyers">Browse buyers</a></p>
      </main>`;
  html = replaceRootContent(html, errorContent);
  // Error documents preserve their status/content rather than booting loading SEO.
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>\s*/gi, "");
  html = html.replace(/<body\b[^>]*>[\s\S]*?<\/body>/i, `<body><div id="root">${errorContent}</div></body>`);
  return html;
}

async function validateFruitRedirects(outputDir) {
  const { FRUIT_ENTITIES } = await import("../../../packages/shared-config/fruitSearch.mjs");
  const { inspectHtml, validateIndexable } = require("./validate-seo.cjs");
  const fruitLotDestinations = FRUIT_ENTITIES.filter(({ slug }) => slug !== "avocado");
  for (const { slug } of fruitLotDestinations) {
    const html = fs.readFileSync(path.join(outputDir, "fruit-lots", slug, "index.html"), "utf8");
    const errors = validateIndexable({ url: `${SITE_URL}/fruit-lots/${slug}`, status: 200, meta: inspectHtml(html) });
    if (errors.length) throw new Error(`Invalid fruit redirect destination ${slug}: ${errors.join(", ")}`);
  }
  return fruitLotDestinations.length;
}

async function prerenderAll() {
  // Build validation stays strict; runtime imports never parse fruit source text.
  const routes = getRoutes();
  if (!fs.existsSync(indexPath)) throw new Error("Run vite build before prerender-seo.");
  // Static files outrank Vercel rewrites. Never publish stale lot snapshots.
  for (const route of ["lots", "delivery", "growers", "buyers", "fruits", "mandi-rates", "search"]) {
    if (fs.existsSync(path.join(buildDir, route))) throw new Error(`Stale ${route} output: run a clean vite build before prerender-seo.`);
  }
  const baseHtml = synchronizeHomepageSchema(fs.readFileSync(indexPath, "utf8"));
  fs.writeFileSync(indexPath, baseHtml, "utf8");
  fs.writeFileSync(path.join(buildDir, "404.html"), renderNotFoundPage(baseHtml), "utf8");

  const editorialRoutes = await getEditorialRoutes();
  const allRoutes = [...routes.filter((route) => !editorialRoutes.some((page) => page.path === route.path)), ...editorialRoutes];
  allRoutes.forEach((route) => {
    // These HTTP routes must never be shadowed by stale static snapshots.
    if (route.mandiFruit || route.path === "/search") return;
    prerenderRoute(baseHtml, route);
  });

  // Validate the exact canonical manifest used by runtime redirects, independently
  // of which category URLs the live sitemap currently advertises.
  await validateFruitRedirects(buildDir);
  await prerenderPublicProfiles(baseHtml);
  // Check the existing backend sitemap against this exact generated build.
  const sitemapResponse = await fetch(API_BASE_URL.replace(/\/api$/, "") + "/sitemap.xml");
  if (!sitemapResponse.ok) throw new Error("Sitemap HTTP " + sitemapResponse.status);
  const sitemapXml = await sitemapResponse.text();
  const { validateBuild, loadDynamicPublicPages } = require("./validate-seo-build.cjs");
  const dynamicPages = await loadDynamicPublicPages(sitemapXml, baseHtml);
  const count = validateBuild(buildDir, sitemapXml,
    JSON.parse(fs.readFileSync(path.join(appRoot, "vercel.json"), "utf8")),
    fs.readFileSync(path.join(buildDir, "robots.txt"), "utf8"), dynamicPages);
  console.log("prerender-seo: validated " + count + " sitemap URLs against generated HTML");
}

module.exports = { fetchAvailableMandiSlugs, fetchPublicFruitDiscovery, fetchPublicProfiles, getEditorialRoutes, getPublicFruitHubData, getPublicFruitHubMeta, renderPublicFruitHubFallback, renderNotFoundPage, staticRoutes, getFruitLotRoutes, getMandiFruit, buildHomepageSchema, replaceHeadTags, replaceProfileHeadTags, replaceRootContent, getPublicProfileMeta, getPublicDirectoryMeta, getPublicLocationMetas, getFruitPrerenderMetas, getPublicLotMeta, renderFallback, renderPublicProfileFallback, renderPublicDirectoryFallback, renderPublicLotFallback, prerenderAll };
Object.defineProperty(module.exports, "routes", { enumerable: true, get: getRoutes });
module.exports.API_BASE_URL = API_BASE_URL;
module.exports.getPublicMandiMeta = getPublicMandiMeta;
module.exports.renderPublicMandiFallback = renderPublicMandiFallback;
module.exports.validateFruitRedirects = validateFruitRedirects;
if (require.main === module) prerenderAll().catch((error) => {
  console.error(`prerender-seo: generation failed (${error.message || "unexpected error"})`);
  process.exitCode = 1;
});
