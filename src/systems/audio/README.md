# audio/ - owner #52 / #66 / #67

The AudioContext, the mixer (master, music and effects buses), every sound cue and the music. All synthesised with WebAudio, no downloaded assets.

Stub from [#50](https://github.com/adamsilverstein/a-new-adventure/issues/50): registered and empty. The contract below is the plan from [14-m2-brief.md](../../../planning/game-design/14-m2-brief.md); update it as you build.

| | |
|---|---|
| Emits | none |
| Consumes | `fx:sound`, `settings:changed` (`volume`, `musicVolume`, `sfxVolume`), game state events for the music layers, `stash:opened` (heirloom chime) |
| Writes | nothing persisted yet; slice `systems.audio` if music position needs saving |
| Reads | `ctx.settings` volumes |

Notes
- juice/ stops making sound and emits `fx:sound` instead. The cue catalogue lives here; list every cue name below once it exists.
- The context starts on the first user gesture (browser autoplay rules).
