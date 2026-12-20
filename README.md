# Built For More

A static website with a pension calculator, a DROP comparison, a 457(b) growth calculator, and an overtime comparison. It includes two free PDF guides and a link to the Kit checkout for *The First Ten*.

## Deployment

Use the extracted files in the folder that serves the site. Keep `index.html`, both stylesheets, all three scripts, the two PDF guides, and the entire `assets/` directory together. The assets folder contains the brand artwork, icons, fonts, and font licenses. This website requires no build command or package installation.

For an existing GitHub repository, merge the files into the folder that already holds the homepage. Keep existing hosting and domain settings. Preserve any other project files you still use.

## Ebook checkout

The gold purchase button opens the Kit checkout in the same browser tab. The Copy checkout link control uses the same address. When a browser blocks automatic copying, the address appears in a selectable field.

Kit handles payment and delivery. Keep the paid ebook in Kit and out of the public site files. To change the product, update the purchase link and displayed price together in `index.html`. Verify that the order summary shows the expected product and price before accepting sales.

## Calculators and downloads

The four calculator links work under the same site address using `#tools/pension`, `#tools/drop`, `#tools/growth`, and `#tools/overtime`. Inputs stay in the browser while moving between tools. Reloading the page restores the examples.

The calculators share formulas in `calculator-math.js`. Review the contribution limits and related help text when the applicable year or rules change. Use the calculator assumptions to check whether a particular plan matches the illustration.

The newsletter form connects to Kit. The downloadable retirement checklist and family pre-plan are the only PDFs included here. The calculator inputs are independent of the newsletter.
