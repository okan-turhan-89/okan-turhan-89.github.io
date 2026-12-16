# Okan Turhan, GIS & Geodata Engineer

Source of my portfolio: https://okan-turhan-89.github.io

Plain HTML, CSS and JavaScript without a build step or libraries. English pages are in the main folder, German pages in `de/`, Turkish pages in `tr/` (`tr/texts.js` holds the Turkish texts of the animations). Fonts: Barlow, SIL Open Font License 1.1. GitHub, LinkedIn and mail icons: Bootstrap Icons, MIT License.

- `terrain.js`: terrain model in WebGL. Fills sinks, calculates flow direction (D8) and flow accumulation, outlines the catchment of any point on a river, estimates the flow after a storm from travel times, and follows nitrogen from farmland, villages and a factory downstream past drinking water wells. One function describes the folded and faulted rock layers for the block, the map and the scaled geological section. Terrain (`terrain-data.js`), rocks, villages, fields, factory and wells are invented.
- `stories.js`: the two master's theses as animations over the ArcGIS maps made for them, and the player (timeline, pause, explanation) used by all animations.
- `basins.js`: the work in Turkey from the first map to the final report. River basins: State Hydraulic Works of Turkey (DSİ), simplified; provinces and rivers: Natural Earth (public domain). Wells, groundwater bodies, curves and the field record are invented.
- `works.js`: the windows of the smaller projects and the technical skills film. Recordings of the two apps (map in the Event App: © OpenStreetMap contributors), the land cover classification with its original training areas, map and confusion matrix (satellite images: Landsat 5 and 7, U.S. Geological Survey), and drawn scenes with invented data for LiDAR, dams and a landslide.
- `figures.js`: the tables of the KIT thesis database and how they are linked.
- `hoehebw.js`: guided tour of HöheBW. Still images of the application with pointer, outlines and tiles drawn as SVG, and two scenes that show how browser, server, database and Python work together. The application itself and its code belong to the LGL and are not part of this repository.
- `page.js`: info signs, back to the top, sections that fade into each other like map layers being switched, and the connections between skills and projects.
- `ground.js`: the map behind the page. Contour lines, rock units, a fault and rivers of an invented landscape appear around the mouse pointer. Drainage is calculated with a priority flood and D8 flow directions.
