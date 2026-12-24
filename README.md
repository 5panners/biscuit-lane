# Biscuit Lane

A cosy 3D puppy-raising game for the browser. Adopt a puppy from ten breeds, then pet, feed, bathe, train, dress up and walk them, and enter disc, agility and trick contests.

Works on desktop and on phones, upright or sideways. Progress is saved in your browser. There is a full screen button; on iPhone it explains how to add the game to your Home Screen, which hides the browser bars.

## Run it locally

The game loads its files over HTTP, so it needs a small server:

    python3 -m http.server 8000

Then open http://localhost:8000. There is no build step. three.js and the fonts load from public CDNs.

## What is here

- `index.html`, `style.css`, `js/`: the game
- `dogs/`: puppy models, `room/`: the cottage and its baked lighting
- `tools/`: the Blender scripts that made the models. `tools/sculpt_all.sh` rebuilds the puppies.
