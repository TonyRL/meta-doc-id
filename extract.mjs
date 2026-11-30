import { readFile, writeFile } from 'node:fs/promises';

const SITES = {
    facebook: { baseUrl: 'https://www.facebook.com', pages: ['/', '/login/', '/NASA/', '/NASA/photos', '/Microsoft/reels/', '/groups/613870175328566/'] },
    instagram: { baseUrl: 'https://www.instagram.com', pages: ['/instagram/', '/', '/accounts/login/'] },
};

const HEADERS = {
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9',
    'sec-ch-ua': '"Chromium";v="141", "Google Chrome";v="141", "Not?A_Brand";v="24"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'sec-fetch-user': '?1',
    'upgrade-insecure-requests': '1',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
};
const CONCURRENCY = 16;

export const extractBundleUrls = (html) => [...new Set([...html.matchAll(/https:(?:\\\/|\/)[^"]*?rsrc\.php[^"]*?\.js/g)].map((match) => match[0].replaceAll('\\/', '/')))];

export const extractOperations = (js, site) => {
    const docIds = {};
    for (const [, name, docId] of js.matchAll(new RegExp(`__d\\("([A-Za-z0-9_]+)_${site}RelayOperation",\\[\\],\\(function\\([^)]*\\)\\{[a-z]\\.exports="(\\d+)"\\}\\)`, 'g'))) {
        docIds[name] = docId;
    }
    const providers = {};
    for (const [, name, deps] of js.matchAll(/__d\("([A-Za-z0-9_]+)\.graphql",\[([^\]]*)\]/g)) {
        providers[name] = [...deps.matchAll(/"([A-Za-z0-9_]+)\.relayprovider"/g)].map((match) => match[1]);
    }
    return { docIds, providers };
};

export const buildDocument = (chunks) => {
    const docIds = Object.assign({}, ...chunks.map((chunk) => chunk.docIds));
    const providers = Object.assign({}, ...chunks.map((chunk) => chunk.providers));
    return Object.fromEntries(
        Object.keys(docIds)
            .sort()
            .map((name) => [name, { doc_id: docIds[name], relay_providers: [...(providers[name] ?? [])].sort() }])
    );
};

export const formatChanges = (site, before, after) => {
    const sections = {
        Add: Object.keys(after).filter((name) => !(name in before)),
        Change: Object.keys(after).filter((name) => name in before && JSON.stringify(before[name]) !== JSON.stringify(after[name])),
        Remove: Object.keys(before).filter((name) => !(name in after)),
    };
    const lists = Object.entries(sections)
        .filter(([, names]) => names.length > 0)
        .map(([title, names]) => `#### ${title}\n\n${names.map((name) => `- ${name}`).join('\n')}\n`);
    return lists.length > 0 ? `### ${site[0].toUpperCase()}${site.slice(1)}\n\n${lists.join('\n')}` : '';
};

const fetchText = async (url) => {
    const response = await fetch(url, { headers: HEADERS });
    if (!response.ok) {
        throw new Error(`${response.status} ${url}`);
    }
    return response.text();
};

const mapConcurrent = async (items, fn) => {
    const results = [];
    let next = 0;
    await Promise.all(
        Array.from({ length: CONCURRENCY }, async () => {
            while (next < items.length) {
                const index = next++;
                results[index] = await fn(items[index]);
            }
        })
    );
    return results;
};

const extractSite = async (site, { baseUrl, pages }) => {
    const htmls = await Promise.all(pages.map((page) => fetchText(baseUrl + page)));
    const bundleUrls = [...new Set(htmls.flatMap((html) => extractBundleUrls(html)))];

    const bundles = await mapConcurrent(bundleUrls, fetchText);
    const document = buildDocument(bundles.map((js) => extractOperations(js, site)));
    const count = Object.keys(document).length;
    if (count === 0) {
        throw new Error(`${site}: no operations found`);
    }
    const file = new URL(`${site}.json`, import.meta.url);
    const before = JSON.parse(await readFile(file, 'utf8'));
    await writeFile(file, `${JSON.stringify(document, null, 2)}\n`);

    console.error(`${site}: ${bundleUrls.length} bundles, ${count} operations`);
    return formatChanges(site, before, document);
};

const main = async () => {
    const changes = [];
    for (const [site, config] of Object.entries(SITES)) {
        changes.push(await extractSite(site, config));
    }
    console.log(changes.filter(Boolean).join('\n'));
};

if (process.argv[1] === new URL(import.meta.url).pathname) {
    await main();
}
