import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { GeneratorTypes, SoundBankLoader } from "spessasynth_core";

const NOTE_VELOCITY = 100;
const MIDI_NOTES = Array.from({ length: 128 }, (_, note) => note);

function toArrayBuffer(buffer) {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  );
}

function encodeWav(samples, sampleRate) {
  const headerSize = 44;
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const output = Buffer.alloc(headerSize + dataSize);

  output.write("RIFF", 0);
  output.writeUInt32LE(36 + dataSize, 4);
  output.write("WAVE", 8);
  output.write("fmt ", 12);
  output.writeUInt32LE(16, 16);
  output.writeUInt16LE(1, 20);
  output.writeUInt16LE(1, 22);
  output.writeUInt32LE(sampleRate, 24);
  output.writeUInt32LE(sampleRate * bytesPerSample, 28);
  output.writeUInt16LE(bytesPerSample, 32);
  output.writeUInt16LE(bytesPerSample * 8, 34);
  output.write("data", 36);
  output.writeUInt32LE(dataSize, 40);

  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    const value = Math.round(sample * (sample < 0 ? 32768 : 32767));
    output.writeInt16LE(value, headerSize + index * bytesPerSample);
  }
  return output;
}

function timecentsToSeconds(tc) {
    // Clamp to valid SF2 16-bit signed range if necessary
    const clampedTc = Math.max(-32768, Math.min(32767, tc));
    return Math.pow(2, clampedTc / 1200.0);
}

function sustainVolEnvToLinear(cbRaw) {
    const cb = Math.max(0, cbRaw);
    if (cb >= 1000) return 0.0; // Full attenuation / silence
    return Math.pow(10, -cb / 200.0);
}

function initialAttenuationToLinear(attenuationCB) {
    return Math.pow(10, -attenuationCB / 200.0);
}

function getVoiceSampleInfo(voice) {
  const { generators, sample } = voice;
  const getGenerator = (type, fallback = 0) =>
    typeof generators[type] === "number" ? generators[type] : fallback;
  const sampleData = sample.getAudioData();
  const sampleStart = Math.max(
    0,
    Math.min(
      sampleData.length,
      getGenerator(GeneratorTypes.startAddrsOffset) +
        getGenerator(GeneratorTypes.startAddrsCoarseOffset) * 32768,
    ),
  );
  const sampleEnd = Math.max(
    sampleStart,
    Math.min(
      sampleData.length,
      sampleData.length +
        getGenerator(GeneratorTypes.endAddrOffset) +
        getGenerator(GeneratorTypes.endAddrsCoarseOffset) * 32768,
    ),
  );
  if (sampleEnd <= sampleStart || sample.sampleRate <= 0) {
    return null;
  }

  const overrideRootKey = getGenerator(
    GeneratorTypes.overridingRootKey,
    -1,
  );
  const rootKey = overrideRootKey >= 0 ? overrideRootKey : sample.originalKey;
  const tuningCents =
    sample.pitchCorrection +
    getGenerator(GeneratorTypes.fineTune) +
    getGenerator(GeneratorTypes.coarseTune) * 100;
  const releaseTimecents = getGenerator(
    GeneratorTypes.releaseVolEnv,
    -12000,
  );
  const releaseSpeed = 2 ** (Math.max(-7200, releaseTimecents) / 1200);
  
  const voiceInfo = {
    data: sampleData.subarray(sampleStart, sampleEnd),
    sample,
    sampleStart,
    sampleEnd,

    delay: timecentsToSeconds(getGenerator(GeneratorTypes.delayVolEnv) || -12000),
    attack: timecentsToSeconds(getGenerator(GeneratorTypes.attackVolEnv) || -12000),
    hold: timecentsToSeconds(getGenerator(GeneratorTypes.holdVolEnv) || -12000),
    decay: timecentsToSeconds(getGenerator(GeneratorTypes.decayVolEnv) || -12000),
    sustainLevel: sustainVolEnvToLinear(getGenerator(GeneratorTypes.sustainVolEnv) || 0),

    baseNote: rootKey,
    tuningCents,
    scaleTuning: getGenerator(GeneratorTypes.scaleTuning, 100),
    gain: 10 ** (-getGenerator(GeneratorTypes.initialAttenuation) / 200),
    releaseSpeed,
  };

  const loopMode = getGenerator(GeneratorTypes.sampleModes);
  if (loopMode === 1 || loopMode === 3 || loopMode === 4) {
    const loopStart =
      sample.loopStart +
      getGenerator(GeneratorTypes.startloopAddrsOffset) +
      getGenerator(GeneratorTypes.startloopAddrsCoarseOffset) * 32768 -
      sampleStart;
    const loopEnd =
      sample.loopEnd +
      getGenerator(GeneratorTypes.endloopAddrsOffset) +
      getGenerator(GeneratorTypes.endloopAddrsCoarseOffset) * 32768 -
      sampleStart;
    if (loopStart >= 0 && loopEnd > loopStart && loopEnd <= sampleEnd - sampleStart) {
      voiceInfo.loop = {
        mode: loopMode === 3 ? "inf-end" : "inf",
        format: "sec",
        start: loopStart / sample.sampleRate,
        end: loopEnd / sample.sampleRate,
      };
    }
  }
  return voiceInfo;
}

function addSampleToZip(zip, voiceInfo, sampleFileCache) {
  let ranges = sampleFileCache.samples.get(voiceInfo.sample);
  if (!ranges) {
    ranges = new Map();
    sampleFileCache.samples.set(voiceInfo.sample, ranges);
  }

  //console.log(voiceInfo);

  const rangeKey = `${voiceInfo.sampleStart}:${voiceInfo.sampleEnd}`;
  let file = ranges.get(rangeKey);
  if (!file) {
    file = `samples/${sampleFileCache.fileCount}.wav`;
    sampleFileCache.fileCount += 1;
    ranges.set(rangeKey, file);
    zip.file(file, encodeWav(voiceInfo.data, voiceInfo.sample.sampleRate));
  }

  return {
    file,
    baseNote: voiceInfo.baseNote,
    tuningCents: voiceInfo.tuningCents,
    scaleTuning: voiceInfo.scaleTuning,
    gain: voiceInfo.gain,
    releaseSpeed: voiceInfo.releaseSpeed,
    delay: voiceInfo.delay,
    attack: voiceInfo.attack,
    hold: voiceInfo.hold,
    decay: voiceInfo.decay,
    sustainLevel: voiceInfo.sustainLevel,
    ...(voiceInfo.loop ? { loop: voiceInfo.loop } : {}),
  };
}

async function main() {
  const [, , inputPath, outputPath] = process.argv;
  if (inputPath === "--help") {
    console.info(
      "Usage: node web-scripts/sf2-to-gsf.mjs <input.sf2|input.dls> <output.gsf>",
    );
    return;
  }
  if (!inputPath || !outputPath) {
    console.error(
      "Usage: node web-scripts/sf2-to-gsf.mjs <input.sf2|input.dls> <output.gsf>",
    );
    process.exitCode = 2;
    return;
  }

  const resolvedInput = path.resolve(inputPath);
  const resolvedOutput = path.resolve(outputPath);
  const inputBytes = await fs.readFile(resolvedInput);
  const soundBank = SoundBankLoader.fromArrayBuffer(toArrayBuffer(inputBytes));
  const melodicPresets = [
    ...new Map(
      soundBank.presets
        .filter(
          (preset) =>
            !preset.isGMGSDrum &&
            preset.bankMSB === 0 &&
            preset.bankLSB === 0,
        )
        .map((preset) => [preset.program, preset]),
    ).values(),
  ].sort((a, b) => a.program - b.program);
  const drumPreset =
    soundBank.presets.find(
      (preset) =>
        preset.isGMGSDrum &&
        preset.program === 0 &&
        preset.bankMSB === 0 &&
        preset.bankLSB === 0,
    ) ??
    soundBank.presets.find(
      (preset) => preset.isGMGSDrum && preset.program === 0,
    ) ??
    soundBank.presets.find((preset) => preset.isGMGSDrum);

  if (melodicPresets.length === 0) {
    throw new Error("The soundfont contains no default-bank melodic presets.");
  }

  const zip = new JSZip();
  const soundfont = { instruments: {}, drums: { samplesForNotes: {} } };
  const sampleFileCache = { samples: new Map(), fileCount: 0 };

  function getNoteSamples(preset, note) {
    return preset
      .getVoiceParameters(note, NOTE_VELOCITY)
      .map(getVoiceSampleInfo)
      .filter(Boolean)
      .map((voiceInfo) => addSampleToZip(zip, voiceInfo, sampleFileCache));
  }

  for (const preset of melodicPresets) {
    const samplesForNotes = {};
    for (const note of MIDI_NOTES) {
      const samples = getNoteSamples(preset, note);
      if (samples.length === 0) {
        continue;
      }
      samplesForNotes[note] = samples.length === 1 ? samples[0] : samples;
    }

    if (Object.keys(samplesForNotes).length === 0) {
      console.warn(`Skipping silent preset ${preset.program}: ${preset.name}`);
      continue;
    }
    soundfont.instruments[preset.program] = { samplesForNotes };
    console.info(`Collected instrument ${preset.program}: ${preset.name}`);
  }

  if (drumPreset) {
    for (let note = 0; note <= 127; note += 1) {
      const samples = getNoteSamples(drumPreset, note);
      if (samples.length > 0) {
        soundfont.drums.samplesForNotes[note] =
          samples.length === 1 ? samples[0] : samples;
      }
    }
  } else {
    console.warn("The soundfont has no drum preset; the GSF drum map will be empty.");
    soundfont.drums = null;
  }

  zip.file("soundfont.json", JSON.stringify(soundfont, null, 2));
  await fs.mkdir(path.dirname(resolvedOutput), { recursive: true });
  const outputBytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  await fs.writeFile(resolvedOutput, outputBytes);
  console.info(`Wrote ${resolvedOutput}`);
  console.info(
    `Collected ${Object.keys(soundfont.instruments).length} instruments, ` +
      `${Object.keys(soundfont.drums?.samplesForNotes ?? {}).length} drum notes, ` +
      `and ${sampleFileCache.fileCount} unique sample files.`,
  );
}

main().catch((error) => {
  console.error("SF2 to GSF conversion failed:", error);
  process.exitCode = 1;
});
