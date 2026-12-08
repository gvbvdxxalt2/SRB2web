
var dialog = require("../../../dialog.js");
var AudioLib = require("./audio.js");
var JSZip = require("jszip");
var GvbvdxxMidiSynthChannel = require("./channel.js");
var {GSF_LOOP_FORMATS, GSF_LOOP_MODES, GSF_FIXED_NOTE_VALUE, MIDI_DRUM_CHANNEL, GSF_DRUMKIT_NAME} = require("./def.js");

const VOLUME_ENVELOPE_SILENCE_CB = 960;
const VOLUME_ENVELOPE_STOP_CB = 900;

class GvbvdxxMidiFXNote {
    constructor (fx, channel, note, volume) {
        this.fx = fx;
        this.note = note;
        this.channel = channel;
        this.baseRate = 0;
        this.volume = volume;
        this.voices = [];
    }

    _getInstrument(instrumentNum) {
        var gsf = this.fx.synth.gsf;
        if (!gsf) {
            return null;
        }
        return gsf.instruments[instrumentNum];
    }

    start() {
        var instrumentNum = this.channel.isDrumkit ? GSF_DRUMKIT_NAME : this.channel.instrument;
        var instrument = this._getInstrument(instrumentNum);
        if (!instrument) {
            return;
        }
        this.instrument = instrument;

        var note = this.note;
        var noteSampleInfo = instrument.noteSampleArray[note];
        if (!noteSampleInfo) {
            return;
        }
        var samples = Array.isArray(noteSampleInfo)
            ? noteSampleInfo
            : [noteSampleInfo];
        for (var sampleInfo of samples) {
            var tuningNote = sampleInfo.baseNote;
            var fixedNote = tuningNote == GSF_FIXED_NOTE_VALUE;
            var loopMode = sampleInfo.loopMode;
            var loopStart = sampleInfo.loopStart;
            var loopEnd = sampleInfo.loopEnd;
            var audio = new AudioLib.Player(sampleInfo.data);
            var voice = {
                audio,
                sampleInfo: sampleInfo,
                baseRate: 1,
                fadeVolume: 0, // Start at 0 for delay/attack phase
                gain: sampleInfo.gain ?? 1,
                releaseSpeed: sampleInfo.releaseSpeed ?? 0.1,
                delay: sampleInfo.delay ?? 0.001,
                attack: sampleInfo.attack ?? 0.001,
                hold: sampleInfo.hold ?? 0,
                decay: sampleInfo.decay ?? 0,
                sustainLevel: sampleInfo.sustainLevel ?? 1.0,
                envelopeStartTime: performance.now(),
                ended: false,
                isReleasing: false,
                isStopped: false,
            };
            this.voices.push(voice);
            audio.onended = () => {
                voice.ended = true;
                if (this.voices.every((activeVoice) => activeVoice.ended)) {
                    this.channel._removeActiveNoteArray(this);
                    if (this.channel._activeNotes.get(note) === this) {
                        this.channel._activeNotes.delete(note);
                    }
                }
            };
            if (!fixedNote) {
                var tuningCents = sampleInfo.tuningCents || 0;
                var scaleTuning = sampleInfo.scaleTuning ?? 100;
                audio.playbackRate = 2 ** (
                    ((note - tuningNote) * scaleTuning + tuningCents) / 1200
                );
            }
            voice.baseRate = audio.playbackRate;
            this.updateVolume();

            if (loopMode !== GSF_LOOP_MODES.NO_LOOP) {
                audio.looped = true;
                audio.loopStart = loopStart;
                audio.loopEnd = loopEnd;
            }

            this.runEnvelope(voice);
            audio.play();
        }

        this.channel._addActiveNoteArray(this);
        this.channel._activeNotes.set(note, this);
    }

    stop(immediate = false) {
        var isOneShotDrum =
            this.channel.isDrumkit &&
            this.voices.every(
                (voice) =>
                    voice.sampleInfo.loopMode === GSF_LOOP_MODES.NO_LOOP,
            );
        if (isOneShotDrum && !immediate) {
            if (this.channel._activeNotes.get(this.note) === this) {
                this.channel._activeNotes.delete(this.note);
            }
            return;
        }
        this.channel._removeActiveNoteArray(this);
        if (this.channel._activeNotes.get(this.note) === this) {
            this.channel._activeNotes.delete(this.note);
        }
        this.channel._sustainedNotes.delete(this);
        if (immediate) {
            for (var voice of this.voices) {
                voice.isReleasing = true;
                voice.isStopped = true;
                voice.fadeVolume = 0;
            }
            this.updateVolume();
            for (var voice of this.voices) {
                voice.audio.pause();
                if (typeof voice.audio.remove === "function") {
                    voice.audio.remove();
                }
            }
            return;
        }
        this.fadeOut();
    }

    async runEnvelope(voice) {
        while (!voice.ended && !voice.isReleasing) {
            var envelopeComplete = this.updateEnvelopeVoice(
                voice,
                performance.now(),
            );
            if (envelopeComplete) {
                if (voice.sustainCb >= VOLUME_ENVELOPE_STOP_CB) {
                    this.stopVoice(voice);
                }
                return;
            }
            await this.fx.tickAsync();
        }
    }

    updateEnvelopeVoice(voice, now) {
        var delayMS = voice.delay * 1000;
        var attackMS = voice.attack * 1000;
        var holdMS = voice.hold * 1000;
        var decayMS = voice.decay * 1000;
        var attackStart = delayMS;
        var holdStart = attackStart + attackMS;
        var decayStart = holdStart + holdMS;
        var envelopeEnd = decayStart + decayMS;
        var elapsed = Math.max(0, now - voice.envelopeStartTime);
        var sustainLevel = Math.min(1, Math.max(0, voice.sustainLevel));
        voice.sustainCb = sustainLevel > 0
            ? Math.min(
                VOLUME_ENVELOPE_SILENCE_CB,
                Math.max(0, -200 * Math.log10(sustainLevel)),
            )
            : VOLUME_ENVELOPE_SILENCE_CB;

        if (elapsed < delayMS) {
            voice.fadeVolume = 0;
        } else if (attackMS > 0 && elapsed < holdStart) {
            voice.fadeVolume = (elapsed - attackStart) / attackMS;
        } else if (elapsed < decayStart) {
            voice.fadeVolume = 1;
        } else if (decayMS > 0 && elapsed < envelopeEnd) {
            var progress = (elapsed - decayStart) / decayMS;
            var attenuationCb = voice.sustainCb * progress;
            voice.fadeVolume = Math.pow(10, -attenuationCb / 200);
        } else {
            voice.fadeVolume = sustainLevel;
        }
        this.updateVolume();
        return elapsed >= envelopeEnd;
    }

    stopVoice(voice) {
        if (voice.isStopped) {
            return;
        }
        voice.isStopped = true;
        voice.fadeVolume = 0;
        this.updateVolume();
        voice.audio.pause();
        if (typeof voice.audio.remove === "function") {
            voice.audio.remove();
        }
    }

    updateVolume() {
        for (var voice of this.voices) {
            voice.audio.setVolume(
                this.channel.calculateVolume(
                    this.volume * voice.fadeVolume * (voice.gain ?? 1),
                ),
            );
        }
    }

    updatePitchBend() {
        var bendMultiplier = 2 ** (this.channel.pitchBend / 12);
        for (var voice of this.voices) {
            voice.audio.playbackRate = voice.baseRate * bendMultiplier;
        }
    }

    async fadeOut() {
        await Promise.all(this.voices.map((voice) => this.fadeOutVoice(voice)));
    }

    async fadeOutVoice(voice) {
        this.updateEnvelopeVoice(voice, performance.now());
        voice.isReleasing = true; // Signals envelope to break out of attack/decay/sustain
        
        if (voice.sampleInfo.loopMode == GSF_LOOP_MODES.LOOP_INFINITE_FINISH) {
            voice.audio.looped = false;
        }

        var startGain = voice.fadeVolume;
        var startCb = startGain > 0
            ? Math.max(0, -200 * Math.log10(startGain))
            : VOLUME_ENVELOPE_SILENCE_CB;
        var releaseFraction =
            (VOLUME_ENVELOPE_SILENCE_CB - startCb) /
            VOLUME_ENVELOPE_SILENCE_CB;
        var releaseMS = voice.releaseSpeed * releaseFraction * 1000;

        if (
            startCb < VOLUME_ENVELOPE_STOP_CB &&
            releaseMS > 0
        ) {
            var fadeStartTime = performance.now();
            var fadeEndTime = fadeStartTime + releaseMS;

            while (
                performance.now() < fadeEndTime &&
                !voice.ended &&
                !voice.isStopped
            ) {
                await this.fx.tickAsync();
                var progress = Math.min(
                    1,
                    Math.max(0, (performance.now() - fadeStartTime) / releaseMS),
                );
                var attenuationCb =
                    startCb +
                    (VOLUME_ENVELOPE_SILENCE_CB - startCb) * progress;
                voice.fadeVolume = Math.pow(10, -attenuationCb / 200);
                this.updateVolume();
            }
        }

        if (voice.isStopped) {
            return;
        }
        this.stopVoice(voice);
    }
}

class GvbvdxxMidiFX {
    constructor (synth) {
        this.synth = synth;

        this.activeChannels = [];
        var channelsCount = 16; // Standard 16 MIDI channels (0-15)
        var i = 0;
        while (i < channelsCount) {
            var emptyChannel = new GvbvdxxMidiSynthChannel(this.synth, i);
            this.activeChannels[i] = emptyChannel;
            i += 1;
        }
    }

    //Commands:

    stopNote(channelIndex, note) {
        var channel = this.activeChannels[channelIndex];
        var fxNote = channel._activeNotes.get(note);
        if (!fxNote) {
            return;
        }
        var isOneShotDrum =
            channel.isDrumkit &&
            fxNote.voices.every(
                (voice) =>
                    voice.sampleInfo.loopMode === GSF_LOOP_MODES.NO_LOOP,
            );
        if (channel.sustainPedal && !isOneShotDrum) {
            channel._activeNotes.delete(note);
            channel._sustainedNotes.add(fxNote);
            return;
        }
        fxNote.stop();
    }

    startNote(channelIndex, note, vel) {
        var channel = this.activeChannels[channelIndex];
        if (!channel || !Number.isInteger(note) || note < 0 || note > 127) {
            return;
        }
        this.stopNote(channelIndex, note);
        var fxNote = new GvbvdxxMidiFXNote(this, channel, note, vel);
        fxNote.start();
    }

    programChange(channelIndex, instrumentNumber) {
        var channel = this.activeChannels[channelIndex];
        if (!channel) {
            return;
        }
        
        channel.instrument = instrumentNumber;
    }

    controlChange(channelIndex, controllerNumber, controllerValue) {
        var channel = this.activeChannels[channelIndex];

        if (!channel) {
            return;
        }

        if (controllerNumber === 7) {
            // Volume (CC 7)
            var volume = controllerValue / 127;
            channel.volume = volume;
            channel.updateVolume();
        } 
        else if (controllerNumber === 10) {
            // Panning (CC 10)
            var pan = (controllerValue - 64) / 64; 
            channel.pan = pan;
            channel.updatePan();
        }
        else if (controllerNumber === 64) {
            channel.setSustainPedal(controllerValue >= 64);
        }
        else if (controllerNumber === 120) {
            channel.allNotesOff(true);
        }
        else if (controllerNumber === 123) {
            channel.allNotesOff();
        }
        else if (controllerNumber === 101) {
            channel.rpnMSB = controllerValue;
        }
        else if (controllerNumber === 100) {
            channel.rpnLSB = controllerValue;
        }
        else if (controllerNumber === 6) {
            // Data Entry MSB: if RPN is set to Pitch Bend Range (MSB=0, LSB=0)
            if (channel.rpnMSB === 0 && channel.rpnLSB === 0) {
                channel.bendRange = controllerValue; // e.g., 2 or 12 semitones
            }
        }
        else if (controllerNumber === 121) {
            channel.setSustainPedal(false);
            channel.volume = 1;
            channel.pan = 0;
            channel.bendRange = 2;
            channel.rpnMSB = 127;
            channel.rpnLSB = 127;
            channel.updateVolume();
        }
    }

    pitchBend(channelIndex, data1, data2) {
        var channelObj = this.activeChannels[channelIndex];
        if (!channelObj) {
            return;
        }
        
        // Combine LSB (data1) and MSB (data2) into a 14-bit integer (0 to 16383)
        var bendValue = (data2 << 7) | data1;
        
        // Normalize around center (8192) -> range becomes -8192 to +8192
        var normalized = bendValue - 8192;
        
        // Convert to semitones based on the bend range (default 2 semitones)
        var semitones = (normalized / 8192) * channelObj.bendRange;
        
        channelObj.pitchBend = semitones;
        channelObj.updatePitchBend();
    }

    //Timers:

    tickAsync() {
        return new Promise((resolve) => {
            setTimeout(resolve, 1000/60);
        });
    }
}

module.exports = GvbvdxxMidiFX;