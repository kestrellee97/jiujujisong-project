# Design QA

## Comparison target

- Source visual truth:
  - `C:/Users/0S/AppData/Local/Temp/codex-clipboard-d7615419-4e30-4d46-8326-e6bb0d3387c4.png` — hover menu.
  - `C:/Users/0S/AppData/Local/Temp/codex-clipboard-87ee3332-d344-4796-80c5-65c4e0c7e2fa.png` — primary-category dialog.
  - `C:/Users/0S/AppData/Local/Temp/codex-clipboard-111be8fa-4cc5-455e-a52a-bb38c1c64444.png` — secondary-category dialog.
  - `C:/Users/0S/AppData/Local/Temp/codex-clipboard-52756e75-c7f7-484d-8d09-3061374415ea.png` — open parent-category dropdown.
- Browser-rendered implementation screenshot: `E:/酒局小程序迭代/0520-M10/admin-html-V2/design-qa-implementation.png`.
- Local implementation: `http://localhost:4173/`.
- Comparison viewport: 1404 × 831 CSS px at device scale factor 1.
- Source pixels for the primary-dialog reference: 1404 × 831.
- Implementation pixels: 1404 × 831.
- Density normalization: none required; source and implementation were compared at equal pixel and CSS viewport dimensions.
- State: all-store view → 总部商品库 → 新增分类 → 新增一级分类.

## Full-view comparison evidence

- The modal overlay, underlying product-library context, 510 px dialog width, centered placement, red border, white surface, dimming opacity, header, input, switch, secondary-category strip, synchronization options, and footer actions match the reference composition.
- The existing application uses its own header/sidebar density; the implementation preserves that existing product context while matching the supplied modal state.

## Focused-region comparison evidence

- Hover menu: verified the 112 px floating menu, two stacked options, left yellow accent, white background, and hover/focus visibility.
- Primary dialog: verified 510 × 338 px rendered bounds, 8-character counter, toggle state, radio state, close/cancel/confirm controls, required field validation, and submission.
- Secondary dialog: verified editable rows, counters, add/delete controls, parent-category native dropdown, selection of “白葡萄酒”, and Mock count update after submission.
- Responsive focus: at 375 × 812 CSS px the modal rendered from x=16 to x=359.2 with document scroll width 375, so it did not introduce horizontal overflow.

## Required fidelity surfaces

- Fonts and typography: existing Arial/Microsoft YaHei stack retained; dialog hierarchy, 16 px title, compact form labels, weights, wrapping, and counters visually align with the references.
- Spacing and layout rhythm: modal dimensions, padding, row heights, separators, action alignment, and section grouping align; no P0/P1/P2 spacing drift remains.
- Colors and visual tokens: dim overlay, white panel, red outline, neutral borders, orange add action, black primary button, and gray helper text align with the references.
- Image quality and asset fidelity: the requested states contain no new raster imagery; existing product thumbnails remain unchanged.
- Copy and content: requested Chinese labels and the supplied sample secondary-category content are present.

## Findings

- No actionable P0, P1, or P2 mismatch remains.
- [P3] Native select menus are rendered by the operating system, so the expanded popup appearance can vary slightly between browsers while preserving the requested selection behavior.

## Primary interactions tested

- Entered the mock login and navigated to 总部商品库.
- Opened the create-category menu.
- Opened, validated, and submitted the primary-category form; the new Mock category appeared in the list.
- Opened the secondary-category form, selected 白葡萄酒 from the parent dropdown, and submitted; its Mock secondary count changed from 2 to 4.
- Added/deleted secondary rows and verified character counters.
- Checked the browser console after the flow: no page errors.

## Comparison history

- Pass 1: no P0/P1/P2 visual defects found at the reference viewport. Mobile breakpoint verification also passed without horizontal modal overflow; no corrective iteration was required.

## Implementation checklist

- [x] Hover/focus create-category menu.
- [x] Primary-category dialog.
- [x] Secondary-category dialog and parent dropdown.
- [x] Mock-only submission behavior.
- [x] Responsive modal fallback.
- [x] Syntax, interaction, visual, and console verification.

## Follow-up polish

- A custom select popover could reproduce the exact operating-system-independent expanded-menu styling if pixel-identical dropdown chrome becomes a later requirement.

final result: passed

---

## Category tree filtering extension

### Comparison target

- Source visual truth:
  - `C:/Users/0S/AppData/Local/Temp/codex-clipboard-eacd01f2-13af-4e48-a8ee-3da8fef99f32.png` — clickable primary-category list (194 × 670 px).
  - `C:/Users/0S/AppData/Local/Temp/codex-clipboard-bbc8c649-d9ab-4703-8000-f0369fe7e8de.png` — expanded secondary-category tree and filtered products (1414 × 625 px).
- Browser-rendered implementation screenshot: `E:/酒局小程序迭代/0520-M10/admin-html-V2/design-qa-category-tree.png` (1401 × 618 px).
- Requested browser viewport: 1416 × 625 CSS px at device scale factor 1; the browser content viewport/capture excludes its scrollbar chrome.
- State: all-store view → 总部商品库 → 畅饮整箱 expanded and selected.
- Density normalization: none required; source and implementation are both 1× desktop captures with effectively equivalent content viewport dimensions.

### Full-view and focused comparison evidence

- The category rail remains 176 px wide, keeps the search and fixed uncategorized footer, and now uses an independently scrollable list like the source.
- Selecting 畅饮整箱 reveals five indented secondary categories and filters the product table to the four matching Mock products.
- Selecting 畅饮冰啤S preserves the open parent, adds a clear child selected state, and filters the table to one matching product.
- Selecting the parent again collapses its children while retaining the parent-level product filter.
- Fonts, compact row rhythm, neutral/white category surfaces, yellow selection accent, counts, disclosure affordance, and app-specific copy follow the existing design and supplied references.
- No new raster assets were required for this interaction.

### Interaction evidence

- Primary category filter: 4 matching products for 畅饮整箱.
- Secondary category filter: 1 matching product for 畅饮冰啤S.
- Empty state: verified on 推荐/活动/神价.
- Collapse behavior: verified by clicking the expanded primary category again.
- Browser console: no page errors.

### Comparison history

- Pass 1 found one P2 layout issue: expanding children increased the entire category panel to 1180 px instead of keeping the source’s internal category scrollbar.
- Fix: constrained `.product-layout` to the available viewport height, added `min-height: 0` and overflow containment, and changed `.category-list` to independent vertical scrolling.
- Pass 2 evidence: the category panel measured 417.6 px high; its list measured 284 px client height with 1047 px scroll height and `overflow-y: auto`. The document no longer grows with the expanded tree.
- No actionable P0/P1/P2 issues remain.

### Follow-up polish

- P3: the exact scrollbar thumb width varies slightly by operating system/browser.

final result: passed
