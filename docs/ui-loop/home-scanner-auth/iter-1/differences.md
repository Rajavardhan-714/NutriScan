# Iteration 1 Visual Differences — `home + scanner + auth`

All `major` and `moderate` differences from Iteration 0 were resolved and verified in `iter-1` screenshots. No `major` or `moderate` differences remain.

## Remaining Minor Differences

| Screen | Viewport | Category | What differs | Likely file & class | Severity |
|---|---|---|---|---|---|
| `app_auth_modal_sign_in_desktop`, `app_auth_sheet_sign_in_mobile` | 1440, 375 | color token / border | App email input shows `2px` tangerine focus ring on initial open due to accessibility autofocus; Stitch shows unfocused `1px` `deep-teal` border. | `frontend/src/app/components/AuthSheet.tsx` (`emailInputRef.current?.focus()`) | minor |
| `app_home_signed_in_desktop` | 1440 | typography / layout | Stitch truncates the email pill (`priya.nair@fastmail...`); App shows full email on desktop. | `frontend/src/app/components/Header.tsx`, `frontend/src/app/dev-preview/page.tsx` | minor |
| `scan_could_not_read_desktop`, `scan_could_not_read_mobile` | 1440, 375 | typography / spacing | App heading (`text-[24px]/text-[28px]`) and CTA buttons (`min-h-[48px]`) are slightly larger than Stitch. | `frontend/src/app/dev-preview/page.tsx`, `frontend/src/app/components/ScannerCard.tsx` | minor |

## Needs Design Decision
- `app_auth_modal_sign_in_desktop` / `app_auth_sheet_sign_in_mobile`: Keeping initial autofocus on the Email input aids keyboard/screen-reader accessibility (`focus:border-tangerine`), whereas Stitch shows an unfocused static state. Left as-is pending product/accessibility preference.
