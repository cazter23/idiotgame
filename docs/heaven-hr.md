# Heaven HR interface

The title shows Gary trying to reach the sun before he has even left camp. In play, his next bad idea takes priority. Heaven gets the last word on the review sheet.

## Applying the artwork to the live camera

- The bear scene leaves less room beneath Gary than the concept. Small power silhouettes sit above one shortcut and its Faith cost. Pause lists alternate bindings. Volume lives in Settings, and M stays available during play.
- Ivory behind the dark lettering keeps stats legible across sky, clouds and snow. The halo tracks available Faith. The two vertical marks come from the earth and boulder costs. Dragging paints the projected spend across the fill.
- The summit snapshot uses the current WebGL frame, cropped around Gary's projected head. Capture must happen immediately after rendering. A second render or a delayed callback can lose that frame. Only records are persisted.
- The title uses a separate Three.js diorama and an inline SVG Heaven HR clipboard lockup. Gary and his imitator animate on a presentation clock while the simulation stays paused through the fade. Reduced motion draws a still on entry and resize and skips the fade. Labels, verdicts, captions and controls remain live text. The menu uses Lilita One for display lettering and Nunito ExtraBold for supporting copy.

## Browser regression checks

1. Tab through Start climb, Challenges and Settings. Select a challenge, return with Escape and check the count. Verify Space on a menu control never drops a rock.
2. Start at `?at=1850`. Watch the question mark change to a burst. Drag across the ground to check the cost preview. Pause and resume during a drag to check cancellation.
3. At `?at=2550`, check the coin, warning and controls against the chasm. With touch enabled, arm a power, cancel it and try a second time. Rotate to portrait and confirm play stops.
4. At `?at=6560`, check the summit photo, verdict, practice label and incident log. Verify both navigation buttons at 960×540 and 740×360. This shortcut does not qualify for personal bests.
5. Enable reduced motion and mute. Verify menu movement stops, the verdict stays visible and the controls still work.
