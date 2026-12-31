# OpenPM website

Static site of [www.openpmnetwork.org](https://www.openpmnetwork.org): preview maps of fine particulate matter (PM2.5; total
mass, six chemical components, 21 elements), ozone and nitrogen dioxide over the contiguous United States for 2000–2025.

The repository holds the site only. It contains no data sets and no processing code. The data sets will be released with the
peer-reviewed articles.

## Contents

| Path | Content |
|---|---|
| `index.html`, `viewer.js` | Start page with the map viewer |
| `products.html`, `about.html`, `404.html` | Product descriptions, release policy, contact, privacy |
| `styles.css` | Styles of all pages |
| `layers/layers.json` | List of quantities, years, class limits and map bounds |
| `layers/<quantity>/<year>.png`, `mean.png` | Preview layers: 8-bit grey images of concentration classes (0 = no estimate, class k = 10 k) on a Web Mercator grid. Single years about 4 km, the mean of all years about 1 km. The images hold classes, not concentrations. |
| `assets/basemap/basemap.json` | State and province lines, coastline and city names from Natural Earth (public domain) |
| `assets/vendor/leaflet/` | Leaflet 1.9.4 (BSD 2-Clause) |

## Local preview

```shell
python -m http.server 8000
```

Then open `http://localhost:8000`. The viewer reads its layers with `fetch` and a canvas, so the pages must be served over HTTP and
do not work when opened as files.

## Publishing

GitHub Pages serves the repository root of the `main` branch at the custom domain in `CNAME`.

## License

The source code of the site (HTML, CSS, JavaScript) is available under the MIT License. The preview layers in `layers/` are not
covered by that license: they are preliminary research results, © the OpenPM authors, shown for preview. Leaflet and Natural Earth
keep their own terms.
