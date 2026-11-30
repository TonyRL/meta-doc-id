# meta-doc-id

GraphQL `doc_id` values of the Instagram and Facebook web apps.

Operations in the lists that need a logged-in session (for example, inbox) are not included.

## Data

```json
"PolarisProfilePostsQuery": {
  "doc_id": "29293769290311411",
  "relay_providers": ["PolarisSEOIsCrawler", "..."]
}
```

To use the data, you can send a `POST https://www.instagram.com/api/graphql` or `POST https://www.facebook.com/api/graphql/` with the form fields `fb_api_req_friendly_name`, `variables`, `doc_id`, and `lsd`. Add each relay provider to `variables` as a boolean named `__relay_internal__pv__<provider>relayprovider`. Empty `relay_providers` means the bundles did not contain that data.

## Usage

```
bun extract.mjs    # update instagram.json and facebook.json
bun test
```
