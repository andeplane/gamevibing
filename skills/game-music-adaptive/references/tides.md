# Tides • Generating and directing a game score

Tides is a playable example of the whole path from a theme to game events. It makes new notes locally using authored musical rules. It requires no model, game server, sample pack or API key. The small Web Audio instruments are synthesized sketches. Replace the [instrument adapter](../assets/ensemble.mjs) with a sampler or use exported MIDI for production sound.

## Play it

Run these commands in the installed `game-music-adaptive/assets` directory with Node 22 or newer. Choose unused output paths outside the skill.

```sh
node --test *.test.mjs
node bundle.mjs "$HOME/Tides.html"
```

Open the resulting HTML file in a browser. It contains its own code and works offline. Alternatively serve the assets directory over localhost and open `tides.html`.

1. Press **Auto tour** on a fresh load. Each of twelve moods lasts four bars, or ten seconds. At 0:30 listen for Suspense, at 0:40 for Scary and at 0:50 for Chase. The entire first pass lasts two minutes.
2. Select **Calm**, then **Scary**, then **Relief**. The highlight marks the request. The large title changes with playback. Click **Discovery** during a phrase. It adds an immediate musical answer while the bar continues. Use **Quiet** to hear reactions alone after the last release fades.
3. Hold a mood for at least 32 bars. Move Intensity to change the instrumental balance or solo a part to hear the written rests. Some moods leave out entire parts. Clear Solo to hear the ensemble again.
4. **New theme** picks a different seed. Enter a previous number and press Enter to recall it. Stop and play again for the first variation. A repeat visit during continuous play can produce another treatment of the same theme.

## What is generated

[score.mjs](../assets/score.mjs) contains the authored vocabulary. Each mood specifies its mode, harmonic routes, rhythmic cells, lead role, register and density. The seed chooses a tonic and two related melodic shapes. The generator develops these shapes using chord tones, rhythmic changes, contrary motion, accents, ornamentation and rests. An eight-bar section can introduce an answering voice, thin the texture or change the accompaniment. Note choices also depend on the mood, bar and visit. A dedicated deterministic random stream keeps game logic independent.

Each bar is six eighth notes at 72 quarter notes per minute. This common grid allows a direct transition between any two moods. Faster moods subdivide the pulse. The clock keeps running through quiet sections. The arrangement can continue beyond 32 bars, though the harmonic vocabulary and 32-bar form will become recognizable. Extend these rules with additional themes, meters, silence and longer scene forms after listening to real play sessions. Different seeds can share material.

## Generate a batch

```sh
node generate.mjs "$HOME/Theme-71" 71 32 3
```

Arguments are a new directory, theme number, bars per mood and number of variations. This example creates 36 editable mood arrangements, eight short cue previews and a manifest. Quiet has no notes. The previews use the starting Calm harmony. Live cues adapt to the harmony at trigger time. Keep the generator revision and seed together to reproduce a particular score.

The player exports the first 32 bars of the currently audible variation. It preserves note events, timing, velocity and separate active instrument tracks. It omits live reactions, mixer changes, synth envelopes and pitch effects. [midi.mjs](../assets/midi.mjs) uses type 1 MIDI with a General MIDI percussion track on channel 10 when needed. A DAW or GM-compatible renderer can play these files. The separate melodic stem renderer in **game-music-composition** rejects percussion. Filter out `voice === 'drums'` before encoding for that tool and handle percussion separately.

## Send game events

The demo exposes `window.tides`. After a user gesture starts playback, try these separately.

```js
tides.handle('stalked');      // enter Suspense at the next available bar
tides.react('discovery');     // add a short answer now
tides.handle('pursuit');      // enter Chase
tides.setMood('relief');      // request a mood directly
tides.state();                // inspect live, pending and target
```

For an actual game, import the director and instruments directly. Use your existing context and music bus after unlock. The host owns pause, volume, persistence and teardown.

```js
import {director} from './director.mjs';
import {ensemble} from './ensemble.mjs';

export function startMusic(context, musicBus, seed) {
  const band = ensemble(context, musicBus);
  band.mix(.57, null, .76);
  const score = director(context, band.play, {mood:'calm', seed});
  score.start();
  const timer = setInterval(score.pump, 40);
  return {
    event: score.handle,
    mood: score.setMood,
    intensity(value) { band.mix(value, null, .76); }, // 0 to 1
    close() { clearInterval(timer); score.dispose(); band.dispose(); }
  };
}
```

The [director](../assets/director.mjs) schedules notes on the audio clock. The 40 ms timer feeds a 130 ms look-ahead window. The last request before commitment wins. A change after commitment waits for the following bar. Long stalls re-anchor once. Keep urgent feedback on the game's independent effects bus. Music can be muted, delayed or busy. The example rejects reactions within 190 ms of any reaction and repeats of one reaction within 900 ms.

| Game situation | Example event | Sustained mood |
| --- | --- | --- |
| Home, base, inventory, rest | `safe` | Calm |
| Reveal, landmark, first sight | `vista` | Wonder |
| Mini-game, companions, comedy | `play` | Playful |
| Travel, traversal, exploration | `explore` | Adventure |
| Puzzle, clue, unfamiliar area | `clueNearby` | Mystery |
| Stealth, hidden threat | `stalked` | Suspense |
| Horror, dread, danger revealed | `horror` | Scary |
| Escape, race, countdown | `pursuit` | Chase |
| Sustained confrontation | `encounter` | Battle |
| Grief, aftermath, separation | `mourn` | Sorrow |
| Reunion, rescue, recovery | `regroup` | Relief |
| Goal, victory, celebration | `win` | Triumph |
| Dialogue, ambient break | `dialogue` | Quiet |

| Momentary event | `found` | `solved` | `pickup` | `danger` | `startled` | `dodged` | `failed` | `checkpoint` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Reaction | Discovery | Secret | Reward | Warning | Surprise | Close call | Setback | Success |

Choose the winning sustained state in game logic. For example, an active pursuit can outrank ordinary exploration, and the game can request Relief only after danger has stayed absent. Trigger rewards on the edge of a meaningful event. Avoid firing cues every frame. Add mappings for the game's actual situations. No fixed list covers every genre.

## Check the result

Time every directed pair with the included tests. Verify representative transitions by ear and in a real browser too. Exercise rapidly reversed requests, pause, stops with notes scheduled, low volume, backgrounding and a delayed timer. Verify a saved MIDI file against the heard variation using an independent parser. Compare different seeds after ignoring velocity and tiny timing offsets. A unique note sequence alone cannot establish that a listener will prefer it.

The approach draws on [Returnal’s location themes](https://blog.playstation.com/2021/04/09/the-music-of-returnal-an-interview-with-composer-bobby-krlic/), [Creaks’ melodic variation](https://blog.playstation.com/2020/07/22/composing-the-self-generating-soundtrack-for-creaks/), [Nour’s action-linked harmony](https://blog.playstation.com/2021/03/17/nour-play-with-your-foods-sous-chef-an-interactive-soundtrack/) and [Godot’s transition rules](https://docs.godotengine.org/en/stable/classes/class_audiostreaminteractive.html).
