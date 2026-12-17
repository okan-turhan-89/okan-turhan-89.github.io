# Okan Turhan, GIS & Geodata Engineer

Source of my portfolio: https://okan-turhan-89.github.io

Plain HTML, CSS and JavaScript without a build step or libraries. English pages are in the main folder, German pages in `de/`, Turkish pages in `tr/` (`tr/texts.js` holds the Turkish texts of the animations). Font: Source Sans 3, SIL Open Font License 1.1. GitHub, LinkedIn and mail icons: Bootstrap Icons, MIT License. Software marks: Simple Icons, CC0 1.0; the names and marks belong to their owners.

- `terrain.js`: the Güzelhisar basin in WebGL. Flow directions (D8) and flow accumulation outline the catchment of any point on a river, estimate the flow after a storm from travel times, and follow nitrogen from farmland, settlements and industry downstream to the Aegean Sea. `terrain-data.js` holds the grids: relief, rivers, land cover (CORINE 2018), settlements and sources, read from the maps and tables of the master's thesis of 2023. The rock layers and the plume in the sea are schematic.
- `stories.js`: the two master's theses as animations over the ArcGIS maps made for them, and the player (timeline, pause, explanation, full screen) used by all animations. Base map of Turkey: Natural Earth (public domain).
- `basins.js`: river basin management plans and dam projects in Turkey, from the first map to the final report. River basins: State Hydraulic Works of Turkey (DSİ), simplified; provinces and rivers: Natural Earth. Wells, groundwater bodies, curves and the field record are schematic examples.
- `works.js`: the windows of the other projects and the film about GIS and software tools. Scenes of the Karakuyu project: project film by Mavinokta for the Izmir Metropolitan Municipality, 2019. Recordings of the two apps (map in the Event App: © OpenStreetMap contributors), the land cover classification with its original training areas, map and confusion matrix (satellite images: Landsat 5 and 7, U.S. Geological Survey), and schematic drawings.
- `figures.js`: the tables of the KIT thesis database and how they are linked.
- `hoehebw.js`: guided tour of HöheBW. Still images of the application with pointer, outlines and tiles drawn as SVG, and two scenes that show how browser, server, database and Python work together. The application itself and its code belong to the LGL and are not part of this repository.
- `page.js`: info signs, the strip at the top, windows for pages and photographs, the size of the films, and the connections between skills and projects.
- `ground.js`: the faint map behind the page that follows the mouse pointer.
