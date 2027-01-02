# Island Ledger — Hawaii Trip

Responsive expense tracker deployed on GitHub Pages with a dedicated Supabase database and an iPhone Home Screen app icon.

## Open the app

https://davydoung.github.io/Hawaii-trip-/

The base website works in local mode until a private trip link is connected. The owner and friends have different links. The public website repository contains only the public Supabase project URL and publishable key, never the owner or viewer capability.

1. Open your private **owner link** in Safari, or copy it into **Connect trip** on another device, including the Home Screen app.
2. If you entered expenses before connecting, select **Import saved expenses** on that device. Duplicate expense IDs are skipped; existing cloud entries remain intact and the original local copy is retained.
3. Share only the **Friends' live link** shown in Share trip (read-only for expenses; photo uploads allowed). The owner link allows editing and must remain private.
4. Connected devices pull updated expenses automatically about every 5 seconds while the page is visible and online. The app confirms cloud edits before showing them as saved.
5. In Safari, use Share → Add to Home Screen → Open as Web App → Add.

## Database

`schema.sql` contains the dedicated database schema. It is not necessary to run it again for the deployed project. The private table has RLS, no public table access, and token-checked private functions invoked by narrowly granted public RPC wrappers. Only the database administrator can provision a new trip room. The two 256-bit capability tokens are stored as SHA-256 hashes in the private database. Revision checks guard against stale concurrent writes. The owner and viewer links are credentials; anyone who obtains either has the corresponding access. This is link-based access, not end-to-end encryption or email-based authentication. Monitor the provider's free-plan limits, and don't store payment card details or credentials in expense notes.

## Test

Run `node tests/app.test.cjs` to exercise local persistence, mocked cloud connect/import, multiple owner devices, read-only friend access, and polling. The database RPC permissions and stale-write behavior were also tested in the dedicated project.

## Payer summary

The Paid by summary groups recorded expenses by person, ignores letter-case and extra spaces when matching names, shows each person's total, expense count and share of spending, and lists expenses without a payer under Not specified. Tap a person to filter matching transactions, or export the contribution summary as CSV. Amounts reflect actual payments, not split balances or debt.

## Equal expense split

The Split expenses card divides all trip spending equally among the selected participants (by default all named payers). Edit people to include someone who paid nothing, or to exclude a payer who should be reimbursed but isn't sharing the costs. Balances and suggested transfers use integer cents, assign remainder cents deterministically, and are recalculated after every edit. Expenses with an unspecified payer block final balances until assigned. The CSV export includes balances and suggested payments; the app never initiates money transfers. Saved participants are part of the same cloud trip and are shared with read-only viewers.

## Trip photo gallery

Owners and friends with the existing shared trip link can upload up to 20 photos at a time and view grouped albums. Only the owner can remove images or modify expenses. Anyone who holds the shared link can contribute photos. New photos are saved at full original pixel resolution (high-quality JPEG without EXIF by default, or the exact selected original file with metadata when chosen), with a separate JPEG preview (maximum 1600 px and 650 KB). Owners and friends can download the full-resolution image; legacy photos download their stored preview. Files up to 50 MB are uploaded directly with time-limited signed upload URLs. The private original bucket and the preview bucket share a conservative 850 MB best-effort storage guard on the existing free project. The gallery supports up to 1,000 photos within the project's available storage quota. The private Supabase bucket stores photos separately from the expense database. The edge function uses the same trip capability checks as the ledger, returns short-lived signed URLs, and keeps administrative credentials server-side. Gallery updates poll approximately every 15 seconds while visible. See `supabase/gallery-originals.sql`, `supabase/gallery-storage.sql` and `supabase/functions/island-gallery/index.ts` for the backend source.

### Photo place picker

The photo upload form includes an offline curated directory of 883 place-name entries across Oahu, Maui, the Big Island, Kauai, Molokai, and Lanai. Browse by island and category or search using names without Hawaiian diacritics; existing albums appear first, and a custom or unknown location remains available. Directory entries identify photo locations, not access, opening hours, or recommendations. Based on common Hawaii destinations, including the [Hawaii Tourism Authority visitor guide](https://www.gohawaii.com/islands) and [Hawaii Division of State Parks](https://dlnr.hawaii.gov/dsp/parks/). No external place API or location permissions are required. The catalog is intentionally not exhaustive and can be extended in `places.js`.

### Camera and automatic location

Choose **Take photo** to open the device camera (where supported), or add files from the photo library. Selected files accumulate in a queue of up to 20. The default location mode reads JPEG, TIFF, PNG eXIf and compatible HEIF/HEIC GPS metadata on the device, before JPEG resizing. Each file can be assigned to a different approximate nearby landmark. Suggestions come from 200 coordinate records adapted from [Honest Hawaiʻi, honesthawaii.com, checked 2026-12-09](https://honesthawaii.com/data), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the extracted names and coordinates are in `photo-coordinates.js`, with some names aligned to the existing directory. Coordinates represent approximate stops/parking locations, not exact boundaries. A default suggestion is chosen only within 1 km; alternatives within 2.5 km are offered for confirmation, and unmatched photos use Unknown location or a manually selected name. For new camera photos without a usable match, the optional current-location button requests browser consent. Raw GPS coordinates are not sent to external geocoders. The default full-resolution JPEG strips embedded camera metadata; the Original file option intentionally preserves embedded metadata and makes it available to anyone with the trip link. Browser camera availability and preservation of GPS metadata vary by device.

### In-app camera controls

**Take photo** opens an on-device live video preview (requires HTTPS and camera permission; audio is never requested). The camera preserves the full video frame without a portrait filter. Brightness, contrast and warmth affect both preview and captured image. Camera switching uses the device-facing preference, and the torch button is shown only when the active camera reports torch support. The captured photo preserves the available video-stream resolution (not necessarily the full camera sensor resolution); use Phone camera or the photo library for highest native quality. The captured photo is added to the same existing photo queue and follows the same location and upload flow. Closing, backgrounding or switching the camera releases its media tracks. The Phone camera fallback uses native file capture if in-app camera is unsupported; native photos can also be taken with the iPhone Camera app and selected from the library. No camera frames leave the device until the user takes a photo and explicitly uploads it.

Run `node tests/camera.test.cjs` for the camera control and lifecycle tests. If `@napi-rs/canvas` is available locally, the test also verifies actual pixel lighting effects and the captured JPEG aspect ratio.

### Browse photos full-screen

Open any photo in the gallery and swipe left to see the following photo or right to see the preceding photo. Previous/Next buttons and left/right keyboard arrows are also available, with a photo-position counter. Navigation stays within the currently opened place folder and stops at its first and last photo. Gallery folders are collapsed by default, including existing photos, and can be expanded individually or all at once. Folder matching ignores case, whitespace, Hawaiian apostrophes and diacritics. The open/closed state stays intact through live refresh while the app is open. Photo-upload and owner-only delete permissions are unchanged.


### Explore nearby

Tap **Nearby** and **Use my location** (or pick a starting landmark manually). The app uses an on-device Haversine distance calculation to show curated destinations within a 30-mile straight-line radius, sorted nearest first. Activity categories and island filters help narrow the results. The default is the nearest island; other islands within the radius can be displayed via the island filter. Directions link to Google Maps using only a public destination coordinate, never the user's origin or trip token. No location is stored, uploaded, or shared. Location access is requested only after the user taps the GPS button.

180 activity suggestions across six Hawaiian islands use the existing approximate coordinate dataset adapted from Honest Hawaiʻi (CC BY 4.0); suggestions are original descriptions informed by the Hawaii Tourism Authority visitor guide and public state/national park resources. This is a curated guide, not a real-time business catalog or access/safety/booking feed. Verify closures, reservations, hours, weather, and ocean conditions before travel.
