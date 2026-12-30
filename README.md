# SunParcel

[Open SunParcel](https://soubhratra-panja.github.io/sunparcel/) · [Run history](https://github.com/Soubhratra-Panja/sunparcel/actions/workflows/verify.yml) · [Download source](https://github.com/Soubhratra-Panja/sunparcel/archive/refs/heads/main.zip)

**Where should each pot go when the shadows move all year?** Sketch a roof with walls and overhead obstructions, inspect a tile at any hour and find a placement for up to eight pots with different direct-light targets. Runs in the browser with no account, map service or remote calculation.

[![SunParcel isometric rooftop and daily exposure map](preview.jpg)](https://soubhratra-panja.github.io/sunparcel/)

## Reproduce the example

1. Load the Kolkata terrace and select **Find best positions**. This run considers 52 open tiles, three plant targets and all 365 days of 2026.
2. The starting layout reaches **176 of 1,095 plant-days** within target. Apply the proposed placement to reach **879**. One pot meeting its target for a day counts once.
3. Select **Top view** to read tile coordinates. Click a tile to inspect its direct-light windows, monthly profile and the shade attributable to each structure.
4. Pin a layout, change the south screen height and compare the two plans on the same date. Move the clock to animate the projected shadows.

| Illustrative target | Initial tile | Suggested tile | Days within target |
| --- | --- | --- | ---: |
| Tomato, 6–10 h | G4 | C6 | 132 → 365 |
| Basil, 4–7 h | E3 | H2 | 44 → 343 |
| Fern, 1–4 h | C6 | G6 | 0 → 171 |

## Plan your own space

Use **Edit site** for location, clock offset, orientation, dimensions and scale. Start with one pot on a blank grid, then place rectangular structures from the top view. The bearing of grid up is clockwise from true north. Enter southern latitudes and western longitudes as negative values. The clock uses a fixed UTC offset for the whole year.

Choose a plant to edit its target or lock it in place. Choose **Move**, then pick a free tile. Keyboard users can focus the map, use the arrows to select a tile, press Enter to place and Escape to cancel. Switch the full-year control to a growing season or a single day. A November–February selection uses January–February and November–December of the displayed year.

**Plan files** exports editable JSON, a PNG of the current canvas, a printable report and a CSV with daily minutes per open tile. The current site, pin and period are saved in local browser storage when available. The JSON file includes coordinates and plant names. Review it before sharing.

## How it works

- The [NOAA solar position equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF) give a geometric sun direction. The model rotates it into grid coordinates and intersects ground-level rays from each tile centre with upright rectangular prisms.
- The interactive view projects each structure onto the roof along the sun direction and clips the combined shadow to the roof. Top view removes visual occlusion. Tall structures are capped visually at five tile widths in 3D. Shadow calculations always use the entered height.
- A worker computes every calendar day using ten-minute midpoint samples. The yearly matrix stores one byte per tile-day. The selected day also records a bit mask of occluding structures for every interval. Removing one structure recovers only its exclusively shaded minutes.
- The placement solver uses dynamic programming over subsets of movable pots. It visits each available tile once, maximizing total plant-days in range. It breaks ties by mean squared distance outside the range, then mean deviation from each range centre, then grid moves. Locked positions are reserved. The assignment stage takes O(tiles × pots × 2^pots) transitions.

Clear skies, flat surface and opaque boxes are assumptions. Weather, diffuse and reflected light, obstructions outside the grid, plant shape, other pots, terrain and daylight-saving changes are excluded. The skyline and sun decoration are illustrative. Hours indicate potential direct light at a point. Example targets are editable. No claim of growth, yield or structural suitability is made.

## Run and verify

Serve this directory locally or use Node.js 24 to build a single offline file.

```sh
node build.cjs
node --test tests.cjs
```

Open `build/SunParcel.html` directly. The portable version computes locally on the main thread. The hosted app uses a worker. To run the browser suite in a disposable test environment, follow [.github/workflows/verify.yml](.github/workflows/verify.yml). The workflow saves the portable app, desktop and phone previews and a print sample.
