# Photo credits layout correction

The aggregate credits block was a sibling of the main workspace inside `.app-shell`, whose flex direction is horizontal. Once image metadata loaded, that block consumed a separate column and reduced the workspace width. Tests without loaded image metadata did not reproduce the defect.

The entry now lives inside `.main-area`, below the workspace, as a compact **Photo credits** button. Its dialog lists each loaded photograph's creator, original Commons page and license link. Individual image credits are retained. The existing image requests, cache, food images and backend integration are unchanged.

The dialog uses the existing modal focus trap, restores focus when closed and supports Escape. Long attribution text wraps inside the scrollable dialog. No global overflow hiding or interface redesign is used.

The new browser regression deliberately supplies loaded photo metadata, then checks Genie Chat, Discover, Orders and Preferences at 375, 768, 1280 and 1920 pixels. It verifies full available workspace width, the cart's right edge after its slide animation, absence of horizontal overflow, source/license links, focus trapping and focus restoration.

Local validation: all six Chrome browser scenarios pass, including the sixteen page/viewport combinations. Typechecks, lint and production builds pass. All 33 backend regression tests also pass. Live verification uses `node scripts/verify-credits-layout.mjs` with actual production requests and no image API mocks; results are saved separately in `evals/results/credits-layout-verification.json`.
