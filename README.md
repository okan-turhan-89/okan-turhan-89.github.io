# Okan Turhan, GIS & Geodata Engineer

Source of my portfolio: https://okan-turhan-89.github.io

Plain HTML, CSS and JavaScript without a build step or libraries. English pages are in the main folder, German pages in `de/`. Fonts: Barlow, SIL Open Font License 1.1.

- `terrain.js`: terrain model in WebGL. Fills sinks, calculates flow direction (D8) and flow accumulation, outlines the catchment of any point on a river, estimates the flow after a storm from travel times, and follows nitrogen from farmland and villages downstream. One function describes the folded and faulted rock layers for the block, the map and the section. Terrain (`terrain-data.js`), rocks, villages and fields are invented.
- `stories.js`: the two master's theses as animations over the ArcGIS maps made for them.
- `figures.js`: the tables of the KIT thesis database and how they are linked.
- `hoehebw.js`: guided tour of HöheBW. Still images of the application with pointer, outlines and tiles drawn as SVG, two scenes that show how browser, server, database and Python work together, and a mode to select tiles yourself. The application itself and its code belong to the LGL and are not part of this repository.
- `page.js`: connections between skills and projects.
