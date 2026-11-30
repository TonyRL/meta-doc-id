import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildDocument, extractBundleUrls, extractOperations, formatChanges } from './extract.mjs';

const html = '<script src="https:\\/\\/static.cdninstagram.com\\/rsrc.php\\/v4\\/yg\\/r\\/p9PuiuTW_Aj.js"></script><link href="https://static.cdninstagram.com/rsrc.php/v4/yg/r/p9PuiuTW_Aj.js"><link href="https://static.cdninstagram.com/rsrc.php/v4/yq/r/31hXEs5uzh5.js">';
const js = [
    '__d("PolarisProfilePostsQuery_instagramRelayOperation",[],(function(t,n,r,o,a,i){a.exports="29293769290311411"}),null);',
    '__d("PolarisProfilePostsQuery.graphql",["PolarisProfilePostsQuery_instagramRelayOperation","PolarisShortDramaEnabled.relayprovider","PolarisSEOIsCrawler.relayprovider","relay-runtime"],(function(){}),null);',
    '__d("IGDBlockUserDialogOffMsysMutation_instagramRelayOperation",[],(function(a,b,c,d,e,f){e.exports="28875204315418002"}),null);',
    '__d("ProfileCometAppCollectionPhotosRendererPaginationQuery_facebookRelayOperation",[],(function(a,b,c,d,e,f){e.exports="27028962643386672"}),null);',
].join('');

test('extractBundleUrls unescapes and dedupes', () => {
    assert.deepEqual(extractBundleUrls(html), ['https://static.cdninstagram.com/rsrc.php/v4/yg/r/p9PuiuTW_Aj.js', 'https://static.cdninstagram.com/rsrc.php/v4/yq/r/31hXEs5uzh5.js']);
});

test('extractOperations reads ids and relay providers of one site', () => {
    assert.deepEqual(extractOperations(js, 'instagram'), {
        docIds: { IGDBlockUserDialogOffMsysMutation: '28875204315418002', PolarisProfilePostsQuery: '29293769290311411' },
        providers: { PolarisProfilePostsQuery: ['PolarisShortDramaEnabled', 'PolarisSEOIsCrawler'] },
    });
    assert.deepEqual(extractOperations(js, 'facebook').docIds, { ProfileCometAppCollectionPhotosRendererPaginationQuery: '27028962643386672' });
});

test('buildDocument sorts names and providers', () => {
    const chunks = [extractOperations(js, 'instagram')];
    assert.deepEqual(Object.keys(buildDocument(chunks)), ['IGDBlockUserDialogOffMsysMutation', 'PolarisProfilePostsQuery']);
    assert.deepEqual(buildDocument(chunks).PolarisProfilePostsQuery, { doc_id: '29293769290311411', relay_providers: ['PolarisSEOIsCrawler', 'PolarisShortDramaEnabled'] });
});

test('formatChanges lists added, changed and removed names', () => {
    const before = { Kept: { doc_id: '1', relay_providers: [] }, Changed: { doc_id: '2', relay_providers: [] }, Providers: { doc_id: '3', relay_providers: [] }, Removed: { doc_id: '4', relay_providers: [] } };
    const after = { Kept: { doc_id: '1', relay_providers: [] }, Changed: { doc_id: '20', relay_providers: [] }, Providers: { doc_id: '3', relay_providers: ['A'] }, Added: { doc_id: '5', relay_providers: [] } };
    assert.equal(formatChanges('facebook', before, after), '### Facebook\n\n#### Add\n\n- Added\n\n#### Change\n\n- Changed\n- Providers\n\n#### Remove\n\n- Removed\n');
    assert.equal(formatChanges('instagram', before, { ...before, Added: after.Added }), '### Instagram\n\n#### Add\n\n- Added\n');
    assert.equal(formatChanges('facebook', before, before), '');
});
