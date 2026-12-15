#!/usr/bin/env node
// Render a trusted, type-1 PPQ MIDI score into dry General MIDI stems.
// Keep note timing and level relationships, including initial rests.
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs } = require("node:util");
const { Midi } = require("@tonejs/midi");
const { parseMidi } = require("midi-file");
const J = require("js-synthesizer");

const usage = "node render.cjs song.mid bank.sf2 NEW_DIR --body-seconds 12 --tail-seconds 2 [--rate 44100] [--gain 0.5]";
const check = (condition, message) => { if (!condition) throw new Error(message); };

function readScore(bytes, { sampleRate, bodyFrames, tailFrames }) {
  // Inspect original events before high-level MIDI tools can split a track
  // by program or discard controls. Use the shared tempo map for all parts.
  const { header, tracks } = parseMidi(bytes);
  check(header.format === 1 && header.ticksPerBeat && tracks.length === header.numTracks,
    "Expected a complete format 1 MIDI file with ticks per quarter note");
  const tempo = new Midi(bytes).header;
  if (tempo.tempos[0]?.ticks > 0) {
    tempo.tempos.unshift({ ticks: 0, bpm: 120 });
    tempo.update();
  }
  const channels = new Set();
  const parts = [];
  for (const [index, track] of tracks.entries()) {
    const label = "Track " + (index + 1);
    const name = track.find(e => e.type === "trackName")?.text || label;
    const held = new Set();
    const events = [];
    let ticks = 0, channel, program = 0, notes = 0, pedal = false;
    let releaseVelocity = false;
    for (const e of track) {
      ticks += e.deltaTime;
      if (e.meta) {
        check(!["smpteOffset", "portPrefix", "sequencerSpecific", "unknownMeta"].includes(e.type),
          label + ": unsupported " + e.type);
        continue;
      }
      channel ??= e.channel;
      check(channel !== undefined && channel === e.channel && channel !== 9,
        label + ": expected one melodic channel (no drums or SysEx)");
      const frame = Math.round(tempo.ticksToSeconds(ticks) * sampleRate);
      check(Number.isSafeInteger(frame) && frame >= 0 && frame <= bodyFrames + tailFrames,
        label + ": event outside render window");
      switch (e.type) {
        case "programChange":
          check(!notes || program === e.programNumber, label + ": program changes after first note");
          program = e.programNumber;
          continue;
        case "controller":
          check([1, 7, 10, 11, 64].includes(e.controllerType), label + ": unsupported CC " + e.controllerType);
          if (e.controllerType === 64) pedal = e.value >= 64;
          break;
        case "noteOn":
          check(frame < bodyFrames, label + ": attack in tail at tick " + ticks);
          check(!held.has(e.noteNumber), label + ": overlapping instances of key " + e.noteNumber);
          held.add(e.noteNumber);
          notes++;
          break;
        case "noteOff":
          check(held.delete(e.noteNumber), label + ": unmatched note-off");
          releaseVelocity ||= e.velocity !== 0;
          break;
        default:
          throw new Error(label + ": unsupported event " + e.type);
      }
      events.push({ frame, e });
    }
    if (channel === undefined) continue; // conductor or marker track
    check(notes && !pedal && !held.size, label + ": missing notes, releases or pedal-up");
    check(!channels.has(channel), label + ": use a distinct MIDI channel per part");
    channels.add(channel);
    if (releaseVelocity) console.warn(label + ": FluidSynth ignores note-off velocity");
    parts.push({ name, program, channel, notes, events });
  }
  check(parts.length, "No melodic tracks");
  return parts;
}

function wavHeader(rate, frames) {
  const b = Buffer.alloc(44);
  b.write("RIFF"); b.writeUInt32LE(36 + frames * 4, 4);
  b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28);
  b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34);
  b.write("data", 36); b.writeUInt32LE(frames * 4, 40);
  return b;
}

function render(synth, events, frames, fd) {
  const block = 2048;
  const left = new Float32Array(block), right = new Float32Array(block);
  const pcm = Buffer.alloc(block * 4);
  let position = 0, peak = 0;
  for (const { frame, e } of [...events, { frame: frames }]) {
    while (position < frame) {
      const count = Math.min(block, frame - position);
      synth.render([left.subarray(0, count), right.subarray(0, count)]);
      for (let i = 0; i < count; i++) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
        if (!(peak < 1)) throw new Error("Non-finite or clipped audio. Reduce --gain across all parts.");
        pcm.writeInt16LE(Math.round(left[i] * 32767), i * 4);
        pcm.writeInt16LE(Math.round(right[i] * 32767), i * 4 + 2);
      }
      fs.writeFileSync(fd, pcm.subarray(0, count * 4));
      position += count;
    }
    if (!e) break;
    if (e.type === "controller") synth.midiControl(0, e.controllerType, e.value);
    if (e.type === "noteOn") synth.midiNoteOn(0, e.noteNumber, e.velocity);
    if (e.type === "noteOff") synth.midiNoteOff(0, e.noteNumber);
  }
  check(peak * 32767 >= 0.5, "Silent part. Check patch, expression and gain.");
  return peak;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    "body-seconds": { type: "string" }, "tail-seconds": { type: "string" },
    rate: { type: "string", default: "44100" }, gain: { type: "string", default: "0.5" }
  }});
  const [song, font, dir] = positionals;
  const sampleRate = Number(values.rate), gain = Number(values.gain);
  const bodyFrames = Math.round(sampleRate * Number(values["body-seconds"]));
  const tailFrames = Math.round(sampleRate * Number(values["tail-seconds"]));
  const frames = bodyFrames + tailFrames;
  check(positionals.length === 3 && [44100, 48000].includes(sampleRate) &&
    gain > 0 && gain <= 10 && bodyFrames > 0 && tailFrames >= 0 && frames * 4 + 36 <= 0xffffffff, usage);
  const manifest = { sampleRate, bodyFrames, tailFrames, gain, stems: [] };
  const parts = readScore(fs.readFileSync(song), manifest);
  const bank = fs.readFileSync(font);
  J.Synthesizer.initializeWithFluidSynthModule(require("js-synthesizer/libfluidsynth"));
  await J.waitForReady();
  fs.mkdirSync(dir); // Exclusive. An incomplete set never receives a manifest.
  for (const [index, { events, ...part }] of parts.entries()) {
    const file = String(index + 1).padStart(2, "0") + ".wav";
    const synth = new J.Synthesizer(); // no previous part's voices or controllers
    synth.init(sampleRate, { initialGain: gain, reverbActive: false, chorusActive: false });
    try {
      const id = await synth.loadSFont(bank.buffer.slice(bank.byteOffset, bank.byteOffset + bank.length));
      check(synth.getSFontObject(id)?.getPreset(0, part.program), file + ": missing bank 0 program " + part.program);
      synth.midiProgramSelect(0, id, 0, part.program);
      const fd = fs.openSync(path.join(dir, file), "wx");
      try {
        fs.writeFileSync(fd, wavHeader(sampleRate, frames));
        const peak = render(synth, events, frames, fd);
        manifest.stems.push({ file, ...part, peak });
      } finally {
        fs.closeSync(fd);
      }
    } finally {
      synth.close();
    }
  }
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { flag: "wx" });
  console.log("Rendered %d stems, %d body + %d tail frames", parts.length, bodyFrames, tailFrames);
}

main().catch(error => { console.error(error.message ?? error); process.exitCode = 1; });
