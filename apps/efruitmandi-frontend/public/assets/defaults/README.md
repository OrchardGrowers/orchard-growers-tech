# Public profile display defaults

This folder contains fallback profile banners and logos used by the public profile image component when uploaded profile media is absent or fails to load. The file paths are defined in [src/utils/profileMedia.js](../../../src/utils/profileMedia.js), and fallback rendering is handled by [SafeProfileImage.js](../../../src/components/SafeProfileImage.js).

- grower-profile-banner.webp and grower-profile-logo.svg are the grower display fallbacks.
- buyer-profile-banner.webp and buyer-profile-logo.svg are the buyer display fallbacks.

These assets are interface defaults. Do not save their URLs as a user's uploaded profile media or use them to imply an individual profile identity or verification status.
