# Artwork of Five of Me

Original artwork, modelled in Blender. The pictures are ready to use: do not redraw or replace them.
Sizes, anchors and muzzle positions are in `manifest.json`. Only the pictures belong in the build. The Blender files in `source/` do not.

## The look
Friendly toy robots against sharp red machines, on a dark blue floor. Round shapes are you, pointed shapes are danger. Red belongs to the enemies and to nothing else.

## The hero
One robot in five versions, because every copy is you. White body, black visor, coloured helmet, shoulders and knees, a glowing backpack and a small blaster held in both hands.

| No. | Name | Colour | How to recognise it |
|---|---|---|---|
| 1 | Leader | blue | one antenna, bar-shaped visor light |
| 2 | Runner | yellow | three swept fins, narrow eyes |
| 3 | Guardian | green | armour plates on the shoulders |
| 4 | Lookout | purple | two round lenses, two antennas |
| 5 | Captain | orange | crown, T-shaped visor light |

The names are for looks only. All five play the same.

## The enemies
| Kind | How to recognise it | What the player should feel |
|---|---|---|
| Sentry | hovering diamond with one eye | a plain threat |
| Shield | heavy machine behind a large curved shield | shooting from the front is useless |
| Sniper | tripod with a very long barrel | keep out of the line |
| Scout | round drone with a siren and horns | do not let it see you |

## Drawing order in a level
Floor, site, wall shadows, vision cones, walls, unit shadows, units, aiming lines, capture ring, rings and numbers, timer.

- Shadow of a unit: the same picture in black, 50% opaque, a little blurred, moved by (+7, -11) map units. Do not rotate the direction of the shadow with the unit.
- Shadow of a wall: a black rectangle, 45% opaque, moved by (+10, -16).
- Every member keeps a coloured ring (radius 31) and its number. The live player has a white ring.
- Scale the site picture so that its circle matches the radius of the site in the map.
- Chess-like order of the two floor tiles: use the lighter one for about every fourth tile.

## Movement, drawn in code
- Walking: a small bob in size (up to 3%) and a sway of 2 degrees.
- Shot: the unit moves back 4 units and returns within 0.12 s, with a flash at the muzzle.
- Sentry and Scout hover: their shadow breathes slowly. The ring of the Scout turns when it raises the alarm.
- Shield: a white and blue spark where a shot is blocked.
- Destroyed: 10 to 14 small pieces in the unit's colour, gone after 0.5 s.
- A clone that holds its angle: a slow pulse of its ring.

`preview-gameplay.png` shows how everything looks together.
