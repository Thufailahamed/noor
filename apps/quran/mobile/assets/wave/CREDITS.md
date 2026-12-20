# NOOR Wave artwork

`earth.webp` and `earth-turn.mp4` are rendered by `scripts/render-wave-earth.py` from:

- NASA Earth Observatory, Blue Marble: Next Generation, December 2004, topography and bathymetry
  (`world.topo.bathy.200412.3x5400x2700.jpg`), by Reto Stöckli, NASA Earth Observatory.
- Downloaded 2026-12-20 from
  <https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg>
- NASA imagery is generally not copyrighted and may be used with credit to NASA. NASA does not endorse NOOR.

Changes: colour grading, orthographic projection, a fixed light and a limb glow. It is an illustration and does not
show today's day and night.

## Living Earth v1

The factual maps below are used under the [NASA imagery guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) for computer simulations. US government imagery generally has no US copyright. No logos, identifiable people, third-party marked material or endorsement are included. Keep this credit with distributed maps and derivatives.

* Day maps and the optional original use the same December 2004 Blue Marble source credited above. [NASA describes reuse of the collection](https://science.nasa.gov/earth/earth-observatory/history-of-the-blue-marble/). Save the original as noor-day.jpg.
* Lights derive from the red and green excess of [NASA Earth Observatory Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/), [3 km color JPEG](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg), Joshua Stevens using Suomi NPP VIIRS data from Miguel Román, NASA GSFC. Save as noor-night.jpg. Some light sources are industrial or transient.
* Clouds derive from NASA MODIS Aqua and Terra cloud optical thickness, 15 April 2024. We acknowledge NASA Global Imagery Browse Services (GIBS), part of NASA Earth Science Data and Information System (ESDIS). Use [Aqua](https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&FORMAT=image/png&TRANSPARENT=TRUE&LAYERS=MODIS_Aqua_Cloud_Optical_Thickness&TIME=2024-04-15&VERSION=1.1.1&SRS=EPSG:4326&WIDTH=4096&HEIGHT=2048&BBOX=-180,-90,180,90) and [Terra](https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&FORMAT=image/png&TRANSPARENT=TRUE&LAYERS=MODIS_Terra_Cloud_Optical_Thickness&TIME=2024-04-15&VERSION=1.1.1&SRS=EPSG:4326&WIDTH=4096&HEIGHT=2048&BBOX=-180,-90,180,90) as opt-Aqua.png and opt-Terra.png and the [color map](https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_VIIRS_Cloud_Optical_Thickness.xml) as wave-colors.xml. The mask blends two passes, compresses optical depth, and drifts artistically. Missing retrievals can leave gaps.
* The city list reuses the existing geographic facts in packages/lifestyle/src/cities.ts. Region anchors are approximate display positions. The stars are procedural.

From apps/quran/mobile run `python3 scripts/wave-textures.py INPUT_DIRECTORY` with Pillow and NumPy. The script downsamples to equirectangular JPEGs and records checksums for accidental corruption. Optional original downloads are pinned separately by SHA-256.
