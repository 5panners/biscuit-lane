#!/bin/zsh
# sculpt breeds in parallel (5 at a time); pass breed names to limit
cd "$(dirname "$0")/.."; L=(${@:-shiba golden corgi pug husky beagle poodle dachshund dalmatian pomeranian}); L=(${=L})
one(){ /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/sculpt.py -- dogs $1 2>&1 | grep -E "PUP|Error|line" }
i=0; for b in $L; do one $b & ((++i%5==0)) && wait; done; wait
