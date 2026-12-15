# Audition and adapt a phrase graph

The [player](../assets/audition.html) and [transport](../assets/transport.mjs) implement a small preloaded reference. The player expects four subfolders named `reach`, `arch`, `turn`, `rest`, each with a manifest and five WAVs. Use the example from **game-music-composition** or change the IDs and roles to match your own renders. Run these from the copied composition scripts directory after rendering, replacing the path with the location of this skill.

```sh
assets=/absolute/path/to/game-music-adaptive/assets
node --test "$assets/transport.test.mjs"
mkdir preview
cp "$assets/transport.mjs" "$assets/audition.html" preview/
cp -R phrases preview/
python3 -m http.server 8090 --bind 127.0.0.1 --directory preview
```

For a phone test use a private, device-accessible test origin serving only the preview folder. The loopback URL below works on the computer running Python.

Open [the audition page](http://127.0.0.1:8090/audition.html) and press Play. Stop the local server when done. This page needs no analytics, microphone, credentials or network calls beyond its local files.

- Move Intensity back and forth halfway through a phrase. Guitar should withdraw smoothly while cello comes forward. Celesta is most exposed in the middle. Solo it and listen for **written rests**. The meters show fader targets. Check actual audio separately.
- Keep intensity fixed through multiple boundaries. Check the scheduled IDs and times in the browser console. Each body lasts 12 seconds. The WAV plays for 14. The two-second release does not delay the next entry. Pause and resume during overlap. Stop and start again for a new visit.
- For a repeatable listening pass, reload the page and press Play once. With the original phrase order, visit 1 starts on `turn` and reaches all twelve directed joins by 4:00 of playback. Listen through 4:03 for the last release. Repeat from a fresh reload with the same timing and a different intensity. This holds the melody order constant for comparison. Use Stop then Play without reloading to test a new visit.
- The page preloads all 20 stereo WAVs. That is about 94 MiB decoded at 44.1 kHz and 103 MiB at 48 kHz. Use a bounded loading strategy before adopting it on constrained hardware. The preview owns its context and suspends the entire graph on pause. Stop performs hard teardown. Fade the music bus before disposal in a live game.

## Integration contract

Use the module in a copy of the host project when implementing a requested feature. The game supplies a running AudioContext, a music bus and an array of sections. Each section has a unique string `id`, a nonempty list of permitted successor IDs `next`, decoded `buffers` in stable role order, and `sampleRate` and `bodyFrames` in **decoded** units. For example, convert an exported body of 529200 frames at 44100 Hz to 576000 frames at 48000 Hz. Do not round to whole seconds.

```js
import {createScore, layers} from './transport.mjs';

const score = createScore({
  context: ctx, output: musicBus, sections,
  seed: visitNumber, history: recentPhraseIds,
  onSchedule: event => log.push(event)
});
score.start(layers(intensity));
// On control changes, even while the next phrase is already scheduled
score.setLevels(layers(nextIntensity), 0.6);
// On teardown, after the bus fades
score.dispose();
```

Supply a bounded log. The callback reports scheduled events. Verify audible output separately. Commit durable history only when the phrase actually begins. The fixture keeps two recent scheduled IDs, changes its seed per visit and allows all directed edges except self-repeats. Real levels may use an explicit transition table and separate histories per musical family. Never use this random stream for gameplay.

The transport checks constant role count and alignment within each section. It assumes preloaded bodies of at least one second with no pickups, a single context and a one-to-one role mapping. It retains no seek state after disposal. Its look-ahead cannot survive arbitrary main-thread stalls. Tune the horizon against device traces. A late callback re-anchors once and reports `late`.

## Adapt the idea to another engine

- Web Audio uses [scheduled starts and offsets](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/start), [gain targets](https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/setTargetAtTime) and [decoded PCM](https://developer.mozilla.org/en-US/docs/Web/API/AudioBuffer). The time constant reaches about 95% of a change in three constants. [Decoding may resample](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/decodeAudioData).
- Godot exposes [synchronized layers](https://docs.godotengine.org/en/stable/classes/class_audiostreamsynchronized.html) and [interactive transitions](https://docs.godotengine.org/en/stable/classes/class_audiostreaminteractive.html). Verify beat metadata and any release overlap in the specific engine build.
- Unity exposes [PlayScheduled](https://docs.unity3d.com/ScriptReference/AudioSource.PlayScheduled.html) against the DSP timeline. Allocate distinct voices for incoming bodies and outgoing tails. Validate the actual import settings and audio device.

These engine mappings are pointers. The included implementation is for Web Audio.
