# Artwork of Five of Me, version 2

Replaces the pictures in `art/`. Original artwork, modelled in Blender. The pictures are ready to use: do not redraw them. Sizes, anchors and muzzles are in `manifest.json`, which has the same structure as version 1, except that there is no logo picture and there is a `fonts` entry.

`mockups/` shows how the menu, a level and the results should look. `mockups/` and `source/` do not belong in the build.

## The look
One soldier, four shadows. Grey armour, concrete, one hard light. Colour is information, never decoration.

| Use | Colour |
|---|---|
| Background | `#121315` |
| Text, selected item, live player's ring, timer | `#ECE8DF` |
| Secondary text | `#9A978F` |
| Members 1 to 5 | `#4E97D8` `#E8B23A` `#5BB882` `#9A80D8` `#E77B3C` |
| Enemies, their cones (20% opaque) and nothing else | `#C8303C` |
| Aiming lines and shots of enemies | `#FF4A57` |

A member's colour is only used for that member: its ring, number, route and name.

## Type
Barlow Condensed, weights 500, 600 and 700. Capital letters only at the start of a sentence or a name. Everything is aligned to one left edge at x = 96.

## The five members
| No. | How to recognise it |
|---|---|
| 1 | one antenna |
| 2 | low crest on the helmet |
| 3 | large armour on both shoulders |
| 4 | two round lenses |
| 5 | collar and short crest |

They look different and play the same.

## Drawing in a level
- Ring of a member: radius 40, 2 wide, 80% opaque, in its colour. The live player: 3.5 wide, `#ECE8DF`. The number stands outside the ring, at the upper left.
- Shadow of a unit: the picture in black, 55% opaque, blurred, moved by (+8, +10). It does not turn with the unit.
- Shadow of a wall: black, 50% opaque, blurred, moved by (+10, +12).
- About every fourth floor tile is the lighter one.
- No glow, no bloom, no gradients.
