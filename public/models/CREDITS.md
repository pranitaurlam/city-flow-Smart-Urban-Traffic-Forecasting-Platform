# 3D model credits

All models in this directory are by **Kenney** (<https://kenney.nl>) and are
released under **CC0 1.0 Universal** (public domain dedication).

CC0 places the work in the public domain: it may be used commercially, modified
and redistributed, and **no attribution is required**. This file exists as a
record of provenance, not because the licence demands it.

Licence text: <https://creativecommons.org/publicdomain/zero/1.0/>

## What came from where

Models are grouped by pack, because each pack ships its own
`Textures/colormap.png` and the `.glb` files reference it by **relative** path.
Flattening them into one folder makes every model pick up whichever colormap
happens to be present — the four packs' colormaps are different files, so that
mis-colours most of the scene.

| Folder | Pack | Source |
| --- | --- | --- |
| `racing/` | Kenney Starter Kit: Racing | <https://github.com/KenneyNL/Starter-Kit-Racing> — Kenney's own repository |
| `cars/` | Kenney Car Kit | <https://kenney.nl/assets/car-kit> — models and colormap fetched from third-party mirrors, as kenney.nl gates its zips behind a form |
| `city/` | Kenney City Kit (Commercial) 2.1 | <https://kenney.nl/assets/city-kit-commercial> — via mirror, as above |
| `nature/` | Kenney Nature Kit | <https://kenney.nl/assets/nature-kit> — via mirror, as above |

The mirrored files are copies of Kenney's CC0 packs. To vendor them from source
instead, download the packs from the kenney.nl links and replace the folders in
place — the filenames match the packs.

Kenney's City Builder tiles were fetched and then dropped: they are 1x1 modular
tiles meant to be gridded, and scaling one to the height of a building reads as
a stretched blob rather than a tower.

## Dimensions

`src/components/three/model-catalog.ts` hard-codes each model's measured
bounding size. The placement planners need a footprint before anything loads,
so buildings and parked cars can be collision-checked during layout. If you
swap a model for a different one, update its entry there too.
