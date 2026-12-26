# Location and food photography

## Configuration

Vercel frontend: VITE_GOOGLE_MAPS_API_KEY (public, restrict HTTP referrers to the actual frontend domains and API access to Maps JavaScript and Places New). VITE_GOOGLE_MAP_ID is optional; the SDK demo map ID supports development markers when no custom map is configured.

Render backend: GOOGLE_MAPS_SERVER_API_KEY (server only, Geocoding and Routes APIs). Existing project API enablement and billing must allow those services. No cloud billing or Sarathi settings are changed by this application. Authentication, API denial, network failure and missing keys preserve manual address entry, list discovery and approximate estimates. Google Places are used for addresses, never as a replacement restaurant dataset.

## Location behavior

GPS permission is requested only after the user chooses it. Search, map clicks and dragging select a draft; only Confirm delivery location persists it. Address records belong to the authenticated user. Home/Work/Other labels, apartment, landmark and postal code are supported. Only six catalogue cities and pins within 65 km of their centre are accepted. A city-centre fallback is labelled approximate. Selecting a new address increments cart version so an old preview cannot be placed.

Google-derived addresses are refreshed with server geocoding on confirmation and expire after 29 days. Profile and order address/coordinate content is purged on startup and every ten minutes; profile reads also suppress expired location content. User-entered and GPS-only locations are user data. Re-select an expired Google location to refresh it. This conservative retention follows the [Geocoding policies](https://developers.google.com/maps/documentation/geocoding/policies). Place IDs could be kept longer but this implementation deletes the associated address row.

Routes use official restaurant coordinates and confirmed delivery coordinates; orders retain their original confirmed destination until location-content expiry. Google road distance and duration are requested with a minimal field mask, never persisted or cached, and deduplicated only while requests are in flight, following [Routes policies](https://developers.google.com/maps/documentation/routes/policies). Preparation time is added for cart ETA. No route response means an explicitly approximate Haversine estimate, without a fabricated road polyline. Routes on Google maps show Google attribution. There is no fake driver location. Order status comes from the existing backend simulation.

Assessment-token users keep the original deterministic calculation and bypass checkout route calls. Images and maps are outside the eight mandatory commerce/MCP operations and cannot prevent catalogue or evaluation execution.

## Food images

Production IMAGE_PROVIDER defaults to commons. The resolver queries Commons metadata, requires relevant dish-name words and a compatible dietary variant, validates a CC0/Public domain/CC BY/CC BY-SA license, and retains source, creator, license URL and representative-photo status. Metadata HTML is stripped. Only Commons file-description and upload hosts are accepted. The UI uses lazy responsive images, per-image credits and an aggregate credits footer covering compact photos in categories, carts, previews and order history.

The source is [Commons machine-readable metadata](https://commons.wikimedia.org/wiki/Commons:Machine-readable_data). Each photograph has its own licensing obligations; see [Commons reuse guidance](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia). Attribution refers to the actual resolved image. Food pictures do not establish ingredients or allergy safety.

A checked-in index contains only public source/license metadata for 34 individually verified representative photos, with verification timestamps. It is considered fresh for IMAGE_CACHE_HOURS, then the resolver queries Commons again. Refresh it using `node --import tsx scripts/refresh-photo-metadata.mjs` (metadata only). This protects initial photo loading against intermittent empty Commons search responses. It is not the official dataset and contains no official IDs or image binaries.

Mongo ImageCache stores URLs/metadata, with a seven-day positive TTL and fifteen-minute negative TTL. Normalized name + veg type + provider keys reuse photos across all 3,000 official dishes and portion variants. The resolver serializes provider calls with 350 ms spacing, deduplicates in-flight requests, uses eight-second timeouts and respects bounded 429 retries. Browser batches at most eight dish IDs and deduplicates pending requests. No bulk image binaries or official data are committed. Unverified and broken photos use a neutral icon instead of misleading food.

MEALDB_API_KEY=1 is for development/education. Production IMAGE_PROVIDER=mealdb requires a non-test authorized key and MEALDB_PRODUCTION_AUTHORIZED=true. Public production defaults to Commons; the user's existing test key is not treated as a production license. See [TheMealDB API guide](https://www.themealdb.com/docs_api_guide.php). Provider terms can change and attribution remains visible.

## Current evidence

Local backend: 33 tests passed. Browser: five tests passed, including actual saved-address confirmation, filter reset and 375/768/1280/1920 viewport checks. Commons metadata probe returned HTTP 200 and CC BY-SA 4.0 Masala Dosa photographs. Production-specific Google authorization and photo loading are checked after deployment and recorded separately in the release verification artifact.
